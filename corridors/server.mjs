// Local helper for the Corridors page: serves index.html, proxies Textile's RFQ API (avoids browser CORS),
// and saves the evidence JSON the page produces. Run: node corridors/server.mjs  then open http://localhost:8787
import http from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8787);
const TEXTILE = 'https://api.textilecredit.com';

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://localhost:${PORT}`);
      if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(await readFile(path.join(dir, 'index.html')));
      }
      if (url.pathname.startsWith('/api/textile/v2/rfq/')) {
        const target = TEXTILE + url.pathname.replace('/api/textile', '') + url.search;
        const headers = { 'content-type': 'application/json' };
        if (req.headers['x-rfq-claim']) headers['x-rfq-claim'] = String(req.headers['x-rfq-claim']);
        const r = await fetch(target, {
          method: req.method,
          headers,
          body: req.method === 'GET' || req.method === 'HEAD' ? undefined : await body(req),
        });
        res.writeHead(r.status, { 'content-type': 'application/json' });
        return res.end(await r.text());
      }
      if (req.method === 'POST' && url.pathname === '/api/evidence') {
        const text = (await body(req)).toString('utf8');
        JSON.parse(text);
        await writeFile(path.join(dir, 'evidence.json'), text);
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end('{"ok":true}');
      }
      res.writeHead(404);
      res.end('not found');
    } catch (e) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: String(e.message || e) }));
    }
  })
  .listen(PORT, '127.0.0.1', () => console.log(`Corridors page: http://localhost:${PORT}`));
