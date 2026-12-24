// Local studio server for the Yaroslava site.
//
// It serves the site itself *and* a tiny API that the studio page writes
// through, so pressing "Опубликовать" really rewrites gallery-layout.json
// and really copies new photos into images/ — the public pages then show
// the new layout on the next reload.
//
//   node server.js            → http://127.0.0.1:4173
//   node server.js --port 8080
//
// It listens on 127.0.0.1 only, so nothing outside this computer can reach
// the API. Moving the site to a real server means running this same file
// there and putting a password in front of /studio.html (see РЕДАКТОР-ГАЛЕРЕИ.md).

'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const ROOT = __dirname;
const IMAGES = path.join(ROOT, 'images');
const LAYOUT = path.join(ROOT, 'gallery-layout.json');
const BACKUPS = path.join(ROOT, '.backups');
const MAX_BODY = 48 * 1024 * 1024;            // a few full-size photos at once
const KEEP_BACKUPS = 30;

const argPort = process.argv.indexOf('--port');
const PORT = +process.env.PORT || (argPort > -1 ? +process.argv[argPort + 1] : 0) || 4173;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2'
};

const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif']);
const SRC_RE = /^images\/[^/\\]+\.(jpe?g|png|webp|avif)$/i;

// ----------------------------------------------------------------- helpers

function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({
    'Content-Type': type || 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body)
  }, extra));
  res.end(body);
}

