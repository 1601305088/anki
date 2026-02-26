import fs from 'fs';
import path from 'path';

const dataDir = path.join(process.cwd(), 'data');
const dbFile = path.join(dataDir, 'cards.json');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export function getCards() {
  if (!fs.existsSync(dbFile)) return [];
  const fileData = fs.readFileSync(dbFile, 'utf8');
  try { return JSON.parse(fileData); } catch (e) { return []; }
}

export function saveCards(cards) {
  fs.writeFileSync(dbFile, JSON.stringify(cards, null, 2));
}

export function addCards(newCardsData) {
  const cards = getCards();
  const timestamp = new Date().toISOString();
  
  const newEntries = newCardsData.map((c, index) => ({
    id: Date.now().toString() + '-' + index,
    front: c.front,
    back: c.back,
    tags: c.tags || [],
    image: c.image || '',
    step: 0,
    isGraduated: false,
    interval: 0,
    dueDate: timestamp,
    createdAt: timestamp
  }));

  cards.push(...newEntries);
  saveCards(cards);
  return newEntries.length;
}

export function updateCard(updatedCard) {
  let cards = getCards();
  const index = cards.findIndex(c => c.id === updatedCard.id);
  if (index !== -1) {
    cards[index] = updatedCard;
    saveCards(cards);
    return true;
  }
  return false;
}

// === 新增：删除功能 ===
export function deleteCard(id) {
  let cards = getCards();
  const newCards = cards.filter(c => c.id !== id);
  if (newCards.length !== cards.length) {
    saveCards(newCards);
    return true;
  }
  return false;
}