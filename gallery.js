// Gallery grid + on-page layout editor.
//
// The grid is a 12-column masonry: every work keeps its own aspect ratio,
// so changing a work's width always scales it proportionally (as if Shift
// were held), and the neighbouring works reflow into the free cells —
// the behaviour of a Figma auto-layout you can nudge in the browser.
//
// The same file drives two pages:
//   gallery.html — the public page, read-only
//   studio.html  — the editor (<body data-studio="1">), which is not linked
//                  from the site. When it is served by server.js it saves
//                  straight into gallery-layout.json and images/.
(() => {
  'use strict';

  const DRAFT_KEY = 'yaroslava.gallery.draft';
  const PREVIEW_KEY = 'yaroslava.gallery.previews';
  const MIN_SPAN = 2;
  const EDIT = document.body.dataset.studio === '1';
  let api = false;              // true when there is somewhere to save to
  // github.js answers in place of server.js when the site is on GitHub Pages
  const request = window.siteFetch || ((url, options) => fetch(url, options));
  const remote = !!window.SITE_ON_GITHUB;

  const grid = document.getElementById('gallery');
  if (!grid) return;

  // The caption under a picture is part of the work: the grid has to leave
  // room for it, or the next row would stand on top of the price.
  const capHeight = () => parseFloat(getComputedStyle(grid).getPropertyValue('--cap')) || 0;

  // What the second line under a picture says.
  function priceLine(work) {
    if (work.sale === false) return 'Sold';
    return (work.price || '').trim() || 'Price on request';
  }

  // Fallback used when the JSON cannot be fetched (e.g. opened via file://)
  const FALLBACK = {
    grid: { cols: 12, gap: 40 },
    works: [
      { id: 'g1', src: 'images/g1.jpg', alt: '', ratio: 0.7348, col: 1, span: 4 },
      { id: 'g2', src: 'images/g2.jpg', alt: '', ratio: 0.6623, col: 5, span: 3 },
      { id: 'g3', src: 'images/g3.jpg', alt: '', ratio: 0.6494, col: 9, span: 4 },
      { id: 'g4', src: 'images/g4.jpg', alt: '', ratio: 0.8516, col: 1, span: 6 },
      { id: 'g5', src: 'images/g5.jpg', alt: '', ratio: 0.9649, col: 9, span: 4 },
      { id: 'g6', src: 'images/g6.jpg', alt: '', ratio: 0.7383, col: 1, span: 3 },
      { id: 'g7', src: 'images/g7.jpg', alt: '', ratio: 0.707, col: 4, span: 3 },
      { id: 'g8', src: 'images/g8.jpg', alt: '', ratio: 0.6554, col: 8, span: 5 },
      { id: 'g9', src: 'images/g9.jpg', alt: '', ratio: 1.9608, col: 1, span: 12 }
    ]
  };

  let layout = null;      // { grid: {cols, gap}, works: [...] }
  let published = null;   // the layout as published in gallery-layout.json
  let previews = {};      // id -> data URL, for images added but not yet copied to images/
  let tiles = new Map();  // id -> element
  let selected = null;
  const history = [];
  let historyAt = -1;

  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- data

  async function load() {
    try {
      const res = await request('gallery-layout.json', { cache: 'no-store' });
      published = await res.json();
    } catch {
      published = clone(FALLBACK);
    }
    // Drafts and unsent photos belong to the studio. The site itself always
    // shows what has been published, in the artist's own browser too.
    if (!EDIT) { layout = clone(published); return; }
    try {
      previews = JSON.parse(localStorage.getItem(PREVIEW_KEY) || '{}');
    } catch {
      previews = {};
    }
    if (remote) await dropPreviews();
    let draft = null;
    try {
      draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
    } catch { /* ignore a corrupted draft */ }
    layout = draft && draft.works ? completed(draft) : clone(published);
    pushHistory();
  }

  // On GitHub a new photo reaches the site a minute after it is sent; until
  // then the studio shows its own small copy.
  async function dropPreviews() {
    const all = published.works.slice();
    try { all.push(...JSON.parse(localStorage.getItem(DRAFT_KEY)).works); } catch { /* no draft */ }
    await Promise.all(Object.keys(previews).map(async id => {
      const work = all.filter(w => w.id === id).pop();
      const there = work && await fetch(work.src, { method: 'HEAD' }).then(r => r.ok, () => false);
      if (there || !work) delete previews[id];
    }));
    try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(previews)); } catch { /* full */ }
  }

  // A draft begun before works had titles and descriptions knows nothing of
  // them, and publishing it would wipe them off the site. Its gaps are filled
  // from the published layout, once; a draft saved since is taken at its word.
  function completed(draft) {
    try { if (localStorage.getItem(DRAFT_KEY + '.full')) return draft; } catch { /* ignore */ }
    draft.works.forEach(work => {
      const known = published.works.find(w => w.id === work.id);
      if (!known) return;
      ['title', 'medium', 'text', 'price', 'alt', 'sale'].forEach(k => {
        if (work[k] === undefined || work[k] === '') work[k] = known[k];
      });
    });
    return draft;
  }

  // Is the studio server behind this page, or is it just static files?
  async function detectApi() {
    try {
      const res = await request('api/ping', { cache: 'no-store' });
      api = res.ok && (await res.json()).studio === true;
    } catch {
      api = false;
    }
  }

  function saveDraft() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(layout));
      localStorage.setItem(DRAFT_KEY + '.full', '1');
    } catch {
      toast('Не хватает места в браузере — скачайте JSON, чтобы не потерять правки');
    }
    updateStatus();
  }

  function pushHistory() {
    history.splice(historyAt + 1);
    history.push(clone(layout));
    if (history.length > 60) history.shift();
    historyAt = history.length - 1;
  }

  function undo() { if (historyAt > 0) { historyAt--; layout = clone(history[historyAt]); afterChange(false); } }
  function redo() { if (historyAt < history.length - 1) { historyAt++; layout = clone(history[historyAt]); afterChange(false); } }

  function afterChange(record = true) {
    if (record) pushHistory();
    saveDraft();
    render();
  }

  // ------------------------------------------------------------- render

  function srcFor(work) {
    return previews[work.id] || work.src;
  }

  // How many columns the grid actually shows at this width.
  function activeCols() {
    const base = layout.grid.cols;
    const w = window.innerWidth;
    if (w <= 600) return Math.min(base, 2);
    if (w <= 900) return Math.min(base, 4);
    if (w <= 1280) return Math.min(base, 8);
    return base;
  }

  // A 40px gap is too much once the screen is narrow; CSS must not override
  // it on its own, or the row tracks here and the columns there drift apart.
  function activeGap() {
    const base = layout.grid.gap;
    return window.innerWidth <= 900 ? Math.min(base, 16) : base;
  }

  function render() {
    const cols = activeCols();
    const gap = activeGap();
    grid.style.setProperty('--cols', cols);
    grid.style.setProperty('--gap', gap + 'px');

    const before = measure();

    // Reuse existing tiles so images never re-download while editing
    const seen = new Set();
    layout.works.forEach((work, i) => {
      let tile = tiles.get(work.id);
      if (!tile) {
        tile = document.createElement(EDIT ? 'figure' : 'a');
        tile.className = 'tile';
        tile.dataset.id = work.id;
        tile.innerHTML = '<span class="tile-frame"><img alt=""></span>'
          + '<span class="tile-caption"><span class="tile-name"></span>'
          + '<span class="tile-price"></span></span>';
        if (EDIT) tile.querySelector('.tile-frame').insertAdjacentHTML('beforeend',
          ['nw', 'ne', 'sw', 'se'].map(d => `<span class="tile-handle" data-dir="${d}"></span>`).join('')
          + '<span class="tile-badge"></span>');
        tiles.set(work.id, tile);
      }
      const img = tile.querySelector('img');
      const src = srcFor(work);
      if (img.getAttribute('src') !== src) img.src = src;
      img.alt = work.alt || '';
      tile.querySelector('.tile-name').textContent = work.title || '';
      tile.querySelector('.tile-price').textContent = priceLine(work);
      tile.classList.toggle('is-sold', work.sale === false);
      // the picture opens the work on the Portrait page — never the file itself
      if (!EDIT) tile.href = 'portrait.html#work-' + encodeURIComponent(work.id);
      tile.style.order = i;
      seen.add(work.id);
      if (tile.parentNode !== grid) grid.appendChild(tile);
    });
    tiles.forEach((tile, id) => {
      if (!seen.has(id)) { tile.remove(); tiles.delete(id); }
    });

    place(cols, gap);
    flip(before);
    updateInspector();
  }

  // How many whole rows a work needs, so its bottom lands on a row line
  // and whatever comes next starts on one.
  function rowsFor(height, cell, gap) {
    return Math.max(1, Math.ceil((height + gap) / (cell + gap)));
  }

  const cellSize = (cols, gap) => (grid.clientWidth - gap * (cols - 1)) / cols;

  // Where every work actually sits. Each one keeps the intersection it was
  // dropped on; if that square is taken, it slides down to the first free
  // one — the topmost position is always the preferred one.
  function solve(cols, gap, cell, override) {
    const taken = [];
    const out = new Map();
    // highest first — the upper intersection always gets to claim its square
    const pinned = w => (override && override.id === w.id ? override : w);
    const order = layout.works
      .map((w, i) => ({ w, i }))
      .sort((a, b) => (rowOf(pinned(a.w)) - rowOf(pinned(b.w)))
        || ((pinned(a.w).col || 1) - (pinned(b.w).col || 1))
        || (a.i - b.i));

    order.forEach(({ w }) => {
      const pin = override && override.id === w.id ? override : null;
      const span = clamp(pin ? pin.span : w.span, 1, cols);
      const col = clamp((pin ? pin.col : w.col) || 1, 1, cols - span + 1);
      const width = span * cell + (span - 1) * gap;
      const height = width / (w.ratio || 1);
      const rows = Math.max(rowsFor(height + capHeight(), cell, gap), w.rows || 0);
      let row = Math.max(1, Math.round((pin ? pin.row : rowOf(w))));

      for (let guard = 0; guard < 400; guard++) {
        const hit = taken.find(p => col < p.col + p.span && p.col < col + span
          && row < p.row + p.rows && p.row < row + rows);
        if (!hit) break;
        row = hit.row + hit.rows;
      }
      const box = { id: w.id, col, row, span, rows, width, height };
      taken.push(box);
      out.set(w.id, box);
    });
    return out;
  }

  const rowOf = w => Math.max(1, Math.round(w.row || 1));

  // Column/row placement. The row track equals the column width, so the
  // guides are a square module and works line up horizontally as well.
  function place(cols, gap) {
    const cell = cellSize(cols, gap);
    grid.style.setProperty('--cell', cell.toFixed(3) + 'px');
    const free = cols !== layout.grid.cols;      // narrow screens just flow
    if (!free) packMissingRows(cols, gap, cell);
    const boxes = free ? null : solve(cols, gap, cell);

    layout.works.forEach(work => {
      const tile = tiles.get(work.id);
      tile.style.setProperty('--ratio', work.ratio || 1);
      let span, rows, width, height;
      if (boxes) {
        const b = boxes.get(work.id);
        ({ span, rows, width, height } = b);
        tile.style.gridColumn = `${b.col} / span ${b.span}`;
        tile.style.gridRow = `${b.row} / span ${b.rows}`;
      } else {
        span = clamp(scaleSpan(work.span, cols), 1, cols);
        width = span * cell + (span - 1) * gap;
        height = width / (work.ratio || 1);
        rows = rowsFor(height + capHeight(), cell, gap);
        tile.style.gridColumn = `span ${span}`;
        tile.style.gridRow = `span ${rows}`;
      }
      const badge = tile.querySelector('.tile-badge');
      if (badge) {
        badge.textContent = `${Math.round(width)} × ${Math.round(height)}   ${span} × ${rows}`;
      }
    });
    balanceBottom();
  }

  // Layouts written before free placement have no row; stack them the way
  // the old masonry did, so nothing jumps the first time they are opened.
  function packMissingRows(cols, gap, cell) {
    [layout, published].forEach(data => {
      if (!data || !data.works.some(w => w.row == null)) return;
      const next = new Array(cols + 2).fill(1);
      data.works.forEach(w => {
        const span = clamp(w.span, 1, cols);
        const col = clamp(w.col || 1, 1, cols - span + 1);
        const width = span * cell + (span - 1) * gap;
        const rows = Math.max(rowsFor(width / (w.ratio || 1) + capHeight(), cell, gap), w.rows || 0);
        let row = 1;
        for (let c = col; c < col + span; c++) row = Math.max(row, next[c]);
        w.col = col;
        w.row = row;
        for (let c = col; c < col + span; c++) next[c] = row + rows;
      });
    });
  }

  // The last row track is usually taller than the picture standing in it.
  // Trim the padding by that slack so the air below the grid stays equal
  // to the air above it.
  function balanceBottom() {
    if (!tiles.size) return;
    const edge = parseFloat(getComputedStyle(grid).getPropertyValue('--edge')) || 0;
    grid.style.paddingBottom = '0px';
    const gridBottom = grid.getBoundingClientRect().bottom;
    let lastBottom = -Infinity;
    tiles.forEach(tile => { lastBottom = Math.max(lastBottom, tile.getBoundingClientRect().bottom); });
    const slack = Math.max(0, gridBottom - lastBottom);
    const extra = edge - slack;
    // when the empty tail of the last row is already taller than the edge,
    // pull the rest of the page up over it
    grid.style.paddingBottom = Math.max(0, extra).toFixed(2) + 'px';
    grid.style.marginBottom = Math.min(0, extra).toFixed(2) + 'px';
  }

  // Extra empty rows under a work; at the minimum the field disappears.
  function setRows(work, n) {
    const low = minRows(work);
    if (!Number.isFinite(n) || n <= low) delete work.rows;
    else work.rows = Math.min(Math.round(n), 200);
  }

  // The row count a work cannot go below at the current grid size.
  function minRows(work) {
    const cols = layout.grid.cols;
    const gap = activeGap();
    const cell = (grid.clientWidth - gap * (cols - 1)) / cols;
    const width = work.span * cell + (work.span - 1) * gap;
    return rowsFor(width / (work.ratio || 1) + capHeight(), cell, gap);
  }

  function scaleSpan(span, cols) {
    if (cols === layout.grid.cols) return span;
    return Math.max(1, Math.round(span * cols / layout.grid.cols));
  }

  // --- FLIP: animate tiles from their previous boxes to the new ones ----
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const running = new Map();   // id -> the FLIP animation still playing
  let releasedFrom = null;     // {id, rect} — where a dropped work was let go

  // Rects here include any transform still running, so a work that is
  // mid-flight simply carries on from where it is instead of restarting.
  function measure() {
    const map = new Map();
    tiles.forEach((tile, id) => map.set(id, tile.getBoundingClientRect()));
    // a dropped work must fly on from the cursor, not from its old slot
    if (releasedFrom && map.has(releasedFrom.id)) map.set(releasedFrom.id, releasedFrom.rect);
    return map;
  }

  function flip(before) {
    releasedFrom = null;
    if (!before.size || reduceMotion.matches) return;
    // While a corner is being pulled everything must keep up with the hand,
    // so the whole grid moves on a short leash instead of a long glide.
    const live = !!grid.querySelector('.tile.is-resizing');
    tiles.forEach((tile, id) => {
      const a = before.get(id);
      if (!a) return;
      // the work carried by the cursor tracks it exactly, never animates
      if (tile.classList.contains('is-dragging')) {
        const stale = running.get(id);
        if (stale) { stale.cancel(); running.delete(id); }
        return;
      }
      // drop the old animation first, so the new box is measured clean —
      // stacked animations are what made the moves look rough
      const prev = running.get(id);
      if (prev) { prev.cancel(); running.delete(id); }

      const b = tile.getBoundingClientRect();
      const dx = a.left - b.left, dy = a.top - b.top;
      const sx = b.width ? a.width / b.width : 1;
      const sy = b.height ? a.height / b.height : 1;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;

      // the aspect ratio never changes, so sx and sy are equal — the work
      // zooms evenly rather than squashing
      const travel = Math.hypot(dx, dy);
      const ms = live ? 150 : clamp(240 + travel * 0.18, 240, 560);
      const anim = tile.animate(
        [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: 'none' }],
        { duration: ms, easing: live ? 'cubic-bezier(.3, .9, .4, 1)' : 'cubic-bezier(.22, 1, .36, 1)' }
      );
      running.set(id, anim);
      anim.finished.then(
        () => { if (running.get(id) === anim) running.delete(id); },
        () => { /* cancelled by the next move */ }
      );
    });
  }

  // ------------------------------------------------------------- editor

  function initEditor() {
    document.body.classList.add('is-editing');
    grid.classList.add('gallery-edit');
    buildToolbar();

    grid.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('beforeunload', e => {
      if (isDirty()) { e.preventDefault(); e.returnValue = ''; }
    });
  }

  const workById = id => layout.works.find(w => w.id === id);
  const indexOf = id => layout.works.findIndex(w => w.id === id);

  function select(id) {
    selected = id;
    tiles.forEach((tile, tid) => tile.classList.toggle('is-selected', tid === id));
    updateInspector();
  }

  function onPointerDown(e) {
    const tile = e.target.closest('.tile');
    if (!tile || e.button !== 0) return;
    // Narrow screens show fewer columns, so the snapping maths would not match
    if (activeCols() !== layout.grid.cols) { toast('Двигать картинки можно на широком экране'); return; }
    const work = workById(tile.dataset.id);
    if (!work) return;
    select(work.id);
    e.preventDefault();
    const handle = e.target.closest('.tile-handle');
    if (handle) startResize(e, work, tile, handle.dataset.dir || 'se');
    else startDrag(e, work, tile);
  }

  function gridMetrics() {
    const cols = layout.grid.cols;
    const gap = activeGap();
    const rect = grid.getBoundingClientRect();
    return { cols, gap, rect, colW: (rect.width - gap * (cols - 1)) / cols };
  }

  // --- resize: width in columns, height always follows the ratio --------
  // Any of the four corner handles works; the opposite edge stays put, so
  // dragging is proportional by construction (as if Shift were held).
  function startResize(e, work, tile, dir) {
    const { cols, gap, rect, colW } = gridMetrics();
    const east = dir === 'ne' || dir === 'se';
    const startState = { col: work.col, span: work.span };
    const fixedRight = work.col + work.span - 1;
    try { tile.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    tile.classList.add('is-resizing');

    const move = ev => {
      const x = ev.clientX - rect.left;
      if (east) {
        const right = clamp(Math.round((x + gap) / (colW + gap)), work.col + MIN_SPAN - 1, cols);
        const span = right - work.col + 1;
        if (span !== work.span) { work.span = span; render(); }
      } else {
        const col = clamp(Math.round(x / (colW + gap)) + 1, 1, fixedRight - MIN_SPAN + 1);
        const span = fixedRight - col + 1;
        if (col !== work.col || span !== work.span) { work.col = col; work.span = span; render(); }
      }
    };
    const up = () => {
      tile.classList.remove('is-resizing');
      tile.removeEventListener('pointermove', move);
      tile.removeEventListener('pointerup', up);
      if (work.span !== startState.span || work.col !== startState.col) afterChange();
    };
    tile.addEventListener('pointermove', move);
    tile.addEventListener('pointerup', up);
  }

  // --- drag: free placement, snapped to the intersection above-left ------
  // The corner the work is carried by lands on the crossing of the grid at
  // or above its new position, so the upper line always wins.
  function startDrag(e, work, tile) {
    const { cols, gap, rect, colW: cell } = gridMetrics();
    const step = cell + gap;
    const box = tile.getBoundingClientRect();
    const grabX = e.clientX - box.left;
    const grabY = e.clientY - box.top;
    const start = { col: work.col, row: rowOf(work) };
    let target = { col: start.col, row: start.row };
    let moved = false;
    const ghost = document.createElement('div');
    ghost.className = 'drop-ghost';
    try { tile.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }

    const move = ev => {
      const dx = ev.clientX - e.clientX, dy = ev.clientY - e.clientY;
      if (!moved && Math.hypot(dx, dy) < 5) return;
      if (!moved) {
        moved = true;
        tile.classList.add('is-dragging');
        document.body.classList.add('is-dragging-tile');
        grid.appendChild(ghost);
      }
      tile.style.transform = `translate(${dx}px, ${dy}px)`;

      const left = ev.clientX - grabX - rect.left;
      const top = ev.clientY - grabY - rect.top;
      const col = clamp(Math.floor(left / step + 0.02) + 1, 1, cols - work.span + 1);
      const row = Math.max(1, Math.floor(top / step + 0.02) + 1);
      if (col === target.col && row === target.row) return;
      target = { col, row };

      // show where it will really land once the others are taken into account
      const resolved = solve(cols, gap, cell, { id: work.id, col, row, span: work.span })
        .get(work.id);
      ghost.style.gridColumn = `${resolved.col} / span ${resolved.span}`;
      ghost.style.gridRow = `${resolved.row} / span ${resolved.rows}`;
      ghost.style.setProperty('--ratio', work.ratio || 1);
      hint(`колонка ${resolved.col}, ряд ${resolved.row}`);
    };
    const up = () => {
      tile.removeEventListener('pointermove', move);
      tile.removeEventListener('pointerup', up);
      // where the work actually is on screen right now, before it snaps back
      const released = moved ? tile.getBoundingClientRect() : null;
      tile.classList.remove('is-dragging');
      document.body.classList.remove('is-dragging-tile');
      tile.style.transform = '';
      ghost.remove();
      hint(null);
      if (moved && (target.col !== start.col || target.row !== start.row)) {
        releasedFrom = { id: work.id, rect: released };
        // store the square it actually landed on, not the one asked for
        const final = solve(cols, gap, cell,
          { id: work.id, col: target.col, row: target.row, span: work.span }).get(work.id);
        work.col = final.col;
        work.row = final.row;
        afterChange();
      } else {
        render();
      }
    };
    tile.addEventListener('pointermove', move);
    tile.addEventListener('pointerup', up);
  }

  function onKeyDown(e) {
    const t = e.target;
    if (t && t.matches && t.matches('input, textarea')) return;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); publish(); return; }
    if (!selected) return;
    const work = workById(selected);
    const cols = layout.grid.cols;
    const at = indexOf(selected);
    let handled = true;
    switch (e.key) {
      case 'ArrowLeft':  work.col = clamp(work.col - 1, 1, cols - work.span + 1); break;
      case 'ArrowRight': work.col = clamp(work.col + 1, 1, cols - work.span + 1); break;
      case 'ArrowUp':
        if (e.shiftKey) setRows(work, (work.rows || minRows(work)) - 1);
        else work.row = Math.max(1, rowOf(work) - 1);
        break;
      case 'ArrowDown':
        if (e.shiftKey) setRows(work, (work.rows || minRows(work)) + 1);
        else work.row = rowOf(work) + 1;
        break;
      case '+': case '=': work.span = clamp(work.span + 1, MIN_SPAN, cols - work.col + 1); break;
      case '-': case '_': work.span = clamp(work.span - 1, MIN_SPAN, cols); break;
      case 'Delete': case 'Backspace': removeWork(selected); return;
      case 'Escape': select(null); return;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); afterChange(); }
  }

  function removeWork(id) {
    if (!confirm('Убрать эту работу из галереи?')) return;
    layout.works = layout.works.filter(w => w.id !== id);
    delete previews[id];
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(previews));
    select(null);
    afterChange();
  }

  // --- adding images ----------------------------------------------------

  const idFrom = name => name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase()
    + '-' + Date.now().toString(36).slice(-4);

  // Send the real file to the server, which writes it into images/.
  function upload(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('не удалось прочитать файл'));
      reader.onload = async () => {
        try {
          const res = await request('api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: file.name, data: String(reader.result).split(',')[1] })
          });
          const out = await res.json();
          if (!res.ok) throw new Error(out.error || res.status);
          resolve(out.src);
        } catch (err) { reject(err); }
      };
      reader.readAsDataURL(file);
    });
  }

  async function addFiles(files) {
    const cols = layout.grid.cols;
    let added = 0;
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const { dataUrl, ratio } = await downscale(file);
      const id = idFrom(file.name);
      let src = 'images/' + file.name;
      if (api) {
        try {
          hint('Загружаю ' + file.name + '…');
          src = await upload(file);             // real file now lives on the site
          if (remote) previews[id] = dataUrl;
        } catch (err) {
          toast('Не удалось загрузить ' + file.name + ': ' + err.message);
          continue;
        }
      } else {
        previews[id] = dataUrl;                 // static mode: local preview only
      }
      layout.works.push({ id, src, alt: '', ratio: +ratio.toFixed(4), col: 1, span: Math.min(4, cols) });
      added++;
    }
    if (!api || remote) {
      try {
        localStorage.setItem(PREVIEW_KEY, JSON.stringify(previews));
      } catch {
        toast('Браузер не смог сохранить превью — файлы всё равно попадут в JSON');
      }
    }
    if (!added) { hint(null); return; }
    afterChange();
    toast(api
      ? `Добавлено: ${added}. Нажмите «Опубликовать», чтобы показать на сайте.`
      : `Добавлено: ${added}. Не забудьте положить файлы в папку images/ на сайте.`);
  }

  // Store a light preview, not the full photo — localStorage is small.
  function downscale(file, max = 1000) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve({ dataUrl: c.toDataURL('image/jpeg', 0.8), ratio: img.width / img.height });
        URL.revokeObjectURL(img.src);
      };
      img.src = URL.createObjectURL(file);
    });
  }

  function replaceImage(id) {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const work = workById(id);
      const { dataUrl, ratio } = await downscale(file);
      work.ratio = +ratio.toFixed(4);
      if (api) {
        try {
          hint('Загружаю ' + file.name + '…');
          work.src = await upload(file);
          if (remote) previews[id] = dataUrl; else delete previews[id];
        } catch (err) { toast('Не удалось загрузить: ' + err.message); return; }
      } else {
        previews[id] = dataUrl;
        work.src = 'images/' + file.name;
      }
      try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(previews)); } catch { /* full */ }
      afterChange();
      toast(api
        ? 'Файл заменён. Нажмите «Опубликовать».'
        : 'Файл заменён. Положите ' + file.name + ' в папку images/.');
    };
    input.click();
  }

  // --- toolbar / inspector ---------------------------------------------

  // 12×12 line icons, Figma-toolbar sized
  const svg = d => `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    grid:   svg('<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><path d="M4.5 1.5v9M7.5 1.5v9"/>'),
    plus:   svg('<path d="M6 2.2v7.6M2.2 6h7.6"/>'),
    undo:   svg('<path d="M4.6 2.9 2.2 5.3l2.4 2.4"/><path d="M2.2 5.3h4.6a2.6 2.6 0 0 1 0 5.2H5"/>'),
    redo:   svg('<path d="M7.4 2.9l2.4 2.4-2.4 2.4"/><path d="M9.8 5.3H5.2a2.6 2.6 0 0 0 0 5.2H7"/>'),
    reset:  svg('<path d="M10 6a4 4 0 1 1-1.3-2.95"/><path d="M10.2 1.6v2.6H7.6"/>'),
    upload: svg('<path d="M6 8.6V2.2M3.7 4.5 6 2.2l2.3 2.3"/><path d="M1.8 10.2h8.4"/>'),
    down:   svg('<path d="M6 2v6.4M3.7 6.1 6 8.4l2.3-2.3"/><path d="M1.8 10.2h8.4"/>'),
    check:  svg('<path d="M2.2 6.3 4.8 8.9 9.8 3.3"/>'),
    close:  svg('<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>')
  };

  function buildToolbar() {
    const bar = document.createElement('div');
    bar.className = 'editor-bar';
    bar.innerHTML = `
      <span class="editor-title">${ICON.grid}Студия</span>
      <span class="editor-sep"></span>
      <label title="Сколько колонок в сетке">Колонок <input type="number" id="ed-cols" min="4" max="24" step="1"></label>
      <label title="Расстояние между картинами">Отступ <input type="number" id="ed-gap" min="0" max="120" step="4"></label>
      <span class="editor-sep"></span>
      <button type="button" id="ed-add" title="Добавить фотографии">${ICON.plus}Фото</button>
      <span class="editor-sep"></span>
      <button type="button" id="ed-undo" class="is-icon" title="Отменить — Ctrl+Z">${ICON.undo}</button>
      <button type="button" id="ed-redo" class="is-icon" title="Вернуть — Ctrl+Shift+Z">${ICON.redo}</button>
      <button type="button" id="ed-reset" class="is-icon" title="Вернуть то, что сейчас на сайте">${ICON.reset}</button>
      <button type="button" id="ed-export" class="is-icon" title="Скачать резервную копию gallery-layout.json">${ICON.down}</button>
      <button type="button" id="ed-import" class="is-icon" title="Загрузить раскладку из файла">${ICON.upload}</button>
      <span class="editor-sep"></span>
      <a class="editor-link" id="ed-open" href="gallery.html" target="_blank" rel="noopener" title="Открыть страницу галереи в новой вкладке">Сайт ↗</a>
      <span class="editor-status" id="ed-status"></span>
      <button type="button" id="ed-save" class="is-primary" title="Сохранить на сайт — Ctrl+S">${ICON.check}Опубликовать</button>
      <input type="file" id="ed-files" accept="image/*" multiple hidden>
      <input type="file" id="ed-json" accept="application/json,.json" hidden>
    `;
    document.body.appendChild(bar);

    const panel = document.createElement('aside');
    panel.className = 'editor-panel';
    panel.id = 'ed-panel';
    document.body.appendChild(panel);

    const hintEl = document.createElement('div');
    hintEl.className = 'editor-hint';
    hintEl.id = 'ed-hint';
    document.body.appendChild(hintEl);

    const cols = bar.querySelector('#ed-cols');
    const gap = bar.querySelector('#ed-gap');
    cols.value = layout.grid.cols;
    gap.value = layout.grid.gap;
    cols.onchange = () => {
      const next = clamp(+cols.value || 12, 4, 24);
      const k = next / layout.grid.cols;
      layout.works.forEach(w => {
        w.span = clamp(Math.round(w.span * k), MIN_SPAN, next);
        w.col = clamp(Math.round((w.col - 1) * k) + 1, 1, next - w.span + 1);
        w.row = Math.max(1, Math.round((rowOf(w) - 1) * k) + 1);
        if (w.rows) w.rows = Math.max(1, Math.round(w.rows * k));
      });
      layout.grid.cols = next;
      cols.value = next;
      afterChange();
    };
    gap.onchange = () => { layout.grid.gap = clamp(+gap.value || 0, 0, 120); afterChange(); };

    bar.querySelector('#ed-add').onclick = () => bar.querySelector('#ed-files').click();
    bar.querySelector('#ed-files').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
    bar.querySelector('#ed-undo').onclick = undo;
    bar.querySelector('#ed-redo').onclick = redo;
    bar.querySelector('#ed-reset').onclick = () => {
      if (!confirm('Вернуть раскладку, которая сейчас на сайте? Несохранённые правки пропадут.')) return;
      layout = clone(published);
      localStorage.removeItem(DRAFT_KEY);
      select(null);
      afterChange();
    };
    bar.querySelector('#ed-save').onclick = publish;
    bar.querySelector('#ed-export').onclick = downloadJSON;
    bar.querySelector('#ed-import').onclick = () => bar.querySelector('#ed-json').click();
    bar.querySelector('#ed-json').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (!data.works) throw new Error('bad');
        layout = data;
        afterChange();
        toast('Раскладка загружена');
      } catch { toast('Не похоже на gallery-layout.json'); }
      e.target.value = '';
    };

    updateStatus();
  }

  function updateInspector() {
    const panel = document.getElementById('ed-panel');
    if (!panel) return;
    if (!selected || !workById(selected)) { panel.classList.remove('is-open'); panel.innerHTML = ''; return; }
    const work = workById(selected);
    const at = indexOf(selected) + 1;
    const low = minRows(work);
    panel.classList.add('is-open');
    panel.innerHTML = `
      <div class="panel-head">
        <span>Работа ${at} из ${layout.works.length}</span>
        <button type="button" class="panel-close" id="p-close" title="Снять выделение — Esc">${ICON.close}</button>
      </div>
      <div class="panel-section">
        <div class="panel-label">Название</div>
        <label class="panel-field is-wide">
          <input type="text" id="p-title" value="${esc(work.title)}" placeholder="Как называется работа">
        </label>
        <div class="panel-label">Техника и размер</div>
        <label class="panel-field is-wide">
          <input type="text" id="p-medium" value="${esc(work.medium)}" placeholder="Oil on canvas, 60x45">
        </label>
        <div class="panel-label">Описание — его видно в режиме списка</div>
        <label class="panel-field is-wide">
          <textarea id="p-text" rows="5" placeholder="Несколько фраз о работе">${esc(work.text)}</textarea>
        </label>
      </div>
      <div class="panel-section">
        <div class="panel-label">Цена</div>
        <label class="panel-field is-wide">
          <input type="text" id="p-price" value="${esc(work.price)}" placeholder="450 000 ₸">
        </label>
        <label class="panel-check">
          <input type="checkbox" id="p-sale"${work.sale === false ? '' : ' checked'}>
          <span>Можно купить</span>
        </label>
        <p class="panel-note">Без галочки на сайте будет «Sold». Пустая цена —
          «Price on request».</p>
      </div>
      <div class="panel-section">
        <div class="panel-label">Размер и место</div>
        <div class="panel-grid">
          <label class="panel-field" title="Ширина в колонках"><span>Ш</span>
            <input type="number" id="p-span" min="${MIN_SPAN}" max="${layout.grid.cols}" value="${work.span}">
          </label>
          <label class="panel-field" title="Высота в рядах — больше минимума значит пустое место снизу"><span>В</span>
            <input type="number" id="p-rows" min="${low}" max="200" value="${work.rows && work.rows > low ? work.rows : low}">
          </label>
          <label class="panel-field" title="С какой колонки начинается"><span>X</span>
            <input type="number" id="p-col" min="1" max="${layout.grid.cols - work.span + 1}" value="${work.col}">
          </label>
          <label class="panel-field" title="С какого ряда начинается"><span>Y</span>
            <input type="number" id="p-row" min="1" max="999" value="${rowOf(work)}">
          </label>
        </div>
      </div>
      <div class="panel-section">
        <div class="panel-label">Подпись (alt)</div>
        <label class="panel-field">
          <input type="text" id="p-alt" value="${(work.alt || '').replace(/"/g, '&quot;')}" placeholder="Название, техника">
        </label>
      </div>
      <div class="panel-section">
        <div class="panel-label">Файл</div>
        <div class="panel-file">${work.src}</div>
      </div>
      <div class="panel-section">
        <div class="panel-btn-row">
          <button type="button" class="panel-btn" id="p-replace">Заменить</button>
          <button type="button" class="panel-btn is-danger" id="p-delete">Удалить</button>
        </div>
      </div>
      <div class="panel-section">
        <div class="panel-keys">
          <kbd>← →</kbd><span>колонка</span>
          <kbd>↑ ↓</kbd><span>порядок</span>
          <kbd>⇧ ↑ ↓</kbd><span>высота в рядах</span>
          <kbd>+ −</kbd><span>ширина</span>
          <kbd>Del</kbd><span>убрать</span>
        </div>
      </div>
    `;
    panel.querySelector('#p-close').onclick = () => select(null);
    panel.querySelector('#p-alt').onchange = e => { work.alt = e.target.value; afterChange(); };
    panel.querySelector('#p-title').onchange = e => { work.title = e.target.value; afterChange(); };
    panel.querySelector('#p-medium').onchange = e => { work.medium = e.target.value; afterChange(); };
    panel.querySelector('#p-text').onchange = e => { work.text = e.target.value; afterChange(); };
    panel.querySelector('#p-price').onchange = e => { work.price = e.target.value; afterChange(); };
    panel.querySelector('#p-sale').onchange = e => { work.sale = e.target.checked; afterChange(); };
    panel.querySelector('#p-span').onchange = e => {
      work.span = clamp(+e.target.value || work.span, MIN_SPAN, layout.grid.cols);
      work.col = clamp(work.col, 1, layout.grid.cols - work.span + 1);
      afterChange();
    };
    panel.querySelector('#p-rows').onchange = e => {
      setRows(work, Math.round(+e.target.value) || low);
      afterChange();
    };
    panel.querySelector('#p-row').onchange = e => {
      work.row = Math.max(1, Math.round(+e.target.value) || 1);
      afterChange();
    };
    panel.querySelector('#p-col').onchange = e => {
      work.col = clamp(+e.target.value || work.col, 1, layout.grid.cols - work.span + 1);
      afterChange();
    };
    panel.querySelector('#p-replace').onclick = () => replaceImage(work.id);
    panel.querySelector('#p-delete').onclick = () => removeWork(work.id);
  }

  function isDirty() {
    return EDIT && published && JSON.stringify(layout) !== JSON.stringify(published);
  }

  const saveLabel = () => (api ? ICON.check + 'Опубликовать' : ICON.down + 'Скачать JSON');

  // Reflect whether server.js is behind this page.
  function applyApiMode() {
    const save = document.getElementById('ed-save');
    const exp = document.getElementById('ed-export');
    if (save) {
      save.innerHTML = saveLabel();
      save.title = api ? 'Сохранить на сайт — Ctrl+S' : 'Скачать gallery-layout.json — Ctrl+S';
    }
    if (exp) exp.hidden = !api;      // in static mode the primary button already downloads
    updateStatus();
  }

  // Write the layout straight into the site. Without the studio server
  // running there is nothing to write to, so fall back to a download.
  async function publish() {
    if (!api) { downloadJSON(); return; }
    const btn = document.getElementById('ed-save');
    if (btn) { btn.disabled = true; btn.textContent = 'Сохраняю…'; }
    try {
      const res = await request('api/layout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(layout)
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'ошибка ' + res.status);
      published = clone(layout);
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      toast(remote ? 'Опубликовано — на сайте появится через минуту-две' : 'Опубликовано — на сайте уже видно');
    } catch (err) {
      toast('Не удалось опубликовать: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = saveLabel(); }
      updateStatus();
    }
  }

  function updateStatus() {
    const el = document.getElementById('ed-status');
    if (el) {
      const dirty = isDirty();
      el.textContent = dirty ? (api ? 'Не опубликовано' : 'Черновик — не опубликован') : 'Опубликовано';
      el.title = dirty
        ? (api
          ? 'Правки пока только у вас. Нажмите «Опубликовать», чтобы их увидели на сайте.'
          : 'Правки сохранены в вашем браузере. Скачайте JSON и положите файл в папку сайта.')
        : 'На сайте ровно то, что вы видите';
      el.classList.toggle('is-dirty', dirty);
    }
    const u = document.getElementById('ed-undo');
    const r = document.getElementById('ed-redo');
    if (u) u.disabled = historyAt <= 0;
    if (r) r.disabled = historyAt >= history.length - 1;
  }

  function downloadJSON() {
    const data = clone(layout);
    data.works.forEach(w => { w.col = +w.col; w.span = +w.span; });
    const blob = new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'gallery-layout.json' });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    const added = Object.keys(previews).filter(id => workById(id));
    toast(added.length
      ? 'JSON скачан. Положите его и новые фото в папку сайта.'
      : 'JSON скачан. Замените им gallery-layout.json на сайте.');
  }

  let hintTimer = null;
  function hint(text) {
    const el = document.getElementById('ed-hint');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-on', !!text);
  }
  function toast(text) {
    hint(text);
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint(null), 4000);
  }


  // ------------------------------------------------------------ parallax
  // The works drift a little against the scroll, some more than others, which
  // reads as depth. Each stands exactly where the artist put it when it is in
  // the middle of the screen — and at the very top and bottom of the page, so
  // the first row and the last margin are never off. Whole works move, picture
  // and caption together: nothing is cropped.
  const DEPTHS = [14, 30, 21];    // pixels per screen of scrolling
  let drift = null;

  function initDrift() {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce), (max-width: 900px)');
    let items = [];
    let at = window.scrollY;
    let raf = null;

    function measureAll() {
      const top = grid.getBoundingClientRect().top + window.scrollY - grid.offsetTop;
      const end = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      items = Array.from(tiles.values())
        .map(tile => ({ tile, y: top + tile.offsetTop, x: tile.offsetLeft, h: tile.offsetHeight }))
        .sort((a, b) => a.y - b.y || a.x - b.x);
      items.forEach((it, i) => {
        it.depth = DEPTHS[i % DEPTHS.length];
        it.home = clamp(it.y + it.h / 2 - window.innerHeight / 2, 0, end);
      });
    }
    function paint() {
      items.forEach(it => {
        const rel = clamp((at - it.home) / window.innerHeight, -1, 1);
        it.tile.style.translate = calm.matches ? '' : '0 ' + (-rel * it.depth).toFixed(2) + 'px';
      });
    }
    // the drift follows the scroll with a little delay, so it never jerks
    function tick() {
      at += (window.scrollY - at) * 0.085;
      if (Math.abs(window.scrollY - at) < 0.3) { at = window.scrollY; raf = null; }
      else raf = requestAnimationFrame(tick);
      paint();
    }
    window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });

    return {
      // the layout is measured with every work in its own place
      clear() { tiles.forEach(tile => { tile.style.translate = ''; }); },
      refresh() { measureAll(); at = window.scrollY; paint(); }
    };
  }

  // --------------------------------------------------------------- boot

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (drift) drift.clear();
      render();
      if (drift) drift.refresh();
    }, 120);
  });

  Promise.all([load(), EDIT ? detectApi() : null]).then(() => {
    render();
    if (EDIT) { initEditor(); applyApiMode(); }
    else { drift = initDrift(); drift.refresh(); }
    // images may change the measured ratios slightly — relayout once loaded
    grid.querySelectorAll('img').forEach(img => img.complete || img.addEventListener('load', () => {
      if (drift) drift.clear();
      place(activeCols(), activeGap());
      if (drift) drift.refresh();
    }, { once: true }));
  });
})();
