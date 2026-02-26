'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function Home() {
  // === 状态管理 ===
  const [showModal, setShowModal] = useState(false);
  const [importMode, setImportMode] = useState('article'); 
  const [bulkText, setBulkText] = useState('');
  const [articleFront, setArticleFront] = useState('');
  const [articleBack, setArticleBack] = useState('');
  const [dashboardData, setDashboardData] = useState([]);
  const [now, setNow] = useState(new Date());

  // === 新增：展开状态管理 (只存一个ID，省内存) ===
  const [expandedId, setExpandedId] = useState(null);

  // === 1. 雷达引擎 ===
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    fetchDashboard();
    const dataTimer = setInterval(fetchDashboard, 3000); 
    return () => { clearInterval(timer); clearInterval(dataTimer); };
  }, []);

  const fetchDashboard = () => {
    fetch('/api/cards?mode=dashboard')
      .then(res => res.json())
      .then(data => setDashboardData(data));
  };

  // === 2. 删除功能 ===
  const handleDelete = async (id, e) => {
    e.stopPropagation(); // 阻止点击事件冒泡
    if (!confirm('WARNING: 确定要永久删除这条记忆吗？')) return;
    try {
      const res = await fetch(`/api/cards?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDashboardData(prev => prev.filter(c => c.id !== id));
        if (expandedId === id) setExpandedId(null); // 如果删除了展开项，重置状态
      } else {
        alert("删除失败");
      }
    } catch (err) { alert("连接中断"); }
  };

  // === 3. 辅助函数 ===
  const getTimeStatus = (dateStr) => {
    if (!dateStr) return { text: "READY NOW", color: "text-green-500", isReady: true };
    const diff = new Date(dateStr) - now;
    if (diff <= 0) return { text: ">>> READY <<<", color: "text-green-400 font-bold animate-pulse", isReady: true };
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return { text: `WAIT: ${minutes}m ${seconds}s`, color: "text-gray-500", isReady: false };
  };

  const readyCount = dashboardData.filter(c => getTimeStatus(c.dueDate).isReady).length;

  // === 4. 提交逻辑 ===
  async function handleSubmit() {
    let cards = [];
    if (importMode === 'article') {
      if (!articleFront.trim() || !articleBack.trim()) return alert("指令错误：请完整粘贴中文和英文文章！");
      cards.push({ front: articleFront.trim(), back: articleBack.trim(), tags: ['Article'], image: '' });
    } else {
      if (!bulkText.trim()) return;
      const lines = bulkText.split('\n');
      lines.forEach(line => {
        const parts = line.split(/[|｜\t]/).map(s => s.trim()).filter(s => s);
        if (parts.length >= 2) cards.push({ front: parts[0], back: parts[1], tags: [], image: '' });
      });
    }

    if (cards.length === 0) return alert("未识别到有效数据");
    
    const res = await fetch('/api/cards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'bulk_import', cards }),
    });

    if (res.ok) {
      alert(`数据注入成功！`);
      setArticleFront(''); setArticleBack(''); setBulkText('');
      setShowModal(false);
      fetchDashboard();
    }
  }

  return (
    <div className="min-h-screen bg-black text-white p-4 font-mono flex flex-col items-center">
      
      {/* 顶部控制台 */}
        <div className="w-full max-w-4xl bg-gray-900 border-2 border-red-900 p-6 rounded-xl mb-8 text-center shadow-2xl relative">



{/* === 右侧大型战术仪表盘：完全填充红框区域 === */}
        <div className="absolute top-6 right-10 text-right flex flex-col items-end gap-4 z-50 w-[450px]">
          
          {/* 1. 今日战绩 - 巨型数字显示 */}
          <div className="flex flex-col items-end border-b border-blue-900/30 pb-2 w-full">
            <div className="text-blue-500 text-xs font-bold uppercase tracking-[0.4em] mb-1">Sector Daily Output</div>
            <div className="flex items-baseline gap-2">
              <span className="text-6xl font-black text-blue-400 font-mono drop-shadow-[0_0_20px_rgba(96,165,250,0.6)]">
                {dashboardData.reduce((acc, card) => {
                  const chinaToday = new Date(new Date().getTime() + 8 * 60 * 60 * 1000).toISOString().split('T')[0];
                  return acc + ((card.dailySuccess?.date === chinaToday) ? card.dailySuccess.count : 0);
                }, 0)}
              </span>
              <span className="text-sm text-blue-900 font-black">SUCCESS_PTS</span>
            </div>
          </div>

          {/* 2. 核心协议进度条 - 撑满 450px 宽度 (对应 image_737ee4.png 风格) */}
          <div className="flex flex-col items-end w-full">
            <div className="text-sm font-mono font-bold text-cyan-400 mb-3 flex justify-between w-full items-end">
              <div className="flex flex-col items-start">
                 <span className="text-gray-600 text-[10px] uppercase tracking-widest">Protocol Status</span>
                 <span className="text-lg tracking-tighter">OPERATIONAL</span>
              </div>
              {/* 高精度百分比显示框 */}
              <div className="bg-black border-2 border-cyan-500 px-3 py-1 shadow-[0_0_15px_rgba(6,182,212,0.4)]">
                <span className="text-xl">{((dashboardData.reduce((acc, c) => acc + (c.successCount || 0), 0) / 126000) * 100).toFixed(4)}</span>
                <span className="text-xs ml-1">%</span>
              </div>
            </div>

            {/* 进度条轨道 - 大尺寸 (h-10) */}
            <div className="w-full h-10 bg-gray-900 rounded-sm border-2 border-blue-600/40 p-[4px] shadow-[inset_0_0_20px_rgba(0,0,0,1)]">
              {/* 进度条内芯 - 蓝色斜纹发光体 */}
              <div 
                className="h-full relative transition-all duration-1000 ease-out shadow-[0_0_25px_rgba(37,99,235,0.8)]"
                style={{ 
                  // 视觉保底 4%，确保 0.18% 时也能看到明显的蓝色区域
                  width: `${Math.max(4, (dashboardData.reduce((acc, c) => acc + (c.successCount || 0), 0) / 126000) * 100)}%`,
                  backgroundColor: '#1d4ed8',
                  backgroundImage: `
                    linear-gradient(45deg, rgba(255,255,255,0.2) 25%, transparent 25%, transparent 50%, rgba(255,255,255,0.2) 50%, rgba(255,255,255,0.2) 75%, transparent 75%, transparent),
                    linear-gradient(to bottom, rgba(255,255,255,0.4), transparent)
                  `,
                  backgroundSize: '40px 40px, 100% 100%'
                }}
              >
                {/* 内部高亮扫动效果 */}
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-[pulse_1.5s_infinite]"></div>
              </div>
            </div>
          </div>

          {/* 3. 总量数据底部看板 */}
          <div className="mt-2 flex justify-between w-full items-center border-t border-red-900/30 pt-3">
             <div className="text-[10px] text-red-600 font-black uppercase tracking-widest">Global Payload Trace</div>
             <div className="text-lg text-gray-400 font-mono">
               <span className="text-red-500 font-bold">
                 {dashboardData.reduce((acc, c) => acc + (c.successCount || 0), 0).toLocaleString()}
               </span> 
               <span className="mx-2 text-gray-800">/</span> 
               <span className="text-gray-600">126,000</span>
             </div>
          </div>
        </div>
        <h1 className="text-6xl font-black text-red-600 mb-2 uppercase tracking-tighter">SURVIVAL PROTOCOL</h1>
        <div className="text-gray-400 mb-8 border-b border-gray-800 pb-4">TARGET: 30,000 // TIME: 30 DAYS</div>
        
        <div className="grid gap-4">
          <Link href="/study" className="w-full">
            <button className={`w-full py-6 text-3xl font-bold rounded border-2 transition-all ${readyCount > 0 ? 'bg-red-600 border-red-500 hover:bg-red-500 text-white animate-pulse' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
              {readyCount > 0 ? `START COMBAT (${readyCount} READY)` : "NO TARGETS (WAITING...)"}
            </button>
          </Link>
          <button onClick={() => setShowModal(true)} className="w-full py-4 bg-blue-900/30 border-2 border-blue-800 text-blue-400 font-bold rounded hover:bg-blue-900/50">
            🚀 DATA INJECTION (数据录入)
          </button>
        </div>
      </div>

      

      {/* 底部雷达列表 */}
      <div className="w-full max-w-4xl flex-1 pb-20">
        <h2 className="text-gray-500 mb-2 text-sm uppercase tracking-widest border-b border-gray-800 pb-1">
          Tactical Radar (Click row to expand)
        </h2>
        
        <div className="bg-gray-900/50 rounded border border-gray-800 overflow-hidden">
          {dashboardData.length === 0 ? (
            <div className="p-8 text-center text-gray-600">NO DATA FOUND. PLEASE IMPORT.</div>
          ) : (
            <div className="divide-y divide-gray-800">
              {dashboardData.map((card) => {
                const status = getTimeStatus(card.dueDate);
                const isExpanded = expandedId === card.id; // 判断当前行是否展开

                return (
                  <div 
                    key={card.id} 
                    // 点击切换展开状态：如果已经展开就收起(null)，否则展开当前ID
                    onClick={() => setExpandedId(isExpanded ? null : card.id)}
                    className={`flex justify-between items-start p-4 transition-all cursor-pointer group ${isExpanded ? 'bg-gray-800' : 'hover:bg-gray-800/30'}`}
                  >
                    {/* 左侧内容区 */}
                    <div className="flex-1 pr-4 overflow-hidden">
                      {/* 第一行 (Target/中文) */}
                      <div className={`text-white font-bold mb-1 ${isExpanded ? 'whitespace-pre-wrap break-words text-lg' : 'truncate'}`}>
                        {isExpanded ? card.front : (card.front.length > 60 ? card.front.slice(0, 60) + '...' : card.front)}
                      </div>
                      
                      {/* 第二行 (Response/英文) */}
                      <div className={`text-gray-400 text-sm border-l-2 border-gray-700 pl-2 mt-1 ${isExpanded ? 'whitespace-pre-wrap break-words pt-2 border-l-4 border-blue-500 text-blue-200' : 'truncate'}`}> 
                         {isExpanded ? card.back : (card.back.length > 60 ? card.back.slice(0, 60) + '...' : card.back)}
                      </div>

                      {/* 提示小箭头 */}
                      {!isExpanded && <div className="text-xs text-gray-700 mt-1">▼ 点击查看全文</div>}
                    </div>
                    
                    {/* 右侧状态区 */}
                    <div className="flex flex-col items-end gap-2 shrink-0 ml-2">
                      <div className={`text-sm font-mono ${status.color}`}>
                        {status.text}
                      </div>
                      <button 
                        onClick={(e) => handleDelete(card.id, e)}
                        className="opacity-50 group-hover:opacity-100 bg-red-900/30 hover:bg-red-600 text-red-500 hover:text-white text-xs px-3 py-1 rounded border border-red-800 transition-all"
                      >
                        [ DELETE ]
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 弹窗部分保持不变 */}
      {showModal && (
        <div className="fixed inset-0 bg-black/95 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-4xl h-[90vh] flex flex-col bg-gray-900 border border-blue-900 p-6 rounded relative shadow-[0_0_50px_rgba(0,0,255,0.2)]">
            <div className="flex justify-between mb-4 border-b border-gray-800 pb-2">
              <div className="flex gap-4">
                <button onClick={() => setImportMode('article')} className={`text-xl font-bold px-4 py-2 rounded ${importMode === 'article' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>📝 长文模式</button>
                <button onClick={() => setImportMode('bulk')} className={`text-xl font-bold px-4 py-2 rounded ${importMode === 'bulk' ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-white'}`}>📋 列表模式</button>
              </div>
              <button onClick={()=>setShowModal(false)} className="text-gray-500 hover:text-white px-4 text-2xl">&times;</button>
            </div>
            <div className="flex-1 flex flex-col gap-4 overflow-hidden">
              {importMode === 'article' ? (
                <div className="flex flex-col md:flex-row gap-4 h-full">
                  <div className="flex-1 flex flex-col">
                    <label className="text-red-400 font-bold mb-2">TARGET (中文)</label>
                    <textarea value={articleFront} onChange={e=>setArticleFront(e.target.value)} className="flex-1 bg-black border border-red-900/50 p-4 text-white font-mono resize-none focus:border-red-500 outline-none rounded" placeholder="粘贴整篇中文..." />
                  </div>
                  <div className="flex-1 flex flex-col">
                    <label className="text-green-400 font-bold mb-2">RESPONSE (英文)</label>
                    <textarea value={articleBack} onChange={e=>setArticleBack(e.target.value)} className="flex-1 bg-black border border-green-900/50 p-4 text-green-400 font-mono resize-none focus:border-green-500 outline-none rounded" placeholder="粘贴整篇英文..." />
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col">
                  <p className="text-gray-400 mb-2 text-sm">格式：中文|英文</p>
                  <textarea value={bulkText} onChange={e=>setBulkText(e.target.value)} className="flex-1 bg-black border border-gray-700 p-4 text-gray-300 font-mono text-sm resize-none focus:border-blue-500 outline-none rounded" placeholder={"句子|翻译\n..."} />
                </div>
              )}
            </div>
            <button onClick={handleSubmit} className="mt-6 bg-blue-600 text-white font-bold py-4 hover:bg-blue-500 rounded text-xl shadow-lg transition-transform active:scale-95">CONFIRM INJECTION (确认录入)</button>
          </div>
        </div>
      )}
    </div>
  );
}