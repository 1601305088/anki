import { NextResponse } from 'next/server';
import { getCards, addCards, updateCard, deleteCard } from '@/lib/db';

const LEARNING_STEPS = [1, 5, 10, 20, 60]; 

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('mode');

  let allCards = getCards();
  const now = new Date();

  // Dashboard 模式：返回全部
  if (mode === 'dashboard') {
    const sortedCards = allCards.sort((a, b) => {
       const dateA = a.dueDate ? new Date(a.dueDate) : new Date(0);
       const dateB = b.dueDate ? new Date(b.dueDate) : new Date(0);
       return dateA - dateB;
    });
    return NextResponse.json(sortedCards);
  }

  // Study 模式
  let dueCards = allCards
    .filter(card => !card.dueDate || new Date(card.dueDate) <= now)
    .sort((a, b) => {
       const dateA = a.dueDate ? new Date(a.dueDate) : new Date(0);
       const dateB = b.dueDate ? new Date(b.dueDate) : new Date(0);
       return dateA - dateB;
    });

  return NextResponse.json(dueCards);
}

export async function POST(request) {
  try {
    const body = await request.json();
    
    // 1. 批量导入
    if (body.action === 'bulk_import') {
       const count = addCards(body.cards);
       return NextResponse.json({ success: true, count });
    }

// 🔥 新增功能：单独增加成功次数 (同时处理总次数和每日次数)
    if (body.action === 'increment_success') {
      const { id } = body;
      const cards = getCards();
      const card = cards.find(c => c.id === id);
      if (card) {
        // 1. 累加总次数 (保持原逻辑)
        card.successCount = (card.successCount || 0) + 1;

        // 2. 每日计数逻辑 (新增)
        const chinaDate = new Date(new Date().getTime() + 8 * 60 * 60 * 1000);
        const today = chinaDate.toISOString().split('T')[0]; // 获取 YYYY-MM-DD (中国时区)
        // 如果还没有 dailySuccess 记录，或者记录的日期不是今天，则重置为 1
        if (!card.dailySuccess || card.dailySuccess.date !== today) {
          card.dailySuccess = { date: today, count: 1 };
        } else {
          // 如果是今天，就 +1
          card.dailySuccess.count += 1;
        }

        updateCard(card);
        return NextResponse.json({ 
          success: true, 
          newCount: card.successCount,
          dailyCount: card.dailySuccess.count 
        });
      }
      return NextResponse.json({ error: 'Card not found' }, { status: 404 });
    }

    // 2. 复习打卡 (SRS 算法)
    if (body.action === 'review') {
      const { id, quality } = body; 
      const cards = getCards();
      const card = cards.find(c => c.id === id);
      if (!card) return NextResponse.json({ error: 'Card not found' }, { status: 404 });

      const now = new Date();
      if (quality === 0) {
        card.step = 0;
        card.isGraduated = false;
        card.dueDate = new Date(now.getTime() + 1 * 60000).toISOString();
      } else {
        if (!card.isGraduated) {
          if (card.step < LEARNING_STEPS.length - 1) {
            card.step += 1;
            const minutes = LEARNING_STEPS[card.step];
            card.dueDate = new Date(now.getTime() + minutes * 60000).toISOString();
          } else {
            card.isGraduated = true;
            card.interval = 1;
            card.dueDate = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
          }
        } else {
          card.interval = Math.round(card.interval * 2.5);
          card.dueDate = new Date(now.getTime() + card.interval * 24 * 60 * 60 * 1000).toISOString();
        }
      }
      updateCard(card);
      return NextResponse.json(card);
    }
    return NextResponse.json({});
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 });
    
    deleteCard(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}
