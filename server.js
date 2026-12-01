'use strict';
process.env.TZ = process.env.TZ || 'Europe/Madrid'; // the club's local time; must be set before any Date is used
// optional .env file (KEY=value per line) next to server.js; real environment variables win
try {
  require('fs').readFileSync(require('path').join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch (e) { /* no .env file */ }

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const { handleApi, ensureAdmin } = require('./api');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8123;

// Only these files/folders are public. Everything else in the project folder is never served.
const PUBLIC_FILES = new Set([
  'index.html', 'catalog.js', 'app.js', 'style.css', 'favicon.svg',
  'privacy.html', 'terms.html', 'cookies.html', 'legal.js', 'robots.txt'
]);
const PUBLIC_DIRS = ['assets'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8'
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "script-src-attr 'unsafe-inline'", // inline onclick handlers (to be replaced by listeners)
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: https://images.unsplash.com https://metaratings.ru https://pp.userapi.com https://encrypted-tbn0.gstatic.com https://caliclay.net",
  "frame-src https://www.google.com",
  "connect-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' mailto:"
].join('; ');

const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.svg', '.txt', '.json', '.xml']);
const compressed = new Map(); // file -> { etag, br, gzip } – compressed once per file version

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': CSP
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function resolvePublicPath(urlPath) {
  let decoded;
  try { decoded = decodeURIComponent(urlPath); } catch { return null; }
  if (decoded.includes('\0')) return null;
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const abs = path.resolve(ROOT, rel);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null; // path traversal guard
  const relPath = path.relative(ROOT, abs);
  const top = relPath.split(path.sep)[0];
  if (!PUBLIC_FILES.has(relPath) && !PUBLIC_DIRS.includes(top)) return null;
  return abs;
}

// HSTS only when the request really arrived over HTTPS (directly configured via PUBLIC_URL, or through a trusted proxy).
function isHttps(req) {
  return /^https:/i.test(process.env.PUBLIC_URL || '') || (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https');
}

const server = http.createServer((req, res) => {
  if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  const pathname = req.url.split('?')[0];
  if (pathname.startsWith('/api/')) {
    // API responses get the security headers too.
    Object.entries(SECURITY_HEADERS).forEach(([k, v]) => res.setHeader(k, v));
    return handleApi(req, res, pathname);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  }
  const file = resolvePublicPath(pathname);
  if (!file) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
    const ext = path.extname(file).toLowerCase();
    const etag = '"' + crypto.createHash('sha1').update(data).digest('base64url') + '"';
    const headers = {
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
      'ETag': etag,
      'Vary': 'Accept-Encoding'
    };
    if (req.headers['if-none-match'] === etag) return send(res, 304, undefined, headers);
    let body = data;
    if (COMPRESSIBLE.has(ext) && data.length > 1024) {
      const ae = String(req.headers['accept-encoding'] || '');
      const kind = /\bbr\b/.test(ae) ? 'br' : /\bgzip\b/.test(ae) ? 'gzip' : null;
      if (kind) {
        let hit = compressed.get(file);
        if (!hit || hit.etag !== etag) { hit = { etag }; compressed.set(file, hit); }
        if (!hit[kind]) {
          hit[kind] = kind === 'br'
            ? zlib.brotliCompressSync(data, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } })
            : zlib.gzipSync(data, { level: 9 });
        }
        body = hit[kind];
        headers['Content-Encoding'] = kind;
      }
    }
    headers['Content-Length'] = body.length;
    send(res, 200, req.method === 'HEAD' ? undefined : body, headers);
  });
});

// slow-request (slowloris) protection
server.headersTimeout = 15000;
server.requestTimeout = 30000;
server.keepAliveTimeout = 5000;
server.maxHeadersCount = 60;
server.on('clientError', (err, socket) => { if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n'); });
server.on('error', (e) => { console.error(e); process.exit(1); });
if (!process.env.PUBLIC_URL) console.warn('  NOTE: PUBLIC_URL is not set – links in e-mails use localhost. Set PUBLIC_URL=https://your-domain (and TRUST_PROXY=1 behind a reverse proxy) in production.');
ensureAdmin();
server.listen(PORT, () => console.log(`LA PISTA running on http://localhost:${PORT}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
