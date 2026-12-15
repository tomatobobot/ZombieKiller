import http from 'node:http';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectRepresentation } from './http-compression.js';

const args = process.argv.slice(2);
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback;
const root = await realpath(path.resolve(fileURLToPath(new URL('../', import.meta.url)), option('--dir', '.')));
const port = Number(option('--port', '8765'));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid --port');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.bin':'application/octet-stream' };
const inside = filename => filename === root || filename.startsWith(root + path.sep);
const hasReview=await stat(path.join(root,'tools/art-review.html')).then(info=>info.isFile(),()=>false);

const server = http.createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.split('/').some(segment => segment.startsWith('.'))) {
      response.writeHead(403).end();
      return;
    }
    let filename = path.resolve(root, '.' + pathname);
    if (!inside(filename)) { response.writeHead(403).end(); return; }
    let info = await stat(filename);
    if (info.isDirectory()) { filename = path.join(filename, 'index.html'); info = await stat(filename); }
    filename = await realpath(filename);
    if (!inside(filename)) { response.writeHead(403).end(); return; }
    if (!info.isFile()) { response.writeHead(404).end(); return; }
    const representation = await selectRepresentation(filename, request.headers['accept-encoding'], inside);
    response.writeHead(200, {
      'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
      'Content-Length': representation.size,
      ...(representation.encoding ? { 'Content-Encoding': representation.encoding } : {}),
      Vary: 'Accept-Encoding',
      'Cache-Control': /\/resource\.[a-f0-9]{12}\.bin$/.test(filename)
        ? 'public, max-age=31536000, immutable' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin'
    });
    if (request.method === 'HEAD') response.end();
    else createReadStream(representation.filename).on('error', () => response.destroy()).pipe(response);
  } catch (error) {
    response.writeHead(error instanceof URIError ? 400 : 404).end();
  }
});
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? `Port ${port} is in use. Choose another with --port 8766.` : error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Game: http://127.0.0.1:${port}/`);
  if(hasReview) console.log(`Art review: http://127.0.0.1:${port}/tools/art-review.html`);
});
