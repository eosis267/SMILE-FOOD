import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const DISHES_SEED_PATH = path.join(DATA_DIR, 'dishes.json');

const EMPTY_STORE = {
  users: [],
  orders: [],
  dishes: [],
  ledger: [],
  transactions: [],
  notifications: [],
  reviews: [],
  disputes: [],
  chats: [],
  idempotencyKeys: [],
};

export function loadStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  let initialDishes = [];
  if (fs.existsSync(DISHES_SEED_PATH)) {
    try {
      initialDishes = JSON.parse(fs.readFileSync(DISHES_SEED_PATH, 'utf8'));
    } catch {}
  }

  if (!fs.existsSync(STORE_PATH)) {
    const store = { ...EMPTY_STORE, dishes: initialDishes };
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    return structuredClone(store);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const store = {
      ...structuredClone(EMPTY_STORE),
      ...parsed,
    };
    if (!store.dishes || store.dishes.length === 0) {
      store.dishes = initialDishes;
      fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    }
    return store;
  } catch {
    return structuredClone({ ...EMPTY_STORE, dishes: initialDishes });
  }
}

export function saveStore(store) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}
