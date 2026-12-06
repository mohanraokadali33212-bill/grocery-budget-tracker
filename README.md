# Grocery Budget Manager

A local-first grocery budget, shopping trip, expense, and pantry tracker with a zero-dependency Node.js + SQLite backend.

## Features

- **Dashboard**: Monthly budget overview, active trip progress, and pantry expiry alerts.
- **Shopping Trip**: Live shopping checklist with integer quantity controls (`1, 2, 3...`), running cart total, and one-click trip completion that logs the bill and updates your pantry.
- **Expenses & Bills**: Log grocery bills with store, payment method, category, optional expiry date, notes, and receipt photo uploads.
- **Pantry & Fridge**: Track food inventory by location (`Fridge`, `Freezer`, `Pantry`), low-stock flags, and expiry dates.
- **Local Persistence**: All data is stored locally in `grocery.db` (SQLite) and receipt images are saved in `uploads/`.

## Requirements

- **Node.js 22.5+** (uses built-in `node:sqlite` and `node:test`; no `npm install` needed).

## Quick Start

1. Clone the repository:
   ```bash
   git clone <your-repo-url>
   cd grocery
   ```
2. Start the local server:
   ```bash
   npm start
   ```
3. Open **http://127.0.0.1:3000** in your browser.

On first run, `grocery.db` and `uploads/` are created automatically and seeded with sample data. You can reset to sample data anytime from **Profile & Settings** in the app.

## Running Tests

```bash
npm test
```

## Project Structure

- `Grocery-Budget-Manager.html` — Single-file frontend UI
- `server.js` — Zero-dependency HTTP server and REST API
- `db.js` — SQLite schema, seeding, and persistence layer
- `server.test.js` — Automated API and database persistence tests
- `package.json` — Project metadata and scripts (`start`, `test`)
