const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_CATEGORIES = [
  { id: 'c1', name: 'Vegetables', icon: '🥦' },
  { id: 'c2', name: 'Fruits', icon: '🍎' },
  { id: 'c3', name: 'Dairy & Eggs', icon: '🥛' },
  { id: 'c4', name: 'Grains & Staples', icon: '🌾' },
  { id: 'c5', name: 'Bakery', icon: '🍞' },
  { id: 'c6', name: 'Snacks & Beverages', icon: '🥤' },
  { id: 'c7', name: 'Meat & Seafood', icon: '🍗' },
  { id: 'c8', name: 'Spices & Oils', icon: '🧂' },
  { id: 'c9', name: 'Household & Hygiene', icon: '🧴' },
  { id: 'c10', name: 'Other', icon: '📦' }
];

function getTodayStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
}

function createDefaultState() {
  return {
    budget: 12000,
    currency: '₹',
    user: {
      name: 'Charan',
      email: 'customer@example.com'
    },
    categories: DEFAULT_CATEGORIES.map(c => ({ ...c })),
    activeTrip: {
      id: 'trip-101',
      name: 'Weekend Supermarket Run',
      store: 'DMart',
      budget: 3000,
      status: 'active',
      date: getTodayStr(),
      items: [
        { id: 'ti-1', name: 'Amul Taaza Milk (1L)', category: 'Dairy & Eggs', price: 68, qty: 2, unit: 'packs', inCart: true },
        { id: 'ti-2', name: 'Whole Wheat Bread', category: 'Bakery', price: 45, qty: 1, unit: 'pack', inCart: true },
        { id: 'ti-3', name: 'Farm Fresh Eggs (12pk)', category: 'Dairy & Eggs', price: 95, qty: 1, unit: 'box', inCart: true },
        { id: 'ti-4', name: 'Basmati Rice (5kg)', category: 'Grains & Staples', price: 420, qty: 1, unit: 'bag', inCart: false },
        { id: 'ti-5', name: 'Fresh Potatoes (2kg)', category: 'Vegetables', price: 60, qty: 1, unit: 'kg', inCart: true }
      ]
    },
    pastTrips: [
      { id: 'pt-1', name: 'Quick Mid-Week Run', store: 'Blinkit', budget: 1000, totalCost: 740, date: getTodayStr(-3), itemCount: 4 }
    ],
    expenses: [
      { id: 'exp-1', store: 'DMart', date: getTodayStr(-2), amount: 2450, method: 'UPI', notes: 'Monthly staples & household snacks', receiptImage: null, category: 'Grains & Staples' },
      { id: 'exp-2', store: 'Blinkit', date: getTodayStr(-1), amount: 480, method: 'UPI', notes: 'Quick breakfast delivery', receiptImage: null, category: 'Dairy & Eggs' },
      { id: 'exp-3', store: 'Local Kirana', date: getTodayStr(-5), amount: 850, method: 'Cash', notes: 'Spices, tea, and sugar', receiptImage: null, category: 'Spices & Oils' }
    ],
    pantry: [
      { id: 'p-1', name: 'Amul Taaza Milk', category: 'Dairy & Eggs', location: 'Fridge', qty: 2, unit: 'packs', expiryDate: getTodayStr(2), isLowStock: false },
      { id: 'p-2', name: 'Whole Wheat Bread', category: 'Bakery', location: 'Pantry', qty: 1, unit: 'pack', expiryDate: getTodayStr(3), isLowStock: false },
      { id: 'p-3', name: 'Basmati Rice (5kg)', category: 'Grains & Staples', location: 'Pantry', qty: 1, unit: 'bag', expiryDate: getTodayStr(120), isLowStock: false },
      { id: 'p-4', name: 'Fresh Tomatoes', category: 'Vegetables', location: 'Fridge', qty: 1, unit: 'kg', expiryDate: getTodayStr(1), isLowStock: true },
      { id: 'p-5', name: 'Amul Butter (500g)', category: 'Dairy & Eggs', location: 'Fridge', qty: 1, unit: 'pack', expiryDate: getTodayStr(25), isLowStock: false },
      { id: 'p-6', name: 'Green Peas (Frozen)', category: 'Vegetables', location: 'Freezer', qty: 1, unit: 'pack', expiryDate: getTodayStr(90), isLowStock: false }
    ]
  };
}

