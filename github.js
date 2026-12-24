// The studio when the site lives on GitHub Pages.
//
// On the artist's own computer server.js does the saving. GitHub Pages only
// hands files out, so here the studio writes to the repository itself through
// GitHub's API, and Pages rebuilds the site from it within a minute or so.
//
// Writing needs a key (a GitHub fine-grained token for this one repository).
// It is asked for the first time something is saved and is kept in that
// browser only. It must never be written into any file of the site.
(() => {
  'use strict';

  if (location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;

  const REPO = 'RailyRina/yaroslava-web';
  const BRANCH = 'main';
  const KEY = 'yaroslava.studio.key';
  const API = 'https://api.github.com/repos/' + REPO + '/contents/';
  const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
  const SOUNDS = ['brush', 'crumple', 'glossy', 'soft', 'swish', 'off'];

  let key = '';
  try { key = localStorage.getItem(KEY) || ''; } catch { /* asked for each time */ }

  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status });

  function forget() {
    key = '';
    try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }

  async function github(path, options = {}) {
    const headers = { Accept: 'application/vnd.github+json', ...options.headers };
    if (key) headers.Authorization = 'Bearer ' + key;
    const res = await fetch(API + path + (options.method ? '' : '?ref=' + BRANCH), { cache: 'no-store', ...options, headers });
    if (res.status === 401) { forget(); throw new Error('ключ не подошёл или истёк — нажмите ещё раз и введите новый'); }
    return res;
  }

  function askKey() {
    return new Promise((resolve, reject) => {
      const box = document.createElement('dialog');
      box.className = 'key-dialog';
      box.innerHTML = '<form method="dialog">'
        + '<p class="key-title">Ключ студии</p>'
        + '<p>Нужен, чтобы сохранять правки на сайт. Вводится один раз, запомнится только в этом браузере. '
        + 'Без ключа можно пробовать что угодно: правки увидите только вы.</p>'
        + '<input type="password" aria-label="Ключ студии" autocomplete="off" spellcheck="false" placeholder="github_pat_…" required>'
        + '<div><button type="button">Отмена</button><button type="submit">Сохранить</button></div></form>';
      const input = box.querySelector('input');
      box.querySelector('[type=button]').onclick = () => box.close();
      box.querySelector('form').onsubmit = () => {
        key = input.value.trim();
        try { localStorage.setItem(KEY, key); } catch { /* kept until the page closes */ }
      };
      box.addEventListener('close', () => {
        box.remove();
        if (key) resolve(); else reject(new Error('без ключа правки остаются только у вас'));
      });
      document.body.appendChild(box);
      box.showModal();
    });
  }

  function base64(text) {
    let out = '';
    new TextEncoder().encode(text).forEach(b => { out += String.fromCharCode(b); });
    return btoa(out);
  }

  async function write(path, content, message, replace) {
    let sha;
    if (replace) {
      const now = await github(path);
      if (now.ok) sha = (await now.json()).sha;
    }
    const res = await github(path, { method: 'PUT', body: JSON.stringify({ message, content, branch: BRANCH, sha }) });
    if (res.ok) return;
    if (res.status === 403 || res.status === 404) { forget(); throw new Error('у этого ключа нет права менять сайт'); }
    if (res.status === 409) throw new Error('кто-то сохраняет одновременно с вами — попробуйте ещё раз');
    throw new Error('GitHub ответил ошибкой ' + res.status);
  }

  // A photo straight from a camera would take visitors a minute to load.
  async function lighter(d) {
    const bytes = Uint8Array.from(atob(d.data), c => c.charCodeAt(0));
    if (bytes.length < 600000) return d;
    const img = await createImageBitmap(new Blob([bytes]));
    const k = Math.min(1, 2200 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const pen = c.getContext('2d');
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, c.width, c.height);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/jpeg', 0.84).split(',')[1];
    return data.length < d.data.length ? { name: d.name.replace(IMAGE, '.jpg'), data } : d;
  }

  async function freeName(name) {
    const ext = name.match(IMAGE)[0].toLowerCase();
    const stem = name.slice(0, -ext.length).replace(/[^\w.-]+/g, '-').replace(/^[.-]+/, '').slice(0, 60) || 'photo';
    const list = await github('images');
    if (!list.ok) throw new Error('GitHub ответил ошибкой ' + list.status);
    const taken = new Set((await list.json()).map(f => f.name.toLowerCase()));
    let i = 1, free = stem + ext;
    while (taken.has(free.toLowerCase())) free = stem + '-' + (++i) + ext;
    return free;
  }

  // the fields the site reads, in the order server.js writes them
  function clean(d) {
    return {
      grid: { cols: +d.grid.cols, gap: +d.grid.gap },
      works: d.works.map(w => {
        const out = { id: String(w.id), src: String(w.src) };
        ['alt', 'title', 'medium', 'text', 'price'].forEach(k => { out[k] = String(w[k] || ''); });
        out.sale = w.sale !== false;
        out.ratio = +(+w.ratio).toFixed(4);
        out.col = Math.round(+w.col);
        out.span = Math.round(+w.span);
        if (w.row != null) out.row = Math.round(+w.row);
        if (w.rows != null) out.rows = Math.round(+w.rows);
        return out;
      })
    };
  }

  function problem(d) {
    if (!d || !d.grid || !(+d.grid.cols >= 1) || !(+d.grid.gap >= 0)) return 'нет настроек сетки';
    if (!Array.isArray(d.works) || !d.works.length) return 'нет ни одной работы';
    const bad = d.works.find(w => !/^images\/[^/\\]+$/.test(w.src) || !IMAGE.test(w.src)
      || !(+w.ratio > 0) || !(+w.col >= 1) || !(+w.span >= 1) || +w.col + +w.span - 1 > +d.grid.cols);
    return bad ? 'что-то не так с работой «' + (bad.title || bad.id) + '»' : null;
  }

  const actions = {
    async 'api/layout'(d) {
      const wrong = problem(d);
      if (wrong) throw new Error(wrong);
      await write('gallery-layout.json', base64(JSON.stringify(clean(d), null, 2) + '\n'), 'Studio: gallery', true);
      return { ok: true };
    },
    async 'api/upload'(d) {
      if (!IMAGE.test(d.name)) throw new Error('можно загружать только jpg, png, webp или avif');
      d = await lighter(d);
      const name = await freeName(d.name);
      await write('images/' + name, d.data, 'Studio: photo ' + name);
      return { ok: true, src: 'images/' + name };
    },
    async 'api/sound'(d) {
      if (!SOUNDS.includes(d.sound)) throw new Error('неизвестный звук');
      await write('settings.js', base64('// Which page-turn sound the site uses. Set from sound.html.\n'
        + 'window.SITE_SOUND = "' + d.sound + '";\n'), 'Studio: sound ' + d.sound, true);
      return { ok: true };
    }
  };

  window.SITE_ON_GITHUB = true;

  // Same requests as to server.js, answered from the repository.
  window.siteFetch = async (path, options) => {
    path = path.replace(/^\//, '');
    if (path === 'api/ping') return reply({ studio: true });
    if (path === 'gallery-layout.json') {
      // Pages lags behind the repository; the studio must see the latest
      try {
        const res = await github(path, { headers: { Accept: 'application/vnd.github.raw+json' } });
        if (res.ok) return res;
      } catch { /* the copy on the site will do */ }
      return fetch(path, options);
    }
    try {
      if (!key) await askKey();
      return reply(await actions[path](JSON.parse(options.body)));
    } catch (err) {
      return reply({ error: err.message }, 400);
    }
  };
})();
