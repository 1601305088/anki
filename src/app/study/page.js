'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

// 🔴 === 你的 DEEPSEEK API KEY === 🔴
const DEEPSEEK_API_KEY = process.env.NEXT_PUBLIC_DEEPSEEK_API_KEY || ""; 

export default function Study() {
  // === 基础数据状态 ===
  const [cards, setCards] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [loading, setLoading] = useState(true);
  const [timeLeft, setTimeLeft] = useState(7);
  const [totalTime, setTotalTime] = useState(7);
  const [isActive, setIsActive] = useState(false);
  const [voiceList, setVoiceList] = useState([]); 
  
  // === 评分与听写状态 ===
  const [isListening, setIsListening] = useState(false);
  const [spokenText, setSpokenText] = useState('');
  const [score, setScore] = useState(null); 
  const [feedback, setFeedback] = useState(''); 
  const [isAiJudging, setIsAiJudging] = useState(false); 
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [audioInputs, setAudioInputs] = useState([]);
  const [selectedMicId, setSelectedMicId] = useState('');
  const [activeMicLabel, setActiveMicLabel] = useState('');
  const [activeMicId, setActiveMicId] = useState('');
  const [isSpeakLocked, setIsSpeakLocked] = useState(false);

  // === 💀 生存模式：硬件与奖惩状态 ===
  const [port, setPort] = useState(null); 
  const [isHardwareConnected, setIsHardwareConnected] = useState(false);
  const [isPunishing, setIsPunishing] = useState(false); 
  const [streak, setStreak] = useState(0); 
  const [isRewardMode, setIsRewardMode] = useState(false); 

  // === 🌑 新增：主题状态 ===
  const [isDarkMode, setIsDarkMode] = useState(false);

  const synthRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const isListeningRef = useRef(false);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const meterRafRef = useRef(null);
  const recorderContextRef = useRef(null);
  const recorderProcessorRef = useRef(null);
  const recorderStreamRef = useRef(null);
  const pcmChunksRef = useRef([]);

  const currentCard = cards[currentIndex];
  // 核心逻辑：强制让 answerText 永远是英文的那一面
  const isFrontEnglish = currentCard ? /[a-zA-Z]{2,}/.test(currentCard.front) : true;
  const questionText = currentCard ? (isFrontEnglish ? currentCard.back : currentCard.front) : "";
  const answerText   = currentCard ? (isFrontEnglish ? currentCard.front : currentCard.back) : "";

  const qSize = questionText.length > 50 ? "text-xl" : "text-3xl md:text-4xl";
  const aSize = answerText.length > 100 ? "text-lg" : "text-2xl md:text-3xl";

  // 🔥 计算全局总进度
  const totalPayload = cards.reduce((acc, c) => acc + (c.successCount || 0), 0);
  const protocolPercent = (totalPayload / 126000) * 100;

  // === 1. 初始化 & 主题读取 ===
  useEffect(() => {
    const savedTheme = localStorage.getItem('anki_theme');
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
    } else {
      setIsDarkMode(false);
    }

    loadCards();
    if (typeof window !== 'undefined') {
      synthRef.current = window.speechSynthesis;
      const loadVoices = () => { setVoiceList(synthRef.current.getVoices()); };
      loadVoices();
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    }
  }, []);

  useEffect(() => {
    const loadDevices = async () => {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const inputs = devices.filter((d) => d.kind === 'audioinput');
        setAudioInputs(inputs);
        if (!selectedMicId && inputs.length > 0) {
          setSelectedMicId(inputs[0].deviceId);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadDevices();
    navigator.mediaDevices.addEventListener('devicechange', loadDevices);
    return () => navigator.mediaDevices.removeEventListener('devicechange', loadDevices);
  }, [selectedMicId]);

  // 强制同步 Body 背景色
  useEffect(() => {
    if (isDarkMode) {
      document.body.style.backgroundColor = '#000000';
      document.body.style.color = '#ffffff';
    } else {
      document.body.style.backgroundColor = '#f3f4f6';
      document.body.style.color = '#1f2937';
    }
  }, [isDarkMode]);

  const loadCards = async () => {
    if (cards.length === 0) setLoading(true);
    try {
      const res = await fetch('/api/cards');
      const data = await res.json();
      const validData = data.filter(c => c && c.front);
      if (validData.length > 0) {
        setCards(validData);
        setCurrentIndex(0); 
        setLoading(false);
      } else { setCards([]); setLoading(false); }
    } catch (e) { console.error(e); setLoading(false); }
  };

  // === 2. 硬件控制 ===
  const connectHardware = async () => {
    if (!("serial" in navigator)) return alert("Browser not supported. Use Chrome.");
    try {
      const newPort = await navigator.serial.requestPort();
      await newPort.open({ baudRate: 9600 });
      setPort(newPort);
      setIsHardwareConnected(true);
      speak("Hardware system linked.");
    } catch (err) { alert("Connection failed."); }
  };

  const sendPunishmentSignal = async () => {
    try {
        await fetch("http://127.0.0.1:5001/punish");
        console.log("⚡️ 网页端触发了电弧震慑");
    } catch (err) { console.log("❌ 硬件服务器未启动"); }
  };

  const triggerPunishment = () => {
    setIsPunishing(true);
    setTimeout(() => setIsPunishing(false), 1000);
    sendPunishmentSignal(); 
  };

  // 🔥 修复重点：使用函数式更新，解决 UI 刷新不及时/不灵敏的问题
  const updateSuccessCount = async () => {
    if (!currentCard) return;
    const chinaToday = new Date(new Date().getTime() + 8 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    // 1. 立即更新前端状态
    setCards(prevCards => {
      return prevCards.map(c => {
        if (c.id === currentCard.id) {
          const currentDaily = c.dailySuccess || {};
          const newDailyCount = (currentDaily.date === chinaToday) ? (currentDaily.count + 1) : 1;
          return { 
            ...c, 
            successCount: (c.successCount || 0) + 1, 
            dailySuccess: { date: chinaToday, count: newDailyCount } 
          };
        }
        return c;
      });
    });

    // 2. 异步发送给后端
    await fetch('/api/cards', { 
      method: 'POST', 
      headers: { 'Content-Type': 'application/json' }, 
      body: JSON.stringify({ action: 'increment_success', id: currentCard.id }) 
    });
  };

  const triggerReward = () => {
    setIsRewardMode(true);
    speak("Dominating.");
    setTimeout(() => setIsRewardMode(false), 3000);
  };

  const startMicMeter = (stream) => {
    stopMicMeter();
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      const audioContext = new AudioContextClass();
      audioContext.resume && audioContext.resume();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;
      const track = stream.getAudioTracks()[0];
      if (track) {
        const settings = track.getSettings ? track.getSettings() : {};
        setActiveMicId(settings.deviceId || '');
        setActiveMicLabel(track.label || '');
      }

      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / data.length);
        const boosted = Math.min(1, rms * 6);
        setMicLevel(boosted);
        meterRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      console.error(err);
    }
  };

  const stopMicMeter = () => {
    if (meterRafRef.current) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setMicLevel(0);
    setActiveMicId('');
    setActiveMicLabel('');
  };

  const downsampleBuffer = (buffer, sampleRate, targetRate) => {
    if (targetRate === sampleRate) return buffer;
    if (targetRate > sampleRate) return buffer;
    const ratio = sampleRate / targetRate;
    const newLength = Math.round(buffer.length / ratio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let sum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i += 1) {
        sum += buffer[i];
        count += 1;
      }
      result[offsetResult] = count ? sum / count : 0;
      offsetResult += 1;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  };

  const encodeWav = (chunks, inputSampleRate, outputSampleRate) => {
    const totalLength = chunks.reduce((sum, c) => sum + c.length, 0);
    const merged = new Float32Array(totalLength);
    let offset = 0;
    chunks.forEach((c) => {
      merged.set(c, offset);
      offset += c.length;
    });

    const downsampled = downsampleBuffer(merged, inputSampleRate, outputSampleRate);
    const buffer = new ArrayBuffer(44 + downsampled.length * 2);
    const view = new DataView(buffer);

    const writeString = (view, offset, string) => {
      for (let i = 0; i < string.length; i += 1) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + downsampled.length * 2, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, outputSampleRate, true);
    view.setUint32(28, outputSampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(view, 36, 'data');
    view.setUint32(40, downsampled.length * 2, true);

    let index = 44;
    for (let i = 0; i < downsampled.length; i += 1) {
      const s = Math.max(-1, Math.min(1, downsampled[i]));
      view.setInt16(index, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      index += 2;
    }
    return buffer;
  };

  // === 4. 听写与评分系统 ===
  const transcribeAudio = async (audioBlob) => {
    setIsTranscribing(true);
    const formData = new FormData();
    formData.append("file", audioBlob, "recording.wav");
    try {
      const response = await fetch("/api/transcribe", { method: "POST", body: formData });
      if (!response.ok) throw new Error("API Error");
      const data = await response.json();
      if (data.text) { setSpokenText(data.text); return data.text; }
    } catch (error) { console.error(error); setFeedback(`Error: ${error.message}`); return ""; } 
    finally { setIsTranscribing(false); }
  };

  const judgeSpeaking = async (spoken, target) => {
    if (!spoken.trim()) return;
    if (DEEPSEEK_API_KEY) {
      setIsAiJudging(true);
      try {
        const response = await fetch("https://api.deepseek.com/chat/completions", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${DEEPSEEK_API_KEY}` },
          body: JSON.stringify({
            model: "deepseek-chat",
            messages: [
              { 
                role: "system",  
                // 🔥 修改点：Prompt 更加明确，防止 AI 幻觉
                content: "1.你是一个严厉的雅思英语口语考官。请对比用户的背诵(Input)和标准答案(Target)是否完全，漏掉的内容按占比扣分。2.忽略背诵的首字母大小写不一致。3.标点符号导致的语法错误不扣分。4.缺少连字符和“？”和“...”之类的符号不扣分。5.漏掉引导直接引语的冒号和引号结构不扣分。6.漏掉的关键标点符号不扣分。7.遗漏破折号结构不扣分。8.允许数字格式不一致。9.允许最多1个单词错误（读音相似或轻微口误）不扣分。10.不要因为是否遗漏 the/a/an 等小功能词而明显扣分，除非确实改变了句意。11.若关键实体名（人名/专有名词）被替换，不扣分。12.句子结构断裂不扣分。必须返回JSON格式：{ \"score\": 0-100整数, \"feedback\": \"(必须使用中文) 简短犀利的点评，指出具体的漏词、多词或语法错误(忽略标点符号导致的语法错误)。\" }。"},
              { role: "user", content: `Target: "${target}", Input: "${spoken}"` }
            ],
            stream: false
          })
        });
        const data = await response.json();
        const result = JSON.parse(data.choices[0].message.content.replace(/```json|```/g, '').trim());
        setScore(result.score);
        setFeedback(result.feedback);
        
        if (result.score >= 80) {
          updateSuccessCount();
        }

        if (result.score < 50) { 
          setStreak(0); 
          triggerPunishment(); 
        } else if (result.score >= 85) { 
          setStreak(s => s + 1); 
          if ((streak + 1) % 1 === 0) triggerReward(); 
        }
      } catch (err) {
      console.error(err); localJudge(spoken, target); } 
      finally { setIsAiJudging(false); }
    } else { localJudge(spoken, target); }
  };

  const localJudge = (spoken, target) => {
    const s = spoken.toLowerCase().split(' ');
    const t = target.toLowerCase().split(' ');
    let hits = 0; t.forEach(word => { if (s.includes(word)) hits++; });
    const accuracy = Math.round((hits / t.length) * 100);
    setScore(accuracy); setFeedback("Local Mode.");
    
    if (accuracy >= 80) {
       updateSuccessCount();
    }

    if (accuracy < 60) { setStreak(0); triggerPunishment(); }
    else if (accuracy >= 85) setStreak(s => s + 1);
  };

  // === 5. 交互控制 ===
  const startRecording = async () => {
    stopSpeaking(); 
    setIsSpeakLocked(true);
    
    // 🔥 【修复】立即锁定状态，防止异步等待期间倒计时归零触发朗读
    isListeningRef.current = true; 

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true
      });
      startMicMeter(stream);
      recorderStreamRef.current = stream;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const recorderContext = new AudioContextClass();
      recorderContextRef.current = recorderContext;
      const source = recorderContext.createMediaStreamSource(stream);
      const processor = recorderContext.createScriptProcessor(4096, 1, 1);
      recorderProcessorRef.current = processor;
      pcmChunksRef.current = [];

      processor.onaudioprocess = (e) => {
        if (!isListeningRef.current) return;
        const input = e.inputBuffer.getChannelData(0);
        pcmChunksRef.current.push(new Float32Array(input));
      };

      source.connect(processor);
      processor.connect(recorderContext.destination);

      setIsListening(true); 
      // isListeningRef.current = true; // 已前置
      setSpokenText(''); setScore(null); setFeedback(''); 
    } catch (err) {
      stopMicMeter();
      console.error(err); 
      alert("无法访问麦克风"); 
      isListeningRef.current = false; // 失败则解锁
      setIsSpeakLocked(false);
    }
  };

  const stopRecording = () => {
    stopMicMeter();
    stopSpeaking();
    setIsSpeakLocked(false);
    if (isListening) {
      setIsListening(false); 
      isListeningRef.current = false;
      try {
        if (recorderProcessorRef.current) {
          recorderProcessorRef.current.disconnect();
          recorderProcessorRef.current.onaudioprocess = null;
        }
        if (recorderContextRef.current) {
          recorderContextRef.current.close().catch(() => {});
        }
      } catch {}

      const rawChunks = pcmChunksRef.current;
      const sourceRate = recorderContextRef.current?.sampleRate || 48000;
      const wavBuffer = encodeWav(rawChunks, sourceRate, 16000);
      const audioBlob = new Blob([wavBuffer], { type: 'audio/wav' });
      transcribeAudio(audioBlob).then((text) => {
        if (text) judgeSpeaking(text, answerText);
      });

      if (recorderStreamRef.current) {
        recorderStreamRef.current.getTracks().forEach(track => track.stop());
      }

      recorderProcessorRef.current = null;
      recorderContextRef.current = null;
      recorderStreamRef.current = null;
      pcmChunksRef.current = [];

      if (timeLeft <= 0 && !showAnswer) setShowAnswer(true);
    }
  };

  const toggleListening = () => { if (isListening) stopRecording(); else { stopSpeaking(); startRecording(); } };

  const testMic = async () => {
    stopMicMeter();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true
      });
      startMicMeter(stream);
      // stop tracks after a short probe so it doesn't keep the mic open
      setTimeout(() => {
        stream.getTracks().forEach((t) => t.stop());
      }, 1500);
    } catch (err) {
      console.error(err);
      alert("无法访问麦克风");
    }
  };

  const speak = (text) => {
    if (isSpeakLocked) return;
    if (!synthRef.current) return;
    synthRef.current.cancel(); 
    const utterance = new SpeechSynthesisUtterance(text);
    const preferredVoice = voiceList.find(v => v.name === 'Google US English') || voiceList.find(v => v.lang === 'en-US');
    if (preferredVoice) utterance.voice = preferredVoice;
    utterance.rate = 0.9; 
    synthRef.current.speak(utterance);
  };
  const stopSpeaking = () => { if (synthRef.current) synthRef.current.cancel(); };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.repeat) return;
      if (e.code === 'KeyK') {
        toggleListening();
        return;
      }
      if (e.code === 'KeyJ') {
        if (showAnswer && answerText && !isListeningRef.current && !isSpeakLocked) {
          speak(answerText);
        }
        return;
      }
      if (e.code === 'KeyL') {
        stopSpeaking();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isListening, answerText, showAnswer, isSpeakLocked]); 

  useEffect(() => {
    if (!currentCard || !isActive) return;
    const dynamicTime = Math.max(7, Math.ceil(answerText.split(/\s+/).length / 2) + 5);
    let timer;
    if (!showAnswer) {
      setTimeLeft(dynamicTime); setTotalTime(dynamicTime);
      setSpokenText(''); setScore(null); setFeedback('');
    } else {
      setTimeLeft(dynamicTime); setTotalTime(dynamicTime);
      // 🔥 【修复】只有在不录音的时候才朗读
      if (!isListeningRef.current && !isListening && !isSpeakLocked) {
        speak(answerText);
      }
    }
    timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 0) {
          if (isListeningRef.current) return 0;
          clearInterval(timer);
          if (!showAnswer) setShowAnswer(true); 
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { clearInterval(timer); if (synthRef.current) synthRef.current.cancel(); };
  }, [currentCard, showAnswer, isActive, answerText]); 

  const handleReview = async (quality) => {
    if (synthRef.current) synthRef.current.cancel();
    if (isListening) stopRecording(); 
    if (quality === 0) setStreak(0);
    const nextIndex = currentIndex + 1;
    fetch('/api/cards', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'review', id: currentCard.id, quality }) });
    setShowAnswer(false);
    if (nextIndex < cards.length) { setCurrentIndex(nextIndex); } else { setLoading(true); await loadCards(); }
  };

  // === 🎨 主题样式映射 ===
  const theme = {
    bg: isDarkMode ? 'bg-black text-white' : 'bg-[#f3f4f6] text-gray-900',
    card: isDarkMode ? 'bg-gray-950 border-gray-800' : 'bg-white border-gray-200 shadow-xl',
    header: isDarkMode ? 'bg-gray-900/30 border-gray-900' : 'bg-white border-gray-200 shadow-sm',
    targetBox: isDarkMode ? 'bg-gray-900/50' : 'bg-gray-100',
    targetText: isDarkMode ? 'text-white' : 'text-gray-900',
    recordBox: isDarkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-200 shadow-sm',
    answerBox: isDarkMode ? 'bg-green-950/10' : 'bg-green-50 border-green-200',
    btnReveal: isDarkMode ? 'bg-gray-900 text-gray-400' : 'bg-gray-800 text-white',
    btnFail: isDarkMode ? 'bg-red-950/80' : 'bg-red-100 text-red-700',
    btnPass: isDarkMode ? 'bg-green-950/80' : 'bg-green-100 text-green-700',
  };

  if (!isActive) return <div className={`min-h-screen flex flex-col items-center justify-center cursor-pointer p-4 transition-colors duration-300 ${isDarkMode ? 'bg-black text-white' : 'bg-gray-100 text-gray-800'}`} onClick={() => { setIsActive(true); speak("System Online"); }}><div className={`text-center animate-pulse border-4 p-10 rounded-xl ${isDarkMode ? 'border-red-600 bg-red-900/20' : 'border-blue-600 bg-white shadow-xl'}`}><h1 className={`text-6xl font-black mb-6 ${isDarkMode ? 'text-red-500' : 'text-blue-600'}`}>⚠️ 点击激活</h1></div></div>;
  if (loading) return <div className={`min-h-screen flex items-center justify-center text-2xl animate-pulse ${isDarkMode ? 'bg-black text-white' : 'bg-gray-100 text-gray-800'}`}>RELOADING...</div>;
  if (!currentCard) return <div className={`min-h-screen flex flex-col items-center justify-center ${isDarkMode ? 'bg-black text-green-500' : 'bg-gray-100 text-green-700'}`}><h1 className="text-6xl font-black mb-4">MISSION COMPLETE</h1><Link href="/" className="px-8 py-3 bg-gray-800 text-white rounded border border-gray-600 hover:bg-gray-700">RETURN TO BASE</Link></div>;

  return (
    <div className={`min-h-screen flex flex-col items-center p-4 transition-colors duration-300 ${
      isPunishing ? 'bg-red-800' : isRewardMode ? 'bg-purple-900' : theme.bg
    }`}>
      {/* 全屏红闪特效 */}
      {isPunishing && <div className="fixed inset-0 z-[9999] bg-red-600/80 animate-pulse pointer-events-none"></div>}

      <div className={`fixed top-0 left-0 w-full h-4 z-50 ${isDarkMode ? 'bg-gray-900' : 'bg-gray-200'}`}>
        <div className={`h-full transition-all duration-1000 ease-linear ${showAnswer ? 'bg-green-600' : 'bg-red-600'}`} style={{width: `${(timeLeft / totalTime) * 100}%`}}></div>
      </div>

      <div className={`mt-8 w-full max-w-3xl border-2 rounded-xl overflow-hidden h-[85vh] flex flex-col relative z-10 transition-colors duration-300 ${theme.card}`}>
        <div className={`flex justify-between items-center p-4 border-b ${theme.header}`}>
           {!isHardwareConnected ? (
             <button onClick={connectHardware} className="text-xs bg-red-900/30 border border-red-600 text-red-400 px-3 py-1 rounded hover:bg-red-900 animate-pulse">🔌 CONNECT SHOCK DEVICE</button>
           ) : (
             <div className="text-xs text-green-500 font-bold border border-green-600 bg-green-900/20 px-3 py-1 rounded">⚡️ ARMED</div>
           )}
           <div className={`font-mono font-bold text-xl ${streak > 0 ? 'text-blue-400' : 'text-gray-500'}`}>STREAK: {streak}</div>
           
           {/* 当日单句成功次数 */}
           <div className="text-xs text-blue-400 font-bold border border-blue-600 bg-blue-900/20 px-3 py-1 rounded flex items-center gap-1 mr-2">
              📅 <span className="text-lg">
                {(() => {
                   const chinaToday = new Date(new Date().getTime() + 8 * 60 * 60 * 1000).toISOString().split('T')[0];
                   return currentCard?.dailySuccess?.date === chinaToday ? currentCard.dailySuccess.count : 0;
                })()}
              </span>
           </div>

           {/* 成功次数 */}
           <div className="text-xs text-yellow-500 font-bold border border-yellow-600 bg-yellow-900/20 px-3 py-1 rounded flex items-center gap-1">
              🏆 <span className="text-lg">{currentCard?.successCount || 0}</span>
           </div>

           <div className={`text-3xl font-mono font-bold ${timeLeft === 0 && isListening ? 'text-red-500 animate-ping' : isDarkMode ? 'text-gray-700' : 'text-gray-400'}`}>{timeLeft === 0 && isListening ? "OVERTIME" : timeLeft}</div>
        </div>

        {/* 🔥 [新增代码] 核心协议进度条 (嵌入在 Header 下方) */}
        <div className={`px-4 py-2 border-b text-xs ${isDarkMode ? 'bg-gray-900 border-gray-800' : 'bg-gray-50 border-gray-200'}`}>
          <div className="flex justify-between items-center mb-1">
             <span className={`font-bold uppercase tracking-wider ${isDarkMode ? 'text-gray-500' : 'text-gray-400'}`}>PROTOCOL STATUS</span>
             <span className={`font-mono font-bold ${isDarkMode ? 'text-blue-400' : 'text-blue-600'}`}>{protocolPercent.toFixed(4)}%</span>
          </div>
          <div className={`w-full h-1.5 rounded-full overflow-hidden ${isDarkMode ? 'bg-gray-800' : 'bg-gray-200'}`}>
             <div className="h-full bg-blue-600 transition-all duration-500" style={{ width: `${Math.max(2, protocolPercent)}%` }}></div>
          </div>
        </div>

        <div className="flex-1 flex flex-col p-6 overflow-y-auto custom-scrollbar gap-6">
          <div className={`w-full border-l-4 border-red-600 p-4 rounded transition-colors ${theme.targetBox}`}>
            {/* 🔥 修改点：UI 标签更清晰，避免歧义 */}
            <div className="text-red-500/80 text-xs mb-2 uppercase tracking-widest font-bold">TOPIC (中文)</div>
            <div className={`${qSize} font-bold leading-snug break-words whitespace-pre-wrap ${theme.targetText}`}>{questionText}</div>
          </div>

          <div className={`w-full p-5 rounded-lg border-2 transition-all flex flex-col gap-4 ${isListening ? 'border-red-500 bg-red-950/20' : theme.recordBox}`}>
             <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span className={`${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>Mic Source:</span>
                  <select
                    className={`bg-transparent border ${isDarkMode ? 'border-gray-700 text-gray-200' : 'border-gray-300 text-gray-700'} rounded px-2 py-0.5`}
                    value={selectedMicId}
                    onChange={(e) => setSelectedMicId(e.target.value)}
                  >
                    {audioInputs.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>{d.label || 'Microphone'}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={testMic}
                    className={`ml-2 px-2 py-0.5 rounded border text-xs ${isDarkMode ? 'border-gray-700 text-gray-300' : 'border-gray-300 text-gray-600'}`}
                  >
                    Test
                  </button>
                  <span className={`ml-2 text-xs ${isDarkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                    Active: {activeMicLabel || '—'}
                  </span>
                </div>
                <div className="flex-1"></div>
             </div>
             <div className="flex items-center justify-between">
                <div className="flex-1">
                   {isListening ? (
                     <div className="text-red-400 animate-pulse font-mono font-bold flex items-center gap-2">● RECORDING...</div>
                   ) : isTranscribing ? (
                     <div className="text-yellow-400 animate-pulse font-mono">⏳ doubao  LISTENING...</div>
                   ) : isAiJudging ? (
                     <div className="text-blue-400 animate-pulse font-mono">🤖 DEEPSEEK JUDGING...</div>
                   ) : (
                     <div className="text-gray-500 font-mono text-sm">READY</div>
                   )}
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <div className={`h-3 w-56 min-w-[220px] rounded-full overflow-hidden border ${isDarkMode ? 'border-gray-700 bg-gray-800/70' : 'border-gray-300 bg-gray-200'}`}>
                    <div className="h-full bg-green-500 transition-all duration-100" style={{ width: `${Math.max(3, Math.min(100, Math.round(micLevel * 140)))}%` }}></div>
                  </div>
                  <div className={`text-xs font-mono ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>MIC {Math.round(micLevel * 100)}%</div>
                </div>
                <button onClick={toggleListening} className={`w-14 h-14 rounded-full flex items-center justify-center transition-all shadow-lg ${isListening ? 'bg-red-600 animate-pulse' : 'bg-gray-700 hover:bg-gray-600 text-white'}`}><span className="text-2xl">{isListening ? '⬛' : '🎤'}</span></button>
             </div>
             
             {spokenText && (
               <div className={`p-3 rounded border ${isDarkMode ? 'bg-black/40 border-gray-700' : 'bg-gray-100 border-gray-300'}`}>
                 <div className="text-xs text-gray-500 mb-1">INPUT (FROM doubao):</div>
                 <div className={`font-mono text-sm break-words whitespace-pre-wrap ${isDarkMode ? 'text-gray-300' : 'text-gray-800'}`}>{spokenText}</div>
               </div>
             )}

             {score !== null && !isListening && !isAiJudging && !isTranscribing && (
               <div className="mt-2 animate-fadeIn">
                 <div className="flex items-baseline gap-4 mb-2"><span className={`text-5xl font-black ${score >= 80 ? 'text-green-500' : score >= 60 ? 'text-yellow-500' : 'text-red-500'}`}>{score}%</span></div>
                 <div className={`w-full border p-4 rounded text-left max-h-[200px] overflow-y-auto custom-scrollbar shadow-inner ${isDarkMode ? 'bg-black border-gray-700' : 'bg-gray-50 border-gray-300'}`}><div className="text-xs text-blue-400 mb-2 font-bold tracking-wider">/// DEEPSEEK REPORT ///</div><div className={`text-sm font-mono whitespace-pre-wrap leading-relaxed ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>{feedback}</div></div>
               </div>
             )}
          </div>

          {showAnswer && (
            <div className={`w-full border-l-4 border-green-500 p-4 rounded animate-fadeInUp ${theme.answerBox}`}>
              {/* 🔥 修改点：UI 标签更清晰，避免歧义 */}
              <div className="text-green-600 text-xs mb-2 uppercase tracking-widest font-bold">ANSWER (英文)</div>
              <div className={`${aSize} font-mono text-green-600 font-bold break-words whitespace-pre-wrap`}>{answerText}</div>
              <div className="flex gap-3 mt-4">
                <button onClick={(e) => { e.stopPropagation(); speak(answerText); }} className="px-4 py-2 bg-blue-900/50 border border-blue-500 text-blue-300 hover:bg-blue-900 rounded flex items-center gap-2 text-sm font-bold"><span>🔊 Replay</span></button>
                <button onClick={(e) => { e.stopPropagation(); stopSpeaking(); }} className="px-4 py-2 bg-gray-800 border border-gray-600 text-gray-400 hover:bg-gray-700 rounded flex items-center text-sm font-bold"><span>🔇 Stop</span></button>
              </div>
            </div>
          )}
        </div>

        <div className="relative">
          <div
            className={`absolute -top-6 left-1/2 -translate-x-1/2 z-20 px-6 py-2 rounded-full font-mono text-sm tracking-widest shadow-xl border transition-all ${
              isListening
                ? 'bg-red-600 border-red-400 text-white animate-pulse'
                : isDarkMode
                  ? 'bg-gray-800 border-gray-600 text-gray-200 hover:bg-gray-700'
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-100'
            }`}
          >
            <button type="button" onClick={toggleListening}>
              {isListening ? 'STOP RECORDING' : 'START RECORDING'}
            </button>
          </div>
          <div className={`h-20 grid grid-cols-2 text-xl font-bold flex-shrink-0 border-t-2 ${isDarkMode ? 'border-gray-800' : 'border-gray-200'}`}>
          {!showAnswer ? (
            <button disabled={isListening} onClick={() => setShowAnswer(true)} className={`col-span-2 tracking-widest ${theme.btnReveal} ${isListening ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-90'}`}>
              {isListening ? "RECORDING..." : "REVEAL (SPACE)"}
            </button>
          ) : (
            <>
              <button onClick={() => handleReview(0)} className={`flex flex-col items-center justify-center gap-1 border-r ${isDarkMode ? 'border-gray-900 text-red-500' : 'border-red-200 text-red-800'} ${theme.btnFail}`}><span>FAIL</span></button>
              <button onClick={() => handleReview(1)} className={`flex flex-col items-center justify-center gap-1 ${isDarkMode ? 'text-green-500' : 'text-green-800'} ${theme.btnPass}`}><span>PASS</span></button>
            </>
          )}
          </div>
        </div>
      </div>
      <div className="mt-2 text-gray-500 font-mono text-xs uppercase">Press 'K' to Toggle Mic | Auto-Shock Enabled</div>
    </div>
  );
}