const MIME_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
};

/**
 * Creates or opens the local SQLite database and exposes state persistence methods.
 */
function createDatabase(dbPath, uploadsDir) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      budget REAL NOT NULL,
      currency TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_email TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      store TEXT NOT NULL,
      budget REAL NOT NULL,
      total_cost REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
      date TEXT NOT NULL,
      item_count INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS trip_items (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      in_cart INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (trip_id) REFERENCES trips(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      store TEXT NOT NULL,
      date TEXT NOT NULL,
      amount REAL NOT NULL,
      method TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      receipt_image TEXT,
      category TEXT NOT NULL,
      expiry_date TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pantry (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      qty REAL NOT NULL,
      unit TEXT NOT NULL,
      expiry_date TEXT,
      is_low_stock INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  const expenseCols = db.prepare('PRAGMA table_info(expenses)').all();
  if (!expenseCols.some(c => c.name === 'expiry_date')) {
    db.exec('ALTER TABLE expenses ADD COLUMN expiry_date TEXT;');
  }

  function persistReceiptImage(receiptImage) {
    if (!receiptImage || typeof receiptImage !== 'string') return null;
    if (!receiptImage.startsWith('data:image/')) return receiptImage;

    const match = receiptImage.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!match) return receiptImage;

    const mime = match[1].toLowerCase();
    const ext = MIME_EXTENSIONS[mime] || 'png';
    const buffer = Buffer.from(match[2], 'base64');
    const filename = `receipt-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.writeFileSync(path.join(uploadsDir, filename), buffer);
    return `/uploads/${filename}`;
  }

  function saveState(nextState) {
    const categories = Array.isArray(nextState.categories) && nextState.categories.length > 0
      ? nextState.categories
      : DEFAULT_CATEGORIES;

    const insertSetting = db.prepare(`
      INSERT INTO settings (id, budget, currency, user_name, user_email)
      VALUES (1, ?, ?, ?, ?)
    `);
    const insertCategory = db.prepare(`
      INSERT INTO categories (id, name, icon, sort_order)
      VALUES (?, ?, ?, ?)
    `);
    const insertTrip = db.prepare(`
      INSERT INTO trips (id, name, store, budget, total_cost, status, date, item_count, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertTripItem = db.prepare(`
      INSERT INTO trip_items (id, trip_id, name, category, price, qty, unit, in_cart, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertExpense = db.prepare(`
      INSERT INTO expenses (id, store, date, amount, method, notes, receipt_image, category, expiry_date, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPantry = db.prepare(`
      INSERT INTO pantry (id, name, category, location, qty, unit, expiry_date, is_low_stock, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`
        DELETE FROM trip_items;
        DELETE FROM trips;
        DELETE FROM expenses;
        DELETE FROM pantry;
        DELETE FROM categories;
        DELETE FROM settings;
      `);

      insertSetting.run(
        Number(nextState.budget) || 0,
        nextState.currency || '₹',
        nextState.user?.name || 'User',
        nextState.user?.email || 'customer@example.com'
      );

      categories.forEach((cat, idx) => {
        insertCategory.run(String(cat.id), String(cat.name), String(cat.icon || '📦'), idx);
      });

      if (nextState.activeTrip) {
        const t = nextState.activeTrip;
        const items = Array.isArray(t.items) ? t.items : [];
        insertTrip.run(
          String(t.id),
          String(t.name || 'Shopping Trip'),
          String(t.store || 'Supermarket'),
          Number(t.budget) || 0,
          0,
          'active',
          String(t.date || getTodayStr()),
          items.length,
          0
        );
        items.forEach((item, idx) => {
          insertTripItem.run(
            String(item.id),
            String(t.id),
            String(item.name),
            String(item.category || 'Other'),
            Number(item.price) || 0,
            Number(item.qty) || 1,
            String(item.unit || 'pack'),
            item.inCart ? 1 : 0,
            idx
          );
        });
      }

      const pastTrips = Array.isArray(nextState.pastTrips) ? nextState.pastTrips : [];
      pastTrips.forEach((pt, idx) => {
        insertTrip.run(
          String(pt.id),
          String(pt.name || 'Completed Trip'),
          String(pt.store || 'Supermarket'),
          Number(pt.budget) || 0,
          Number(pt.totalCost) || 0,
          'completed',
          String(pt.date || getTodayStr()),
          Number(pt.itemCount) || 0,
          idx + 1
        );
      });

      const expenses = Array.isArray(nextState.expenses) ? nextState.expenses : [];
      expenses.forEach((exp, idx) => {
        const storedImage = persistReceiptImage(exp.receiptImage);
        insertExpense.run(
          String(exp.id),
          String(exp.store || 'Supermarket'),
          String(exp.date || getTodayStr()),
          Number(exp.amount) || 0,
          String(exp.method || 'UPI'),
          String(exp.notes || ''),
          storedImage,
          String(exp.category || 'Other'),
          exp.expiryDate ? String(exp.expiryDate) : null,
          idx
        );
      });

      const pantry = Array.isArray(nextState.pantry) ? nextState.pantry : [];
      pantry.forEach((item, idx) => {
        insertPantry.run(
          String(item.id),
          String(item.name),
          String(item.category || 'Other'),
          String(item.location || 'Pantry'),
          Number(item.qty) || 0,
          String(item.unit || 'units'),
          item.expiryDate ? String(item.expiryDate) : null,
          item.isLowStock ? 1 : 0,
          idx
        );
      });

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return getState();
  }

  function getState() {
    const setting = db.prepare('SELECT * FROM settings WHERE id = 1').get();
    if (!setting) {
      return saveState(createDefaultState());
    }

    const categories = db.prepare('SELECT id, name, icon FROM categories ORDER BY sort_order ASC').all();

    const activeRow = db.prepare("SELECT * FROM trips WHERE status = 'active' ORDER BY sort_order ASC LIMIT 1").get();
    let activeTrip = null;
    if (activeRow) {
      const itemRows = db.prepare('SELECT * FROM trip_items WHERE trip_id = ? ORDER BY sort_order ASC').all(activeRow.id);
      activeTrip = {
        id: activeRow.id,
        name: activeRow.name,
        store: activeRow.store,
        budget: activeRow.budget,
        status: activeRow.status,
        date: activeRow.date,
        items: itemRows.map(r => ({
          id: r.id,
          name: r.name,
          category: r.category,
          price: r.price,
          qty: r.qty,
          unit: r.unit,
          inCart: Boolean(r.in_cart)
        }))
      };
    }

    const pastRows = db.prepare("SELECT * FROM trips WHERE status = 'completed' ORDER BY sort_order ASC").all();
    const pastTrips = pastRows.map(r => ({
      id: r.id,
      name: r.name,
      store: r.store,
      budget: r.budget,
      totalCost: r.total_cost,
      date: r.date,
      itemCount: r.item_count
    }));

    const expenseRows = db.prepare('SELECT * FROM expenses ORDER BY sort_order ASC').all();
    const expenses = expenseRows.map(r => ({
      id: r.id,
      store: r.store,
      date: r.date,
      amount: r.amount,
      method: r.method,
      notes: r.notes,
      receiptImage: r.receipt_image,
      category: r.category,
      expiryDate: r.expiry_date || null
    }));

    const pantryRows = db.prepare('SELECT * FROM pantry ORDER BY sort_order ASC').all();
    const pantry = pantryRows.map(r => ({
      id: r.id,
      name: r.name,
      category: r.category,
      location: r.location,
      qty: r.qty,
      unit: r.unit,
      expiryDate: r.expiry_date,
      isLowStock: Boolean(r.is_low_stock)
    }));

    return {
      budget: setting.budget,
      currency: setting.currency,
      user: {
        name: setting.user_name,
        email: setting.user_email
      },
      categories,
      activeTrip,
      pastTrips,
      expenses,
      pantry
    };
  }

  function resetState() {
    return saveState(createDefaultState());
  }

  // Seed default data on initial creation if empty
  getState();

  return {
    getState,
    saveState,
    resetState,
    close: () => db.close()
  };
}

module.exports = {
  createDatabase,
  createDefaultState
};