const json = (res, code, obj) => send(res, code, JSON.stringify(obj), TYPES['.json'], { 'Cache-Control': 'no-store' });

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(new Error('слишком большой запрос')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

// Write through a temp file so a crash can never leave half a layout behind.
async function writeAtomic(file, data) {
  const tmp = file + '.tmp-' + process.pid;
  await fsp.writeFile(tmp, data);
  await fsp.rename(tmp, file);
}

async function backupLayout() {
  try {
    const current = await fsp.readFile(LAYOUT);
    await fsp.mkdir(BACKUPS, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    await fsp.writeFile(path.join(BACKUPS, `gallery-layout-${stamp}.json`), current);
    const old = (await fsp.readdir(BACKUPS)).filter(f => f.startsWith('gallery-layout-')).sort();
    for (const f of old.slice(0, Math.max(0, old.length - KEEP_BACKUPS))) {
      await fsp.unlink(path.join(BACKUPS, f)).catch(() => {});
    }
  } catch { /* no layout yet — nothing to back up */ }
}

// ------------------------------------------------------------- validation

const num = v => (typeof v === 'number' && Number.isFinite(v));

function layoutProblem(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return 'это не раскладка';
  if (!d.grid || !num(+d.grid.cols) || !num(+d.grid.gap)) return 'нет настроек сетки';
  const cols = +d.grid.cols, gap = +d.grid.gap;
  if (cols < 1 || cols > 48 || gap < 0 || gap > 400) return 'странные значения сетки';
  if (!Array.isArray(d.works) || !d.works.length) return 'нет ни одной работы';
  if (d.works.length > 500) return 'слишком много работ';
  const ids = new Set();
  for (const w of d.works) {
    if (!w || typeof w.id !== 'string' || !w.id || ids.has(w.id)) return 'работа без уникального id';
    ids.add(w.id);
    if (typeof w.src !== 'string' || !SRC_RE.test(w.src)) return `недопустимый путь к файлу: ${w && w.src}`;
    for (const k of ['alt', 'title', 'medium', 'text', 'price']) {
      if (w[k] != null && typeof w[k] !== 'string') return `${k} у ${w.id} должно быть текстом`;
      if (w[k] != null && w[k].length > 4000) return `слишком длинный текст у ${w.id}`;
    }
    if (w.sale != null && typeof w.sale !== 'boolean') return `непонятно, продаётся ли ${w.id}`;
    for (const k of ['ratio', 'col', 'span']) if (!num(+w[k])) return `у работы ${w.id} нет поля ${k}`;
    if (+w.ratio <= 0 || +w.ratio > 20) return `странные пропорции у ${w.id}`;
    if (+w.col < 1 || +w.span < 1 || +w.col + +w.span - 1 > cols) return `работа ${w.id} не помещается в сетку`;
    if (w.rows != null && (!num(+w.rows) || +w.rows < 1 || +w.rows > 200)) return `странная высота у ${w.id}`;
    if (w.row != null && (!num(+w.row) || +w.row < 1 || +w.row > 2000)) return `странный ряд у ${w.id}`;
  }
  return null;
}

// Keep only the fields the site reads, in a stable order.
function cleanLayout(d) {
  return {
    grid: { cols: +d.grid.cols, gap: +d.grid.gap },
    works: d.works.map(w => {
      const out = {
        id: String(w.id),
        src: String(w.src),
        alt: String(w.alt || ''),
        title: String(w.title || ''),
        medium: String(w.medium || ''),
        text: String(w.text || ''),
        price: String(w.price || ''),
        sale: w.sale !== false,
        ratio: +(+w.ratio).toFixed(4),
        col: Math.round(+w.col),
        span: Math.round(+w.span)
      };
      if (w.row != null) out.row = Math.round(+w.row);      // which row line it sits on
      if (w.rows != null) out.rows = Math.round(+w.rows);   // extra empty rows below
      return out;
    })
  };
}

function safeName(name) {
  const base = path.basename(String(name || '')).replace(/[^\w.\- ]+/g, '-').replace(/^[.\-]+/, '');
  const ext = path.extname(base).toLowerCase();
  if (!IMAGE_EXT.has(ext)) return null;
  const stem = base.slice(0, -ext.length).slice(0, 60) || 'photo';
  return stem + ext;
}

async function freeName(name) {
  const ext = path.extname(name);
  const stem = name.slice(0, -ext.length);
  for (let i = 0; i < 500; i++) {
    const candidate = i ? `${stem}-${i + 1}${ext}` : name;
    try {
      await fsp.access(path.join(IMAGES, candidate));
    } catch {
      return candidate;                       // does not exist yet — take it
    }
  }
  return `${stem}-${Date.now().toString(36)}${ext}`;
}

// ------------------------------------------------------------------- API

async function handleApi(req, res, pathname) {
  if (pathname === '/api/ping') {
    return json(res, 200, { studio: true, root: path.basename(ROOT) });
  }

  if (req.method !== 'POST') return json(res, 405, { error: 'нужен POST' });

  let body;
  try {
    body = await readBody(req);
  } catch (e) {
    return json(res, 413, { error: e.message });
  }

  let data;
  try {
    data = JSON.parse(body.toString('utf8'));
  } catch {
    return json(res, 400, { error: 'не удалось разобрать JSON' });
  }

  // which page-turn sound the site uses — written as a one-line script so
  // every page can read it without a request of its own
  if (pathname === '/api/sound') {
    const SOUNDS = ['brush', 'crumple', 'glossy', 'soft', 'swish', 'off'];
    const pick = data && data.sound;
    if (!SOUNDS.includes(pick)) return json(res, 400, { error: 'неизвестный звук' });
    await writeAtomic(path.join(ROOT, 'settings.js'),
      '// Which page-turn sound the site uses. Set from sound.html.\n'
      + 'window.SITE_SOUND = "' + pick + '";\n');
    console.log('  звук → ' + pick);
    return json(res, 200, { ok: true, sound: pick });
  }

  if (pathname === '/api/layout') {
    const problem = layoutProblem(data);
    if (problem) return json(res, 400, { error: problem });
    const clean = cleanLayout(data);
    // every src must really exist, or the site would show broken images
    for (const w of clean.works) {
      try {
        await fsp.access(path.join(ROOT, w.src));
      } catch {
        return json(res, 400, { error: `файла нет на сайте: ${w.src}` });
      }
    }
    await backupLayout();
    await writeAtomic(LAYOUT, JSON.stringify(clean, null, 2) + '\n');
    return json(res, 200, { ok: true, works: clean.works.length, saved: new Date().toISOString() });
  }

  if (pathname === '/api/upload') {
    const name = safeName(data.name);
    if (!name) return json(res, 400, { error: 'можно загружать только jpg, png, webp или avif' });
    const base64 = String(data.data || '').replace(/^data:[^,]*,/, '');
    const buf = Buffer.from(base64, 'base64');
    if (!buf.length) return json(res, 400, { error: 'пустой файл' });
    if (buf.length > MAX_BODY) return json(res, 413, { error: 'файл слишком большой' });
    await fsp.mkdir(IMAGES, { recursive: true });
    const final = await freeName(name);
    await writeAtomic(path.join(IMAGES, final), buf);
    return json(res, 200, { ok: true, name: final, src: 'images/' + final, bytes: buf.length });
  }

  return json(res, 404, { error: 'нет такого метода' });
}

// ---------------------------------------------------------------- static

async function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';

  const file = path.join(ROOT, rel);
  const inside = path.relative(ROOT, file);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return send(res, 403, 'Forbidden');
  if (inside.split(/[\\/]/).some(p => p.startsWith('.'))) return send(res, 404, 'Not found');

  let target = file;
  try {
    const stat = await fsp.stat(target);
    if (stat.isDirectory()) target = path.join(target, 'index.html');
  } catch {
    if (!path.extname(target)) target += '.html';   // /gallery → gallery.html
  }

  let data;
  try {
    data = await fsp.readFile(target);
  } catch {
    return send(res, 404, 'Not found');
  }

  const ext = path.extname(target).toLowerCase();
  const fresh = ext === '.json' || ext === '.html' || ext === '.js' || ext === '.css';
  send(res, 200, data, TYPES[ext] || 'application/octet-stream',
    { 'Cache-Control': fresh ? 'no-store' : 'public, max-age=300' });
}

// ------------------------------------------------------------------ boot

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  try {
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname);
    else if (req.method !== 'GET' && req.method !== 'HEAD') send(res, 405, 'Method not allowed');
    else await serveStatic(res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'ошибка на сервере' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  Сайт    →  http://127.0.0.1:' + PORT + '/');
  console.log('  Студия  →  http://127.0.0.1:' + PORT + '/studio.html');
  console.log('');
  console.log('  Правки из студии сразу попадают в gallery-layout.json и images/.');
  console.log('  Чтобы остановить — закройте это окно или нажмите Ctrl+C.');
  console.log('');
  if (process.argv.includes('--open')) {
    const target = `http://127.0.0.1:${PORT}/studio.html`;
    const cmd = process.platform === 'win32' ? `start "" "${target}"`
      : process.platform === 'darwin' ? `open "${target}"` : `xdg-open "${target}"`;
    require('child_process').exec(cmd, () => {});
  }
});

server.on('error', err => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n  Порт ${PORT} уже занят. Запустите: node server.js --port ${PORT + 1}\n`);
    process.exit(1);
  }
  throw err;
});
