import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME_DIR = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function parsePort(argv: string[]): number {
  const idx = argv.indexOf('--port');
  const val = idx >= 0 ? Number(argv[idx + 1]) : 8080;
  return Number.isInteger(val) && val > 0 && val < 65536 ? val : 8080;
}

const port = parsePort(process.argv.slice(2));

createServer((req, res) => {
  const parsed = new URL(req.url ?? '/', 'http://127.0.0.1');
  let rel = decodeURIComponent(parsed.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const target = resolve(join(GAME_DIR, normalize(rel)));
  if (target !== GAME_DIR && !target.startsWith(GAME_DIR + sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const info = statSync(target);
    if (!info.isFile()) throw new Error('Not a file');
    const mime = CONTENT_TYPES[extname(target).toLowerCase()] ?? 'application/octet-stream';
    res.writeHead(200, { 'content-type': mime, 'content-length': info.size, 'cache-control': 'no-store' });
    createReadStream(target).pipe(res);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`Astraea Drift serving at http://127.0.0.1:${port}`);
});
