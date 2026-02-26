import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { performance } from 'perf_hooks';
import OSS from 'ali-oss';

const SUBMIT_URL = 'https://openspeech.bytedance.com/api/v3/auc/bigmodel/submit';
const QUERY_URL = 'https://openspeech.bytedance.com/api/v3/auc/bigmodel/query';
const RESOURCE_ID = 'volc.seedasr.auc';
const OSS_BUCKET = process.env.OSS_BUCKET;
const OSS_ENDPOINT = process.env.OSS_ENDPOINT;
const OSS_ACCESS_KEY_ID = process.env.OSS_ACCESS_KEY_ID;
const OSS_ACCESS_KEY_SECRET = process.env.OSS_ACCESS_KEY_SECRET;

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function POST(request) {
  const appId = process.env.DOUBAO_APP_ID;
  const accessToken = process.env.DOUBAO_ACCESS_TOKEN;
  const resourceId = process.env.DOUBAO_STANDARD_RESOURCE_ID || RESOURCE_ID;

  if (!appId || !accessToken) {
    return NextResponse.json(
      { error: 'Missing DOUBAO_APP_ID / DOUBAO_ACCESS_TOKEN' },
      { status: 500 }
    );
  }

  try {
    const reqFormData = await request.formData();
    const file = reqFormData.get('file');
    if (!file) return NextResponse.json({ error: 'No file' }, { status: 400 });

    const t0 = performance.now();
    const buffer = Buffer.from(await file.arrayBuffer());
    const t1 = performance.now();

    if (!OSS_BUCKET || !OSS_ENDPOINT || !OSS_ACCESS_KEY_ID || !OSS_ACCESS_KEY_SECRET) {
      console.error('[OSS] Missing config', {
        OSS_BUCKET: !!OSS_BUCKET,
        OSS_ENDPOINT: !!OSS_ENDPOINT,
        OSS_ACCESS_KEY_ID: !!OSS_ACCESS_KEY_ID,
        OSS_ACCESS_KEY_SECRET: !!OSS_ACCESS_KEY_SECRET
      });
      return NextResponse.json(
        { error: 'Missing OSS config (OSS_BUCKET/OSS_ENDPOINT/OSS_ACCESS_KEY_ID/OSS_ACCESS_KEY_SECRET)' },
        { status: 500 }
      );
    }

    console.log('[OSS] Using bucket', OSS_BUCKET, 'endpoint', OSS_ENDPOINT);

    const client = new OSS({
      accessKeyId: OSS_ACCESS_KEY_ID,
      accessKeySecret: OSS_ACCESS_KEY_SECRET,
      bucket: OSS_BUCKET,
      endpoint: OSS_ENDPOINT,
      secure: true
    });

    const objectKey = `asr/${Date.now()}-${crypto.randomUUID()}.wav`;
    try {
      await client.put(objectKey, buffer, {
        headers: { 'Content-Type': 'audio/wav' }
      });
    } catch (err) {
      console.error('[OSS] Upload failed', err);
      return NextResponse.json(
        { error: 'OSS upload failed', details: err?.message || String(err) },
        { status: 500 }
      );
    }
    const t2 = performance.now();

    const audioUrl = `https://${OSS_BUCKET}.${OSS_ENDPOINT}/${objectKey}`;
    try {
      const headController = new AbortController();
      const headTimeout = setTimeout(() => headController.abort(), 5000);
      const headRes = await fetch(audioUrl, { method: 'HEAD', signal: headController.signal });
      clearTimeout(headTimeout);
      console.log('[OSS_HEAD]', headRes.status, headRes.headers.get('content-length') || '');
      if (!headRes.ok) {
        return NextResponse.json(
          { error: 'OSS object not accessible', status: headRes.status },
          { status: 500 }
        );
      }
    } catch (err) {
      console.error('[OSS_HEAD_ERROR]', err?.message || String(err));
      return NextResponse.json(
        { error: 'OSS head request failed', details: err?.message || String(err) },
        { status: 500 }
      );
    }
    const requestId = crypto.randomUUID();

    const tSubmitStart = performance.now();
    let submitRes = null;
    try {
      submitRes = await fetch(SUBMIT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Api-App-Key': appId,
          'X-Api-Access-Key': accessToken,
          'X-Api-Resource-Id': resourceId,
          'X-Api-Request-Id': requestId,
          'X-Api-Sequence': '-1'
        },
        body: JSON.stringify({
          user: { uid: String(appId) },
          audio: {
            url: audioUrl,
            format: 'wav',
            rate: 16000,
            bits: 16,
            channel: 1
          },
          request: {
            model_name: 'bigmodel',
            enable_itn: true
          }
        })
      });
    } catch (err) {
      console.error('[DOUBAO_SUBMIT_ERROR]', err?.message || String(err));
      return NextResponse.json(
        { error: 'Doubao submit request failed', details: err?.message || String(err) },
        { status: 500 }
      );
    }
    const tSubmitEnd = performance.now();

    const submitStatus = submitRes.headers.get('X-Api-Status-Code') || '';
    const submitMsg = submitRes.headers.get('X-Api-Message') || '';
    console.log('[DOUBAO_SUBMIT]', submitStatus, submitMsg);

    if (!submitRes.ok || (submitStatus && submitStatus !== '20000000')) {
      return NextResponse.json(
        { error: 'Doubao submit failed', status: submitStatus, message: submitMsg },
        { status: 500 }
      );
    }

    await sleep(1200);

    const pollStart = performance.now();
    let lastBody = null;
    let statusCode = '';
    for (let i = 0; i < 60; i += 1) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);
      let queryRes = null;
      try {
        queryRes = await fetch(QUERY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Api-App-Key': appId,
            'X-Api-Access-Key': accessToken,
            'X-Api-Resource-Id': resourceId,
            'X-Api-Request-Id': requestId
          },
          body: JSON.stringify({}),
          signal: controller.signal
        });
      } catch (err) {
        clearTimeout(timeoutId);
        console.error('[DOUBAO_QUERY_ERROR]', err?.message || String(err));
        await sleep(500);
        continue;
      } finally {
        clearTimeout(timeoutId);
      }

      statusCode = queryRes.headers.get('X-Api-Status-Code') || '';
      const textBody = await queryRes.text();
      console.log('[DOUBAO_QUERY]', statusCode, textBody.slice(0, 200));
      try {
        lastBody = JSON.parse(textBody);
      } catch {
        lastBody = null;
      }

      if (statusCode === '20000000') {
        break;
      }
      if (statusCode === '20000001' || statusCode === '20000002') {
        await sleep(1000);
        continue;
      }
      if (statusCode === '45000006') {
        await sleep(1000);
        continue;
      }
      if (statusCode === '20000003') {
        return NextResponse.json(
          { error: 'Silence audio', status: statusCode },
          { status: 400 }
        );
      }
      if (statusCode) {
        return NextResponse.json(
          { error: 'Doubao query failed', status: statusCode, body: lastBody },
          { status: 500 }
        );
      }
      await sleep(500);
    }

    const t3 = performance.now();
    const readMs = Math.round(t1 - t0);
    const saveMs = Math.round(t2 - t1);
    const pollMs = Math.round(t3 - pollStart);
    const submitMs = Math.round(tSubmitEnd - tSubmitStart);
    const totalMs = Math.round(t3 - t0);
    const bytes = buffer.length;

    globalThis.__asrTimings = globalThis.__asrTimings || [];
    globalThis.__asrTimings.push({ totalMs, submitMs, pollMs, readMs, saveMs, bytes });
    if (globalThis.__asrTimings.length > 10) {
      globalThis.__asrTimings.shift();
    }
    const list = globalThis.__asrTimings.map((t) => t.totalMs).join(',');
    const avg = Math.round(
      globalThis.__asrTimings.reduce((s, t) => s + t.totalMs, 0) / globalThis.__asrTimings.length
    );

    console.log(
      `[ASR_TIMING] read_ms=${readMs} save_ms=${saveMs} submit_ms=${submitMs} poll_ms=${pollMs} total_ms=${totalMs} bytes=${bytes}`
    );
    console.log(
      `[ASR_TIMING_10] count=${globalThis.__asrTimings.length} avg_ms=${avg} last10_ms=[${list}]`
    );

    const text = lastBody?.result?.text || '';

    try {
      await client.delete(objectKey);
      console.log('[OSS_DELETE] ok', objectKey);
    } catch (err) {
      console.error('[OSS_DELETE] failed', err?.message || String(err));
    }

    return NextResponse.json({ text });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
