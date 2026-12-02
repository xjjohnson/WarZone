// Plain static server for apps/web/dist: unlike `vite preview` it does not add Content-Encoding to .gz files (GitHub Pages does not either),
// which the pack loader needs. Usage: node tools/playtest/serve.mjs [port]
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
const root = new URL('../../apps/web/dist/', import.meta.url).pathname, port = Number(process.argv[2] ?? 4173);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.gz': 'application/gzip', '.bin': 'application/octet-stream' };
http.createServer(async (req, res) => {
  let p = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  try { const f = join(root, p); if (!(await stat(f)).isFile()) throw new Error('x'); res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }); res.end(await readFile(f)); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(port, '127.0.0.1', () => console.log('serving', root, 'on', port));
