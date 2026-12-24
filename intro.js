// The way in: the tulip is painted in three strokes, shrinks into the cursor,
// and the site is there.
//
// Shown on arrival (a new tab is a new visit) and on every reload, but not when
// walking from page to page. Add ?intro to any address to force it. Loaded in <head>, so it covers the page before anything
// of the page has been drawn.
(() => {
  'use strict';

  const SEEN = 'yaroslava.intro';
  const forced = new URLSearchParams(location.search).has('intro');
  let seen = false;
  try { seen = !!sessionStorage.getItem(SEEN); sessionStorage.setItem(SEEN, '1'); } catch { /* private mode */ }
  const nav = performance.getEntriesByType('navigation')[0];
  if (nav && nav.type === 'reload') seen = false;
  if (!forced && (seen || matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

  // When each stroke begins and how long it takes, in seconds.
  // pace: how far the brush has come at every tenth of that time. Taken from a
  // recording of real strokes, so no two are alike.
  // Coordinates are those of the petal pictures, 260 x 296.
  const STROKES = [
    { img: 'petal-1', at: 0.25, len: 0.70, from: [112, -6], bend: [112, 80], to: [120, 176], width: 124,
      pace: [0, .032, .109, .189, .284, .421, .615, .802, .953, .996, 1] },
    { img: 'petal-3', at: 1.07, len: 0.82, from: [6, 48], bend: [44, 175], to: [112, 304], width: 140,
      pace: [0, .048, .113, .179, .281, .398, .579, .781, .936, .988, 1] },
    { img: 'petal-2', at: 2.01, len: 0.86, from: [244, 38], bend: [208, 175], to: [132, 304], width: 150,
      pace: [0, .039, .173, .355, .467, .579, .745, .864, .95, .991, 1] }
  ];
  const PAINTED = 3.15;         // the last stroke is dry, the tulip may go
  const SHRINK = 1.5;
  const MAX_WAIT = 6;           // a slow page is not waited for longer than this
  const TIP = [114, 8];         // the point of the cursor, in the same picture
  const PAINT_HEIGHT = 279;     // the paint is this tall there, and 30px in the cursor

  // How far each bristle trails the first one: the middle of the brush leads,
  // and no two neighbours are quite level.
  const BRISTLES = 41;
  const TRAIL = .34;
  const LAG = Array.from({ length: BRISTLES }, (_, i) => {
    const x = i / (BRISTLES - 1) * 2 - 1;
    const rough = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    return TRAIL * (.45 * x * x + .2 * (1 + Math.sin(i * .9)) / 2 + .35 * rough);
  });

  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };

  const root = document.createElement('div');
  root.className = 'intro';
  root.setAttribute('aria-hidden', 'true');
  const paper = document.createElement('div');
  paper.className = 'intro-paper';
  root.appendChild(paper);
  const svg = el('svg', { viewBox: '0 0 260 296', class: 'intro-tulip' });
  root.appendChild(svg);

  const wetFilter = el('filter', { id: 'intro-wet', filterUnits: 'userSpaceOnUse', x: -60, y: -60, width: 380, height: 420 }, svg);
  el('feGaussianBlur', { stdDeviation: 4 }, wetFilter);

  // Every petal is hidden by a mask, and the mask is a brush: a row of
  // bristles that travel the length of the petal, some ahead of others.
  const ready = STROKES.map((s, n) => {
    const mask = el('mask', { id: 'intro-mask-' + n, maskUnits: 'userSpaceOnUse', x: -60, y: -60, width: 380, height: 420 }, svg);
    // a wet edge rather than a cut one
    const wet = el('g', { filter: 'url(#intro-wet)' }, mask);
    const step = s.width / (BRISTLES - 1);
    s.bristles = LAG.map((lag, i) => {
      const dx = i * step - s.width / 2;
      const p = pt => (pt[0] + dx) + ' ' + pt[1];
      return el('path', {
        d: `M${p(s.from)} Q${p(s.bend)} ${p(s.to)}`, pathLength: 1, fill: 'none', stroke: '#fff',
        'stroke-width': step * 2.2, 'stroke-linecap': 'round', 'stroke-dasharray': '1 2', 'stroke-dashoffset': 1.1
      }, wet);
    });
    el('image', { href: `images/${s.img}.png?4`, width: 260, height: 296, mask: `url(#intro-mask-${n})` }, svg);
    const img = new Image();
    img.src = `images/${s.img}.png?4`;
    return img.decode().catch(() => {});
  });

  document.documentElement.classList.add('is-intro');
  document.documentElement.appendChild(root);

  let began = 0;
  const elapsed = () => (performance.now() - began) / 1000;

  // ---- The visitor's pointer: where the tulip has to land ----
  let pointer = null;
  const track = e => { if (e.pointerType !== 'touch') pointer = [e.clientX, e.clientY]; };
  addEventListener('pointermove', track);

  let loaded = document.readyState === 'complete';
  addEventListener('load', () => { loaded = true; });

  // ---- Every frame ----
  const clamp = v => Math.max(0, Math.min(1, v));
  const ease = v => (1 - Math.cos(Math.PI * v)) / 2;
  const brush = (v, curve) => {
    const n = Math.min(9, Math.floor(v * 10));
    return curve[n] + (curve[n + 1] - curve[n]) * (v * 10 - n);
  };
  let leaving = 0;

  function frame() {
    if (!root.isConnected) return;
    const t = elapsed();
    STROKES.forEach(s => {
      const p = brush(clamp((t - s.at) / s.len), s.pace);
      s.bristles.forEach((b, i) => {
        b.setAttribute('stroke-dashoffset', 1.1 * (1 - clamp(p * (1 + TRAIL) - LAG[i])));
      });
    });

    if (!leaving && t >= PAINTED && (loaded || t >= MAX_WAIT)) leaving = t;
    if (leaving) {
      const k = clamp((t - leaving) / SHRINK);
      const e = ease(k);
      const w = svg.clientWidth, h = svg.clientHeight;
      const unit = h / 296;
      const end = 30 / (PAINT_HEIGHT * unit);
      const scale = 1 + (end - 1) * e;
      // the tip travels from where it was painted to the tip of the cursor
      const home = [root.clientWidth / 2 - w / 2 + TIP[0] * unit, root.clientHeight / 2 - h / 2 + TIP[1] * unit];
      const goal = pointer || [root.clientWidth / 2, root.clientHeight / 2 - 15];
      svg.style.transformOrigin = `${TIP[0] * unit}px ${TIP[1] * unit}px`;
      svg.style.transform = `translate(${(goal[0] - home[0]) * e}px, ${(goal[1] - home[1]) * e}px) scale(${scale})`;
      paper.style.opacity = 1 - clamp((k - .35) / .65);
      // no pointer to become (a phone, or a still hand): it simply melts away
      if (!pointer) svg.style.opacity = 1 - clamp((k - .7) / .3);
      if (k >= 1) return finish();
    }
    requestAnimationFrame(frame);
  }

  function finish() {
    removeEventListener('pointermove', track);
    root.remove();
    document.documentElement.classList.remove('is-intro');
  }

  // begin once the petals are ready, but never later than this
  const patience = new Promise(r => setTimeout(r, 1500));
  Promise.race([Promise.all(ready), patience]).then(() => {
    began = performance.now();
    requestAnimationFrame(frame);
  });
})();
