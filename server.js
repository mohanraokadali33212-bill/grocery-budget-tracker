const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createDatabase } = require('./db');

const MAX_BODY_BYTES = 25 * 1024 * 1024; // 25 MB (allows receipt image uploads)

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', chunk => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Payload too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        const parsed = raw ? JSON.parse(raw) : {};
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          const err = new Error('Request body must be a JSON object');
          err.statusCode = 400;
          reject(err);
          return;
        }
        resolve(parsed);
      } catch {
        const err = new Error('Invalid JSON body');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

/**
 * Creates the HTTP server and SQLite database instance.
 */
function createAppServer(options = {}) {
  const rootDir = options.rootDir || __dirname;
  const dbPath = options.dbPath || path.join(rootDir, 'grocery.db');
  const uploadsDir = options.uploadsDir || path.join(rootDir, 'uploads');
  const htmlPath = options.htmlPath || path.join(rootDir, 'Grocery-Budget-Manager.html');

  const db = createDatabase(dbPath, uploadsDir);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = url.pathname;

      if (req.method === 'GET' && (pathname === '/' || pathname === '/Grocery-Budget-Manager.html')) {
        const html = fs.readFileSync(htmlPath, 'utf8');
        res.writeHead(200, { 'Content-Type': CONTENT_TYPES['.html'] });
        res.end(html);
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
        const filename = path.basename(pathname.slice('/uploads/'.length));
        const resolvedUploads = path.resolve(uploadsDir);
        const filePath = path.resolve(uploadsDir, filename);

        if (!filePath.startsWith(resolvedUploads + path.sep) || !fs.existsSync(filePath)) {
          sendJson(res, 404, { error: 'Receipt image not found' });
          return;
        }

        const ext = path.extname(filename).toLowerCase();
        res.writeHead(200, { 'Content-Type': CONTENT_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, { ok: true, db: path.basename(dbPath) });
        return;
      }

      if (req.method === 'GET' && pathname === '/api/state') {
        sendJson(res, 200, db.getState());
        return;
      }

      if (req.method === 'PUT' && pathname === '/api/state') {
        const body = await readJsonBody(req);
        const updated = db.saveState(body);
        sendJson(res, 200, { ok: true, state: updated });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/reset') {
        const reset = db.resetState();
        sendJson(res, 200, { ok: true, state: reset });
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      const status = err.statusCode || 500;
      sendJson(res, status, { error: err.message || 'Internal server error' });
    }
  });

  server.on('close', () => {
    db.close();
  });

  return { server, db };
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  const { server } = createAppServer();

  server.listen(port, host, () => {
    console.log(`Grocery Budget Manager running at http://${host}:${port}`);
    console.log(`Local SQLite database: ${path.join(__dirname, 'grocery.db')}`);
  });
}

module.exports = { createAppServer };
