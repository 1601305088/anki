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
  const [expandedId, setExpandedId] = useState(null);

  // === 改动 1：初始化时设为 false，但在 useEffect 中读取缓存 ===
  const [isDarkMode, setIsDarkMode] = useState(false);

  // === 1. 核心引擎 ===
  useEffect(() => {
    // 🔥 核心修复：组件加载时读取本地存储
    const savedTheme = localStorage.getItem('anki_theme');
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
    }

    const timer = setInterval(() => setNow(new Date()), 1000);
    fetchDashboard();
    const dataTimer = setInterval(fetchDashboard, 3000); 
    return () => { clearInterval(timer); clearInterval(dataTimer); };
  }, []);

  // === 2. 强制同步 Body 背景色 & 保存到本地存储 ===
  useEffect(() => {
    if (isDarkMode) {
      document.body.style.backgroundColor = '#111827'; // dark
      document.body.style.color = '#ffffff';
      localStorage.setItem('anki_theme', 'dark'); // 🔥 保存状态
    } else {
      document.body.style.backgroundColor = '#f3f4f6'; // light
      document.body.style.color = '#1f2937';
      localStorage.setItem('anki_theme', 'light'); // 🔥 保存状态
    }
  }, [isDarkMode]);

  const fetchDashboard = () => {
    fetch('/api/cards?mode=dashboard')
      .then(res => res.json())
      .then(data => setDashboardData(data));
  };

  // === 3. 删除功能 ===
  const handleDelete = async (id, e) => {
    e.stopPropagation(); 
    if (!confirm('WARNING: 确定要永久删除这条记忆吗？')) return;
    try {
      const res = await fetch(`/api/cards?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDashboardData(prev => prev.filter(c => c.id !== id));
        if (expandedId === id) setExpandedId(null);
      } else {
        alert("删除失败");
      }
    } catch (err) { alert("连接中断"); }
  };

  // === 4. 辅助函数 ===
  const getTimeStatus = (dateStr) => {
    if (!dateStr) return { 
      text: "READY NOW", 
      color: isDarkMode ? "text-green-400 bg-green-900/40 border-green-800" : "text-green-600 bg-green-100 border-green-200", 
      isReady: true 
    };
    
    const diff = new Date(dateStr) - now;
    
    if (diff <= 0) return { 
      text: ">>> READY <<<", 
      color: isDarkMode ? "text-blue-400 bg-blue-900/40 border-blue-800 font-bold" : "text-blue-600 bg-blue-100 border-blue-200 font-bold", 
      isReady: true 
    };
    
    const minutes = Math.floor(diff / 60000);
    const seconds = Math.floor((diff % 60000) / 1000);
    return { 
      text: `WAIT: ${minutes}m ${seconds}s`, 
      color: isDarkMode ? "text-gray-500 bg-gray-800 border-gray-700" : "text-gray-500 bg-gray-100 border-gray-200", 
      isReady: false 
    };
  };

  const readyCount = dashboardData.filter(c => getTimeStatus(c.dueDate).isReady).length;
  
  const dailyOutput = dashboardData.reduce((acc, card) => {
    const chinaToday = new Date(new Date().getTime() + 8 * 60 * 60 * 1000).toISOString().split('T')[0];
    return acc + ((card.dailySuccess?.date === chinaToday) ? card.dailySuccess.count : 0);
  }, 0);
  
  const totalPayload = dashboardData.reduce((acc, c) => acc + (c.successCount || 0), 0);
  const protocolPercent = (totalPayload / 126000) * 100;

  // === 5. 提交逻辑 ===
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

  // === 样式主题配置 ===
  const theme = {
    bg: isDarkMode ? 'bg-gray-900' : 'bg-[#f3f4f6]',
    text: isDarkMode ? 'text-gray-100' : 'text-gray-800',
    textMuted: isDarkMode ? 'text-gray-400' : 'text-gray-500',
    card: isDarkMode ? 'bg-gray-800 border-gray-700 shadow-xl' : 'bg-white border-gray-200 shadow-sm',
    border: isDarkMode ? 'border-gray-700' : 'border-gray-200',
    inputBg: isDarkMode ? 'bg-gray-900 border-gray-600 text-white focus:ring-blue-500/50' : 'bg-gray-50 border-gray-200 text-gray-800 focus:ring-blue-500/20',
    modalBg: isDarkMode ? 'bg-gray-800' : 'bg-white',
    subBlock: isDarkMode ? 'bg-gray-700/50' : 'bg-gray-100',
    expandBlock: isDarkMode ? 'bg-gray-700/30' : 'bg-blue-50/50',
    codeBlock: isDarkMode ? 'bg-gray-900 border-gray-600 text-gray-300' : 'bg-white border-blue-100 text-gray-700',
  };

  return (
    <div className={`min-h-screen ${theme.bg} ${theme.text} font-sans p-6 flex flex-col items-center transition-colors duration-300`}>
      
      {/* 强力悬浮开关 */}
      <div className="fixed top-0 right-0 p-6 z-[9999] pointer-events-none flex justify-end">
        <button 
          onClick={(e) => {
            e.preventDefault();
            setIsDarkMode(prev => !prev);
          }}
          className={`pointer-events-auto p-3 rounded-full shadow-lg border-2 transition-transform transform active:scale-90 hover:scale-110 cursor-pointer ${isDarkMode ? 'bg-yellow-400 border-yellow-500 text-gray-900' : 'bg-gray-700 border-gray-600 text-white'}`}
          title={isDarkMode ? "Switch to Day Mode" : "Switch to Night Mode"}
          type="button"
        >
          <span className="text-xl block leading-none">{isDarkMode ? '☀️' : '🌙'}</span>
        </button>
      </div>

      {/* 顶部控制台 */}
      <div className={`w-full max-w-5xl ${theme.card} border rounded-xl mb-8 overflow-hidden transition-colors duration-300`}>
        
        {/* 头部标题区 */}
        <div className={`p-8 border-b ${theme.border} flex flex-col md:flex-row justify-between items-start md:items-center gap-6`}>
          <div>
            <h1 className={`text-3xl font-extrabold tracking-tight mb-2 ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>
              SURVIVAL PROTOCOL
            </h1>
            <div className={`text-sm font-medium inline-block px-3 py-1 rounded-full ${theme.subBlock} ${theme.textMuted}`}>
              TARGET: 30,000 &nbsp;//&nbsp; TIME: 30 DAYS
            </div>
          </div>

          {/* 右侧数据看板 */}
          <div className="flex gap-6 text-right">
            <div className="flex flex-col items-end">
              <span className={`text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>today</span>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold text-blue-500 font-mono">{dailyOutput}</span>
                <span className={`text-xs font-bold px-1 rounded ${isDarkMode ? 'bg-blue-900/50 text-blue-300' : 'bg-blue-100 text-blue-800'}`}>次</span>
              </div>
            </div>

            <div className={`flex flex-col items-end pl-6 border-l ${theme.border}`}>
              <span className={`text-xs font-bold uppercase tracking-wider ${theme.textMuted}`}>Global Payload Trace</span>
              <div className={`text-lg font-mono font-medium ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
                <span className={`font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>{totalPayload.toLocaleString()}</span>
                <span className={`mx-1 ${theme.textMuted}`}>/</span>
                <span>126,000</span>
              </div>
            </div>
          </div>
        </div>

        {/* 进度条区域 */}
        <div className={`px-8 py-6 border-b ${theme.border} ${isDarkMode ? 'bg-gray-800/50' : 'bg-gray-50'}`}>
          <div className="flex justify-between items-end mb-2">
            <span className={`text-sm font-bold uppercase tracking-wide ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>Protocol Status</span>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold px-2 py-0.5 rounded ${isDarkMode ? 'bg-green-900/50 text-green-400' : 'bg-green-100 text-green-600'}`}>进度：</span>
              <span className={`text-lg font-mono font-bold ${isDarkMode ? 'text-white' : 'text-gray-900'}`}>{protocolPercent.toFixed(4)}%</span>
            </div>
          </div>
          <div className={`w-full h-4 rounded-full overflow-hidden shadow-inner ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}>
            <div className="h-full bg-blue-600 transition-all duration-1000 ease-out relative" style={{ width: `${Math.max(2, protocolPercent)}%` }}>
              <div className="absolute inset-0 bg-white/20 w-full h-full animate-pulse"></div>
            </div>
          </div>
        </div>
        
        {/* 操作按钮 */}
        <div className={`p-8 grid grid-cols-1 md:grid-cols-2 gap-4 ${isDarkMode ? 'bg-gray-800' : 'bg-white'}`}>
          <Link href="/study" className="w-full">
            <button className={`w-full py-4 text-lg font-bold rounded-lg shadow-sm transition-all flex justify-center items-center gap-2 ${readyCount > 0 ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/30' : isDarkMode ? 'bg-gray-700 text-gray-500 border border-gray-600 cursor-not-allowed' : 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'}`}>
              {readyCount > 0 ? (
                <><span>⚔️ START COMBAT</span><span className="bg-white/20 px-2 py-0.5 rounded text-sm">READY: {readyCount}</span></>
              ) : "NO TARGETS (WAITING...)"}
            </button>
          </Link>
          <button 
            onClick={() => setShowModal(true)} 
            className={`w-full py-4 border-2 font-bold rounded-lg transition-all shadow-sm ${isDarkMode ? 'bg-gray-800 border-gray-600 text-gray-300 hover:bg-gray-700 hover:border-gray-500' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 hover:border-gray-300'}`}
          >
            🚀 DATA INJECTION (数据录入)
          </button>
        </div>
      </div>

      {/* 底部雷达列表 */}
      <div className="w-full max-w-5xl flex-1 pb-20">
        <div className="flex items-center justify-between mb-4 px-2">
          <h2 className={`text-sm font-bold uppercase tracking-widest ${theme.textMuted}`}>Tactical Radar</h2>
          <span className={`text-xs ${theme.textMuted}`}>Click row to expand details</span>
        </div>
        
        <div className={`${theme.card} border rounded-xl overflow-hidden transition-colors duration-300`}>
          {dashboardData.length === 0 ? (
            <div className={`p-12 text-center ${theme.textMuted} ${isDarkMode ? 'bg-gray-800' : 'bg-gray-50'}`}>NO DATA FOUND. PLEASE IMPORT.</div>
          ) : (
            <div className={`divide-y ${isDarkMode ? 'divide-gray-700' : 'divide-gray-100'}`}>
              {dashboardData.map((card) => {
                const status = getTimeStatus(card.dueDate);
                const isExpanded = expandedId === card.id;
                return (
                  <div 
                    key={card.id} 
                    onClick={() => setExpandedId(isExpanded ? null : card.id)}
                    className={`flex justify-between items-start p-5 transition-all cursor-pointer group ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-50'} ${isExpanded ? theme.expandBlock : (isDarkMode ? 'bg-gray-800' : 'bg-white')}`}
                  >
                    <div className="flex-1 pr-6 overflow-hidden">
                      <div className={`font-bold mb-1.5 ${isDarkMode ? 'text-gray-100' : 'text-gray-900'} ${isExpanded ? 'text-lg whitespace-pre-wrap break-words' : 'truncate'}`}>
                        {isExpanded ? card.front : (card.front.length > 60 ? card.front.slice(0, 60) + '...' : card.front)}
                      </div>
                      <div className={`text-sm transition-all ${isExpanded ? `${theme.codeBlock} whitespace-pre-wrap break-words mt-3 p-3 rounded shadow-sm` : `${theme.textMuted} truncate border-l-2 ${isDarkMode ? 'border-gray-600' : 'border-gray-300'} pl-3`}`}> 
                         {isExpanded ? card.back : (card.back.length > 60 ? card.back.slice(0, 60) + '...' : card.back)}
                      </div>
                      {!isExpanded && <div className="text-xs text-blue-500 mt-2 font-medium opacity-0 group-hover:opacity-100 transition-opacity">点击展开详情 &darr;</div>}
                    </div>
                    <div className="flex flex-col items-end gap-3 shrink-0 ml-4">
                      <div className={`text-xs font-mono font-bold px-2 py-1 rounded border ${status.color}`}>{status.text}</div>
                      <button onClick={(e) => handleDelete(card.id, e)} className={`text-xs px-3 py-1.5 rounded font-medium transition-all ${isExpanded ? `bg-red-500/10 text-red-500 border border-red-500/20 hover:bg-red-500 hover:text-white` : `opacity-0 group-hover:opacity-100 ${theme.textMuted} hover:text-red-500`}`}>[ DELETE ]</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 弹窗部分 */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[9999] transition-opacity">
          <div className={`w-full max-w-4xl h-[85vh] flex flex-col ${theme.modalBg} rounded-xl shadow-2xl overflow-hidden`}>
            <div className={`flex justify-between items-center px-6 py-4 border-b ${theme.border} ${isDarkMode ? 'bg-gray-800' : 'bg-gray-50'}`}>
               <div className={`flex gap-2 p-1 rounded-lg ${isDarkMode ? 'bg-gray-700' : 'bg-gray-200'}`}>
                <button onClick={() => setImportMode('article')} className={`text-sm font-bold px-4 py-1.5 rounded-md transition-all ${importMode === 'article' ? `${theme.modalBg} text-blue-500 shadow-sm` : `${theme.textMuted} hover:text-gray-300`}`}>📝 长文模式</button>
                <button onClick={() => setImportMode('bulk')} className={`text-sm font-bold px-4 py-1.5 rounded-md transition-all ${importMode === 'bulk' ? `${theme.modalBg} text-blue-500 shadow-sm` : `${theme.textMuted} hover:text-gray-300`}`}>📋 列表模式</button>
              </div>
              <button onClick={()=>setShowModal(false)} className={`${theme.textMuted} hover:text-gray-500 w-8 h-8 flex items-center justify-center rounded-full ${isDarkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200'} text-xl`}>&times;</button>
            </div>
            <div className={`flex-1 p-6 overflow-hidden ${theme.modalBg}`}>
              {importMode === 'article' ? (
                <div className="flex flex-col md:flex-row gap-6 h-full">
                  <div className="flex-1 flex flex-col">
                    <label className={`font-bold mb-2 text-sm ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>TARGET (中文)</label>
                    <textarea value={articleFront} onChange={e=>setArticleFront(e.target.value)} className={`flex-1 w-full p-4 font-mono text-sm resize-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none rounded-lg transition-all ${theme.inputBg}`} placeholder="在此粘贴中文内容..." />
                  </div>
                  <div className="flex-1 flex flex-col">
                    <label className={`font-bold mb-2 text-sm ${isDarkMode ? 'text-gray-300' : 'text-gray-700'}`}>RESPONSE (英文)</label>
                    <textarea value={articleBack} onChange={e=>setArticleBack(e.target.value)} className={`flex-1 w-full p-4 font-mono text-sm resize-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none rounded-lg transition-all ${theme.inputBg}`} placeholder="在此粘贴英文内容..." />
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col">
                  <p className={`mb-2 text-sm p-2 rounded ${isDarkMode ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-blue-700'}`}>格式说明：中文|英文 (每行一条)</p>
                  <textarea value={bulkText} onChange={e=>setBulkText(e.target.value)} className={`flex-1 p-4 font-mono text-sm resize-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none rounded-lg ${theme.inputBg}`} placeholder={"你好|Hello\n世界|World\n..."} />
                </div>
              )}
            </div>
            <div className={`p-6 border-t ${theme.border} ${isDarkMode ? 'bg-gray-800' : 'bg-gray-50'} flex justify-end`}>
               <button onClick={handleSubmit} className="bg-blue-600 text-white font-bold py-3 px-8 hover:bg-blue-700 rounded-lg shadow-md hover:shadow-lg transition-all active:scale-95">CONFIRM INJECTION (确认录入)</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}