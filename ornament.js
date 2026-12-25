// Ornament: flowers grow out of the painting, line up, flow around the text,
// gather into a bouquet along the bottom, which flies off upwards flower by
// flower, and the painting comes up after it.
//
// Everything hangs on the scroll. The macet (Figma "Yaroslava WEB", Section 3)
// is a storyboard of eight frames; below they are moments of one timeline,
// measured in window heights scrolled.
//
// A flower has three homes: its place on the painting, its turn in the stream,
// and its place in the bouquet. All three are always moving, and the flower
// melts from one into the next, so it never stops and sets off again.
//
// What makes them alive (see "Alive"): each has a depth, and the near ones
// move more than the far ones; a breeze crosses the page and tilts them one
// after another; the scroll swings them and they settle; they turn a little
// towards the pointer.
(() => {
  'use strict';

  const root = document.getElementById('ornament');
  if (!root) return;
  const $ = s => root.querySelector(s);
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The story is told from its beginning: a reload starts at the top, not where
  // the page was left
  history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  // ---- The timeline ------------------------------------------------------

  const GROWN = 1.1;      // the first flowers have grown out of the painting
  const WIDE = 1.7;       // the two largest ones have joined them
  const LINE = 2.6;       // the painting leaves, the flowers hang in a line
  const READ = 3.5;       // the text is being read
  const BOUQUET = 5.0;    // the flowers have gathered at the bottom
  const RISE = 5.45;      // the flowers are flying off, the painting sets out after them
  const END = 7.25;       // the whole painting between its neighbours
  const LENGTH = 7.9;     // …and a moment to look at it

  // ---- The flowers -------------------------------------------------------
  //
  // Coordinates are those of the macet: the centre of the flower on a frame
  // 1920 wide.
  //
  //   from    the flower painted on the canvas that this one grows out of
  //   grow    when it starts and how long it takes
  //   keys    its place around the painting: [moment, x, y, width, turn]
  //   pass    the moment it floats past the middle of the window
  //   side    how far it keeps from the middle of the stream; left: true puts
  //           it on the other side of the text
  //   size    its width in the stream, tilt its turn there
  //   last    its place in the bouquet, on the frame where the painting rises:
  //           [x, y, width, turn, opacity]
  //   depth   0 far away, 1 close to the eye
  //
  // The order is the order they lie in: the last one is on top.
  const FLOWERS = [
    { img: 'blue-great', ratio: 573 / 657, from: [1290, 830], grow: [1.0, .75], depth: .85,
      keys: [[WIDE, 1633.5, 662.5, 573, 0]], pass: 3.06, side: 60, size: 440, tilt: 0,
      last: [1341.5, 271.5, 573, 0] },
    { img: 'blue-stem', ratio: 1146 / 1314, from: [718, 815], grow: [.08, .85], depth: .7,
      keys: [[WIDE, 666.5, 859, 447, 0]], pass: 2.38, side: 5, size: 303, tilt: 0,
      last: [795.5, 253, 447, 0] },
    { img: 'blue-violet', ratio: 810 / 739, from: [1290, 830], grow: [.2, .8], depth: .5,
      keys: [[WIDE, 1400, 872.5, 376, 0]], pass: 2.74, side: 10, size: 336, tilt: 0,
      last: [995, 303.5, 376, 0] },
    { img: 'orange-vine', ratio: 641 / 608, from: [1059, 170], grow: [.3, .75], depth: .4,
      keys: [[GROWN, 1029.5, 131, 255, 0], [WIDE, 1053.5, 133, 297]], pass: 4.22, side: 0, left: true, size: 300, tilt: 50,
      last: [832.7, 110, 336.4, 75.72] },
    { img: 'leaves', ratio: 444 / 438, from: [1290, 780], grow: [.45, .65], depth: .15,
      keys: [[WIDE, 1370.5, 712.7, 206, 22.09]], pass: 3.54, side: 40, size: 150, tilt: 60,
      last: [1499.5, 106.7, 206, 22.09] },
    { img: 'orange-branch', ratio: 1136 / 948, from: [1180, 160], grow: [.38, .72], depth: .55,
      keys: [[GROWN, 1278, 126.5, 354, 0], [WIDE, 1343.5, 127.5, 413]], pass: 4.38, side: 130, size: 370, tilt: 8,
      last: [1590.5, 302.5, 413, 0] },
    { img: 'orange-great', ratio: 737 / 636, flip: true, from: [748, 529], grow: [.1, .7], depth: .3,
      keys: [[WIDE, 760.5, 553.5, 243, 0]], pass: 3.88, side: -70, size: 220, tilt: 8,
      last: [959.5, 98.5, 243, 0] },
    { img: 'blue-tall', ratio: 759 / 1077, from: [817, 354], grow: [.02, .8], depth: .45,
      keys: [[WIDE, 760.7, 265.8, 238, 165]], pass: 4.08, side: 60, size: 225, tilt: 176,
      last: [1161.6, -57.1, 238, 165] },
    { img: 'blue-heart', ratio: 633 / 684, from: [748, 529], grow: [.14, .75], depth: .6,
      keys: [[WIDE, 760, 549, 210, 0]], pass: 3.37, side: -55, size: 210, tilt: 0,
      last: [1065, 110, 210, 0] },
    { img: 'blue-heart', ratio: 633 / 684, from: [690, 450], grow: [.24, .75], depth: .35,
      keys: [[WIDE, 583.5, 379, 210, -22.9]], pass: 3.68, side: -105, size: 210, tilt: -22.9,
      last: [1148.6, 367, 210, -22.9] },
    { img: 'blue-wide', ratio: 1194 / 996, from: [718, 815], grow: [.36, .74], depth: .6,
      keys: [[WIDE, 532.5, 937.5, 385, 0]], pass: 2.1, side: -95, size: 200, tilt: -8,
      last: [661.5, 331.5, 385, 0] },
    { img: 'blue-wide', ratio: 1194 / 996, from: [660, 860], grow: [1.05, .7], depth: 1,
      keys: [[WIDE, 187.5, 849, 597, 0]],
      last: [316.5, 243, 597, 0] },
    { img: 'blue-violet', ratio: 810 / 739, depth: 0,
      last: [1342, -193.5, 498, 0, .2] },
    { img: 'blue-heart', ratio: 633 / 684, pass: 4.5, side: -5, left: true, size: 195, tilt: 14, depth: .5,
      last: [947, -6, 210, 0] },
    { img: 'leaves', ratio: 444 / 438, pass: 4.02, side: 60, left: true, size: 190, tilt: -40, depth: .1,
      last: [536.8, 188.3, 245.7, -4.92] },
    { img: 'blue-violet', ratio: 810 / 739, depth: .75,
      last: [1139, 220.5, 376, 0] },
    { img: 'orange-vine', ratio: 641 / 608, depth: .9,
      last: [721.2, 353, 487.3, 78.76] },
    { img: 'orange-branch', ratio: 1136 / 948, from: [1300, 629], grow: [.5, .6], depth: .8,
      keys: [[GROWN, 1370, 478, 384, 0], [WIDE, 1297, 473, 414]], pass: 4.24, side: 170, size: 390, tilt: -6,
      last: [1573, 147, 414, 0] },
    { img: 'bud', ratio: 245 / 370, from: [1080, 190], grow: [.55, .5], depth: .2,
      keys: [[WIDE, 1098, 180.7, 63.2, 105]], pass: 4.75, side: -140, size: 63.2, tilt: 80,
      last: [1227, -425.3, 63.2, 105] },

    // The fullness of the bouquet: these come up from below with it, along
    // the whole width of the window (behind: under the flowers above)
    { img: 'blue-great', ratio: 573 / 657, depth: 0.7, behind: true,
      last: [110, 400, 540, -14] },
    { img: 'blue-wide', ratio: 1194 / 996, depth: 0.75, behind: true,
      last: [1790, 390, 560, 12] },
    { img: 'blue-violet', ratio: 810 / 739, depth: 0.5, behind: true,
      last: [930, 440, 460, 20] },
    { img: 'blue-great', ratio: 573 / 657, depth: 0.4, behind: true,
      last: [1500, 430, 440, 30] },
    { img: 'blue-tall', ratio: 759 / 1077, depth: 0.35, behind: true,
      last: [640, 420, 330, -20] },
    { img: 'orange-vine', ratio: 641 / 608, depth: 0.45, behind: true,
      last: [120, 190, 380, 75.72] },
    { img: 'leaves', ratio: 444 / 438, depth: 0.2, behind: true,
      last: [1840, 130, 240, 22] },
    { img: 'orange-great', ratio: 737 / 636, depth: 0.9,
      last: [470, 430, 300, -10] },
    { img: 'orange-branch', ratio: 1136 / 948, depth: 0.8,
      last: [1740, 250, 390, -12] },
    { img: 'blue-heart', ratio: 633 / 684, depth: 0.85,
      last: [250, 460, 280, 15] },
    { img: 'orange-great', ratio: 737 / 636, depth: 0.95,
      last: [1240, 450, 290, 18] },
    { img: 'blue-heart', ratio: 633 / 684, depth: 0.9,
      last: [1610, 480, 280, -25] },
    { img: 'leaves', ratio: 444 / 438, depth: 0.6,
      last: [790, 470, 240, -30] }
  ];

  // ---- Small mathematics -------------------------------------------------

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const soft = v => (1 - Math.cos(Math.PI * v)) / 2;
  const melt = v => v * v * v * (v * (v * 6 - 15) + 10);   // no jolt at either end

  // A smooth line through points that never swings past any of them.
  function curve(ts, vs) {
    const n = ts.length;
    if (n === 1) return () => vs[0];
    const d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
    m[0] = 0; m[n - 1] = 0;            // everything starts and ends at rest
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
      const h0 = ts[i] - ts[i - 1], h1 = ts[i + 1] - ts[i];
      const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0;
      m[i] = (w0 + w1) / (w0 / d[i - 1] + w1 / d[i]);
    }
    return t => {
      if (t <= ts[0]) return vs[0];
      if (t >= ts[n - 1]) return vs[n - 1];
      let i = 0;
      while (t > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i], k = (t - ts[i]) / h, k2 = k * k, k3 = k2 * k;
      return (2 * k3 - 3 * k2 + 1) * vs[i] + (k3 - 2 * k2 + k) * h * m[i]
        + (3 * k2 - 2 * k3) * vs[i + 1] + (k3 - k2) * h * m[i + 1];
    };
  }
  const track = pairs => curve(pairs.map(p => p[0]), pairs.map(p => p[1]));

  // ---- The elements ------------------------------------------------------

  const stage = $('.ornament-stage');
  const first = $('.orn-first'), last = $('.orn-last');
  const sides = [$('.orn-side-left'), $('.orn-side-right')];
  const text = $('.orn-text');
  const caption = $('.orn-first figcaption');
  const header = document.querySelector('.site-header');
  const bed = $('.orn-flowers');

  FLOWERS.forEach((f, i) => {
    f.el = new Image();
    f.el.alt = '';
    f.el.decoding = 'async';
    f.el.style.visibility = 'hidden';
    f.fresh = 0;                         // 0 not here yet, 1 fully here
    if (f.behind) bed.prepend(f.el); else bed.append(f.el);
    if (f.grow) {                        // it is painted on here, stroke by stroke
      f.paint = document.createElement('canvas');
      f.paint.style.visibility = 'hidden';
      f.el.after(f.paint);
    }
    f.widest = Math.max(f.size || 0, ...(f.keys || []).map(k => k[3]), f.last[2]);
    f.lag = mix(.58, .3, f.depth);       // seconds behind the scroll: far ones drift
    f.swing = f.push = f.lookX = f.lookY = f.awayX = f.awayY = 0;
    if (f.pass) {
      // who floats early leaves the painting early; the rest go up with it
      // and come back down from above
      f.leave = f.pass < 3.2 ? [WIDE + .05, LINE - .1] : [2.25, 3.0];
      const from = Math.min(f.pass + .15, 4.1);
      f.join = [from, Math.min(from + 1.1, BOUQUET)];
    } else f.join = [WIDE + .1, 3.3];

    f.phase = i * 2.4;
    // when it breaks away from the bouquet: by its height, and a little by chance
    f.leaves = .05 + .85 * (.5 * clamp((f.last[1] + 60) / 520) + .5 * (i * 7 % 19) / 18);
  });

  // Words of the text darken one after another as it is read
  const words = text.textContent.trim().split(/\s+/).map((word, i) => {
    const w = document.createElement('span');
    w.textContent = word;
    if (!i) text.textContent = '';
    else text.append(' ');
    text.append(w);
    return { el: w, ink: -1 };
  });

  // ---- Fitting the macet into the window ---------------------------------

  // The stream: where its middle runs at every height of the window. It comes
  // in from the right, passes the text and swings in under it.
  const RIVER = track([[-500, 1500], [-150, 1590], [60, 1600], [381, 1435], [727, 1285], [950, 1150], [1400, 960]]);
  const BROOK = track([[-500, 300], [0, 330], [400, 370], [750, 520], [1200, 760]]);
  const SPEED = 900;       // macet units for every window scrolled

  let vw, vh, s, H, left, tracks, X, stretched, aside;

  function measure() {
    vw = stage.clientWidth;
    vh = stage.clientHeight;
    // 0 on a landscape window, 1 on a phone held upright
    const tall = clamp((1.4 - vw / vh) / .65);
    s = Math.min(vw / mix(1920, 980, tall), vh / 1060);
    H = vh / s;                          // the window's height in macet units
    left = vw / 2 - 960 * s;
    const narrow = mix(1, .66, tall);    // on a phone the flowers move closer in

    X = x => 960 + (x - 960) * narrow;
    // Painting frames are 1100 high and stay whole, in the middle of the
    // window; the frames with the text are 929 high and stretch with it.
    const held = y => y + (H - 1100) / 2;
    stretched = y => y + clamp(y / 929) * (H - 929);

    const type = Math.max(16, 16 * s);
    stage.style.setProperty('--s', s);
    stage.style.setProperty('--type', type + 'px');
    stage.style.setProperty('--head', header.offsetHeight + 'px');

    // The text keeps a readable size, so it is hung by its right edge: the
    // line of flowers runs just beyond it.
    const phone = tall > .5;
    const width = phone ? Math.min(vw * .56, 420) : 448 * type / 16;
    text.style.width = width + 'px';
    text.style.left = (phone ? 16 : Math.max(16, left + 1168 * s - width)) + 'px';
    const half = text.offsetHeight / 2;

    // Where the text takes more room than in the macet, the flowers that pass
    // it on the left keep further out; on a phone, outside the window.
    aside = phone ? 400 : Math.max(0, 720 - (parseFloat(text.style.left) - left) / s);

    FLOWERS.forEach(f => {
      if (f.keys) {
        const keys = f.keys.map(k => [k[0], X(k[1]), held(k[2]), k[3], k[4] || 0]);
        const channel = c => track(keys.map(k => [k[0], k[c]]));
        f.home = [channel(1), channel(2), channel(3), channel(4)];
        f.origin = [X(f.from[0]) - keys[0][1], held(f.from[1]) - keys[0][2]];
      }
      f.box = [f.widest * s, f.widest / f.ratio * s];
      f.el.style.width = f.box[0] + 'px';
      f.el.style.height = f.box[1] + 'px';
      if (f.paint) {
        const sharp = Math.min(window.devicePixelRatio || 1, 1.5);
        const w = Math.ceil(f.box[0] * sharp), h = Math.ceil(f.box[1] * sharp);
        f.paint.style.width = f.box[0] + 'px';
        f.paint.style.height = f.box[1] + 'px';
        if (f.paint.width !== w || f.paint.height !== h) {   // a new size only: it costs
          f.paint.width = w;
          f.paint.height = h;
          f.painted = -1;
          if (f.loaded) prepare(f);
        }
      }
    });

    tracks = {
      first: track([[WIDE, held(145)], [LINE, -624], [3.2, -1200]]),
      last: track([[RISE, H + 40], [END, held(108)]]),
      text: track([[2.0, vh + 40], [LINE, stretched(601) * s - half], [READ, stretched(511) * s - half],
        [BOUQUET, stretched(160) * s - half], [5.7, -2 * half - 60]]),
      // the bouquet as a whole: it comes up from below and stays
      bouquet: track([[3.6, 1198 + H - 929], [BOUQUET, 498 + H - 929]])
    };
  }

  // ---- The brush ---------------------------------------------------------
  //
  // The first flowers are painted the way the tulip of the intro is: a stroke
  // for every petal, from the heart outwards, and a stroke is a row of
  // bristles, some ahead of others.
  const PETALS = 6, BRISTLES = 15, TRAIL = .55;
  const LAG = Array.from({ length: PETALS * BRISTLES }, (_, i) => {
    const x = (i % BRISTLES) / (BRISTLES - 1) * 2 - 1;
    const rough = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    return TRAIL * (.5 * x * x + .5 * rough);
  });

  // The flower at the very size it is painted in, made ahead of time: scaling
  // a large picture on every frame would be too slow.
  function prepare(f) {
    const turnOf = f.turnOf = (f.turnOf || 0) + 1;
    createImageBitmap(f.el, {
      resizeWidth: f.paint.width, resizeHeight: f.paint.height, resizeQuality: 'high'
    }).then(ready => {
      if (turnOf !== f.turnOf) return ready.close();   // the window has changed since
      if (f.ready) f.ready.close();
      f.ready = ready;
      f.painted = -1;
    }).catch(() => {});
  }

  // k: 0 bare paper, 1 the whole flower
  function brush(f, k) {
    if (!f.ready) return;
    if (Math.abs(f.painted - k) < .001) return;
    f.painted = k;
    const { width: w, height: h } = f.paint;
    // the strokes are laid on a small sheet, so their edges come out soft
    const wet = f.wet || (f.wet = document.createElement('canvas')), wetInk = wet.getContext('2d', { willReadFrequently: true });   // drawn faster off the graphics card
    const c = f.paint.getContext('2d');
    const small = 180 / Math.max(w, h);
    const mw = Math.ceil(w * small), mh = Math.ceil(h * small);
    if (wet.width !== 180) wet.width = wet.height = 180;
    wetInk.clearRect(0, 0, 180, 180);
    wetInk.lineCap = 'round';
    wetInk.strokeStyle = '#000';
    const long = Math.hypot(mw, mh) * .54, broad = long * 1.08;
    for (let n = 0; n < PETALS; n++) {
      // the petals follow one another across the flower, not round it like a clock
      const p = soft(span(k, n * .125, n * .125 + .33)) * (1 + TRAIL);
      if (p <= 0) continue;
      const angle = f.phase + [0, 3, 1, 4, 2, 5][n] / PETALS * Math.PI * 2;
      const ax = Math.cos(angle), ay = Math.sin(angle);
      wetInk.lineWidth = broad / BRISTLES * mix(.7, 1.25, clamp(p));
      wetInk.beginPath();
      for (let b = 0; b < BRISTLES; b++) {
        const v = clamp(p - LAG[n * BRISTLES + b]);
        if (v <= 0) continue;
        // no two bristles run level, and the outer ones lift off the paper early
        const stray = Math.sin((n * BRISTLES + b) * 78.233 + f.phase) * .5;
        const off = b / (BRISTLES - 1) - .5 + stray * .07;
        const far = long * (1 - off * off * (1.1 + stray));
        const bow = .16 + stray * .1;
        // narrow at the heart, spread at the edge, a little bent on the way
        const x0 = mw / 2 - ax * long * .12 - ay * off * broad * .3, y0 = mh / 2 - ay * long * .12 + ax * off * broad * .3;
        const x2 = mw / 2 + ax * far - ay * off * broad, y2 = mh / 2 + ay * far + ax * off * broad;
        const x1 = (x0 + x2) / 2 - ay * long * bow, y1 = (y0 + y2) / 2 + ax * long * bow;
        const cx = mix(x0, x1, v), cy = mix(y0, y1, v);
        wetInk.moveTo(x0, y0);
        wetInk.quadraticCurveTo(cx, cy, mix(cx, mix(x1, x2, v), v), mix(cy, mix(y1, y2, v), v));
      }
      wetInk.stroke();
    }
    c.globalCompositeOperation = 'copy';
    c.imageSmoothingQuality = 'high';
    c.drawImage(wet, 0, 0, mw, mh, 0, 0, w, h);
    // whatever the brush has missed comes through at the end
    const rest = soft(span(k, .76, 1));
    if (rest > 0) {
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = rest;
      c.fillRect(0, 0, w, h);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'source-in';
    c.drawImage(f.ready, 0, 0);
  }

  // ---- Every frame -------------------------------------------------------

  const place = (el, x, y, more = '') => { el.style.transform = `translate3d(${x}px, ${y}px, 0)${more}`; };
  const show = (el, yes) => { const v = yes ? '' : 'hidden'; if (el.style.visibility !== v) el.style.visibility = v; };

  // Where the flower is at the moment t: [x, y, width, turn, opacity]
  function whereabouts(f, t) {
    const [bx, by, bw, br, bo = 1] = f.last;
    const joined = f.home || f.pass ? melt(span(t, ...f.join)) : 1;
    // the near flowers of the bouquet travel further than the far ones
    const spread = (f.depth - .5) * 170 * (6 - clamp(t, 3.6, BOUQUET));
    const there = f.home || f.pass ? 1 : soft(span(t, 2.9, 3.6));
    const goal = [X(bx), by + tracks.bouquet(t) + spread, bw, br, bo * there];
    if (joined === 1) return goal;

    let at = null;
    if (f.home) {
      const ride = tracks.first(t) - tracks.first(WIDE);   // it leaves with the painting
      const own = f.pass ? (f.pass < 3.2 ? .35 : 1) : 0;
      at = [f.home[0](t), f.home[1](t) + ride * own, f.home[2](t), f.home[3](t), 1];
    }
    if (f.pass) {
      const y = 520 + (t - f.pass) * SPEED * mix(.92, 1.1, f.depth);
      const x = f.left ? BROOK(y) + f.side - aside : RIVER(y) + f.side;
      const wave = y / 210 + f.phase;                      // like a leaf on water
      // while the text is read, only the middle of the stream is vivid
      const reading = soft(span(t, 2.9, 3.4)) * (1 - soft(span(t, 3.9, 4.4)));
      const far = soft(clamp((Math.abs(y - 500) - 230) / 200));
      const stream = [X(x + Math.sin(wave) * 22), stretched(y), f.size, f.tilt + Math.sin(wave + .8) * 11, 1 - .78 * reading * far];
      const k = at ? melt(span(t, ...f.leave)) : 1;
      at = at ? at.map((v, i) => mix(v, stream[i], k)) : stream;
    }
    return at.map((v, i) => mix(v, goal[i], joined));
  }

  function drawFlower(f, now, dt) {
    // it arrives after the page itself, and comes in softly if it is late
    if (!f.loaded || (f.paint && !f.ready && !calm.matches)) return;
    f.fresh = Math.min(1, f.fresh + dt / .8);
    const t = f.t;
    let [x, y, w, turn, o] = whereabouts(f, t);
    o *= calm.matches ? 1 : soft(f.fresh);
    let scale = w / f.widest, bloom = 1, wetness = 1;

    if (f.grow) {
      const k = span(t, f.grow[0], Math.min(f.grow[0] + f.grow[1] * 1.3, WIDE + .05));
      if (k <= 0) { show(f.el, false); show(f.paint, false); return; }
      const g = 1 - (1 - soft(clamp(k * 1.25))) ** 1.6;   // in place before the paint is dry
      x += f.origin[0] * (1 - g);
      y += f.origin[1] * (1 - g);
      scale *= mix(.5, 1, g);
      turn += (f.origin[0] > 0 ? 26 : -26) * (1 - g);
      bloom = g;
      wetness = k;
      if (calm.matches) o *= k;
    }

    // ---- The bouquet flies off ----
    // All of it drifts up the way the page is scrolled, and the flowers break
    // away from it one after another, the upper ones first.
    const since = shown + (t - shown) * .3 - BOUQUET;
    if (since > 0) {
      const off = Math.max(0, since - f.leaves);
      y -= H * (.36 * since * since + 1.55 * off ** 2.3) * mix(.9, 1.25, f.depth);
      turn += (f.phase % 2 > 1 ? 20 : -20) * off * clamp(off * 3);
    }

    // ---- Alive ----
    let tiltX = 0, tiltY = 0, flutter = 0;
    if (!calm.matches) {
      const a = now / 1000;
      const live = (f.grow ? bloom : 1);
      const near = mix(.35, 1, f.depth) * live;
      // the breeze is one wave running over the page, so neighbours answer it
      // one after another; each has a slower breath of its own besides
      // …and now and then a gust, stronger than the rest
      const gust = 1 + .7 * Math.max(0, Math.sin(a * .37 - x / 1500)) ** 3;
      const breeze = Math.sin(a * 1.05 - x / 420 - y / 900) * (.7 + .3 * Math.sin(a * .31 + 1)) * gust;
      const breath = Math.sin(a * .74 + f.phase);
      // the scroll swings the flower like a weight on a stem
      f.push += ((pace * 1.6 - f.swing) * 15 - f.push * 3.1) * dt;
      f.swing += f.push * dt;

      // a flower close to the pointer leans away from it, as from a hand
      const dx = left + x * s - pointer.px, dy = y * s - pointer.py;
      const reachable = 330 * s, apart = Math.hypot(dx, dy) || 1;
      const touch = pointer.here * soft(clamp(1 - apart / reachable)) * live;
      // it answers the hand a moment late and comes back later still, the far
      // ones after the near ones
      const late = lag => 1 - Math.exp(-dt / lag);
      const look = late(mix(.85, .4, f.depth)), lean = late(touch > .05 ? .32 : .75);
      f.lookX += (pointer.x - f.lookX) * look;
      f.lookY += (pointer.y - f.lookY) * look;
      f.awayX += (dx / Math.max(apart, 60 * s) * touch - f.awayX) * lean;
      f.awayY += (dy / Math.max(apart, 60 * s) * touch - f.awayY) * lean;
      const { lookX, lookY, awayX, awayY } = f;

      x += (breeze * 13 + lookX * -56) * near + awayX * 34;
      y += (breath * 13 + lookY * -38 - f.swing * 48) * near + awayY * 34;
      turn += (breeze * 5 + f.swing * (f.phase % 2 > 1 ? 13 : -13)) * live + awayX * 9;
      tiltX = (breath * 15 + lookY * -20 + f.swing * 24) * live - awayY * 20;
      tiltY = (breeze * 21 + lookX * 24) * live + awayX * 20;
      flutter = Math.sin(a * 1.6 + f.phase * 1.3) * 1.6 * gust * live;   // the petals themselves
      scale *= 1 + Math.sin(a * .9 + f.phase * 1.7) * .024 * live;
    }

    const px = left + x * s, py = y * s;
    const reach = Math.hypot(...f.box) * scale / 2 + 20;
    const seen = o > .004 && py + reach > 0 && py - reach < vh && px + reach > 0 && px - reach < vw;
    // once painted it stays on its canvas: changing it for the picture would show
    const wetNow = f.paint && f.ready && !calm.matches;
    const el = wetNow ? f.paint : f.el;
    show(f.el, seen && !wetNow && wetness === 1);
    if (f.paint) show(f.paint, seen && wetNow);
    if (!seen) return;
    if (wetNow) brush(f, wetness);

    place(el, px - f.box[0] / 2, py - f.box[1] / 2,
      ` perspective(${(1100 * s).toFixed(0)}px) rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`
      + ` rotate(${turn.toFixed(3)}deg) skew(${flutter.toFixed(2)}deg, ${(-flutter * .6).toFixed(2)}deg) scale(${(f.flip ? -scale : scale).toFixed(4)}, ${scale.toFixed(4)})`);
    el.style.opacity = o.toFixed(3);
  }

  let shown = 0;                       // the moment the painting itself is at
  function draw(t, now, dt = 0) {
    shown = t;
    const y1 = tracks.first(t) * s, y2 = tracks.last(t) * s;
    show(first, y1 > -960 * s);
    place(first, left + 591 * s, y1);
    caption.style.opacity = 1 - span(t, 1.8, 2.25);
    show(last, y2 < vh);
    place(last, left + 682 * s, y2);
    // it comes out of the paper as it rises
    last.style.opacity = soft(clamp((vh - y2) / (vh * .42))).toFixed(3);

    // its neighbours come up after it, one a little behind the other
    sides.forEach((el, i) => {
      const near = melt(span(t, 5.95 + i * .15, END + .2 + i * .15));
      show(el, near > 0);
      el.style.opacity = (near * .4).toFixed(3);
      place(el, left + (i ? 1412 : 95.5) * s, (H / 2 + (i ? -250 : -243) + (1 - near) * 260) * s);
    });

    const ty = tracks.text(t);
    show(text, ty < vh && ty > -text.offsetHeight);
    place(text, 0, ty);
    // it waits for the slowest flower to clear the place
    text.style.opacity = soft(span(Math.min(t, ...FLOWERS.map(f => f.t)), 2.5, 2.95));
    const read = span(t, 3.1, 4.2) * (words.length + 6);
    words.forEach((w, i) => {
      const ink = +mix(.4, 1, clamp((read - i) / 6)).toFixed(2);
      if (ink !== w.ink) { w.ink = ink; w.el.style.color = `rgba(0, 0, 0, ${ink})`; }
    });

    FLOWERS.forEach(f => drawFlower(f, now, dt));
  }

  // The scroll is read, never taken over: wheel, touch, keys and the scrollbar
  // all work as on any page. Things just arrive a little after it.
  const wanted = () => clamp(-root.getBoundingClientRect().top / vh, 0, LENGTH);
  let main = 0, before = 0, raf = 0;
  let pace = 0;                        // how fast the page is moving, softened

  // Where the pointer is, -1…1 from the middle; it is followed slowly
  // (px, py: the same in pixels; here: 1 while it is over the page)
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, px: 0, py: 0, cx: 0, cy: 0, here: 0, over: 0 };
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    pointer.cx = e.clientX;
    pointer.cy = e.clientY;
    if (!pointer.over && pointer.here < .05) { pointer.px = pointer.cx; pointer.py = pointer.cy; }
    pointer.over = 1;
    pointer.tx = e.clientX / vw * 2 - 1;
    pointer.ty = e.clientY / vh * 2 - 1;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.tx = pointer.ty = pointer.over = 0; });

  function frame(now) {
    const dt = Math.min(.05, (now - before) / 1000);
    before = now;
    const goal = wanted();
    const follow = lag => (calm.matches ? 1 : 1 - Math.exp(-dt / lag));
    const was = main;
    main += (goal - main) * follow(.2);
    if (dt > 0) pace += (clamp((main - was) / dt / 1.6, -1, 1) - pace) * follow(.24);
    pointer.x += (pointer.tx - pointer.x) * follow(.35);
    pointer.y += (pointer.ty - pointer.y) * follow(.35);
    pointer.px += (pointer.cx - pointer.px) * follow(.2);
    pointer.py += (pointer.cy - pointer.py) * follow(.2);
    pointer.here += (pointer.over - pointer.here) * follow(.4);
    // on the way out the flowers answer at once, or they would hang over the portrait
    const brisk = mix(1, .45, soft(span(main, 4.7, 5.5)));
    FLOWERS.forEach(f => { f.t += (main - f.t) * follow(f.lag * brisk); });
    draw(main, now, dt);
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf) return;
    before = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  root.style.setProperty('--length', LENGTH + 1);
  measure();
  main = wanted();
  FLOWERS.forEach(f => { f.t = main; });
  draw(main, 0);

  // First the page and the painting, then the flowers, those of the painting
  // before the rest, and the neighbours at the very end of the scroll last.
  function fetchFlowers() {
    const coming = {};
    const load = src => coming[src] || (coming[src] = new Promise((yes, no) => {
      const img = new Image();
      img.onload = yes;
      img.onerror = no;
      img.src = src;
    }));
    const bring = f => {
      const src = 'images/ornament/' + f.img + '.webp';
      return load(src).then(() => { f.el.src = src; return f.el.decode(); }).then(() => {
        f.loaded = true;
        if (f.paint) prepare(f);
        draw(main, performance.now());
      }).catch(() => {});
    };
    Promise.all(FLOWERS.filter(f => f.grow).map(bring))
      .then(() => Promise.all(FLOWERS.filter(f => !f.grow).map(bring)))
      .then(() => sides.forEach(el => { el.src = el.dataset.src; }));
  }
  if (document.readyState === 'complete') fetchFlowers();
  else window.addEventListener('load', fetchFlowers);

  new ResizeObserver(() => { measure(); draw(main, performance.now()); }).observe(stage);
  if (document.fonts) document.fonts.ready.then(measure);
  // nothing moves while the page is out of sight
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(root);
})();
