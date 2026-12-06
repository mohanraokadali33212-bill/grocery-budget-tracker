const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAppServer } = require('./server');

async function startTestServer(tmpDir) {
  const { server } = createAppServer({
    rootDir: __dirname,
    dbPath: path.join(tmpDir, 'test.db'),
    uploadsDir: path.join(tmpDir, 'uploads'),
    htmlPath: path.join(__dirname, 'Grocery-Budget-Manager.html')
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

describe('Grocery Budget Manager local backend', () => {
  let tmpDir;
  let server;
  let baseUrl;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grocery-test-'));
    const started = await startTestServer(tmpDir);
    server = started.server;
    baseUrl = started.baseUrl;
  });

  afterEach(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('serves the HTML app and health endpoint', async () => {
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.match(htmlText, /Grocery-Budget-Manager|loadFromBackend/);

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
  });

  it('seeds default state and persists updates across server restarts', async () => {
    const initialRes = await fetch(`${baseUrl}/api/state`);
    assert.equal(initialRes.status, 200);
    const initialState = await initialRes.json();
    assert.equal(initialState.budget, 12000);
    assert.ok(initialState.activeTrip);

    // 1x1 transparent PNG in base64
    const samplePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    const updatedState = {
      ...initialState,
      budget: 18500,
      user: { name: 'Alex', email: 'alex@local.test' },
      expenses: [
        {
          id: 'exp-test-1',
          store: 'FreshMart',
          date: '2026-12-06',
          amount: 540,
          method: 'UPI',
          notes: 'Test receipt upload',
          receiptImage: samplePng,
          category: 'Vegetables',
          expiryDate: '2026-12-20'
        },
        ...initialState.expenses
      ]
    };

    const putRes = await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedState)
    });
    assert.equal(putRes.status, 200);
    const putJson = await putRes.json();
    assert.equal(putJson.ok, true);
    assert.equal(putJson.state.budget, 18500);
    assert.equal(putJson.state.user.name, 'Alex');

    const storedReceiptUrl = putJson.state.expenses[0].receiptImage;
    assert.match(storedReceiptUrl, /^\/uploads\/receipt-.*\.png$/);

    // Verify receipt file is served statically
    const imgRes = await fetch(`${baseUrl}${storedReceiptUrl}`);
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/png');

    // Restart server against the same SQLite database file to verify persistence
    await new Promise(resolve => server.close(resolve));
    const restarted = await startTestServer(tmpDir);
    server = restarted.server;
    baseUrl = restarted.baseUrl;

    const reloadedRes = await fetch(`${baseUrl}/api/state`);
    const reloaded = await reloadedRes.json();
    assert.equal(reloaded.budget, 18500);
    assert.equal(reloaded.user.name, 'Alex');
    assert.equal(reloaded.expenses[0].id, 'exp-test-1');
    assert.equal(reloaded.expenses[0].receiptImage, storedReceiptUrl);
    assert.equal(reloaded.expenses[0].expiryDate, '2026-12-20');
  });

  it('resets state to defaults and rejects invalid JSON', async () => {
    const badRes = await fetch(`${baseUrl}/api/state`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-json'
    });
    assert.equal(badRes.status, 400);

    const resetRes = await fetch(`${baseUrl}/api/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const resetJson = await resetRes.json();
    assert.equal(resetJson.ok, true);
    assert.equal(resetJson.state.budget, 12000);
  });
});
