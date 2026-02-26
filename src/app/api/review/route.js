import { NextResponse } from 'next/server'
import { initDatabase, get, run } from '@/lib/db'
import { calculateNextReview } from '@/lib/srs'

export async function POST(request) {
  try {
    await initDatabase()
    const { cardId, quality } = await request.json()

    const card = get('SELECT * FROM cards WHERE id = ?', [cardId])
    if (!card) {
      return NextResponse.json({ error: 'Card not found' }, { status: 404 })
    }

    const updates = calculateNextReview(card, quality)

    run(
      'UPDATE cards SET ease_factor = ?, interval = ?, repetitions = ?, next_review = ? WHERE id = ?',
      [updates.ease_factor, updates.interval, updates.repetitions, updates.next_review, cardId]
    )

    return NextResponse.json({ success: true, ...updates })
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}
