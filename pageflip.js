// The sound a page makes when you move between pages of the site.
//
// By default it is a brush on canvas: one of three recorded strokes
// (sounds/brush.wav). The other sounds are built in
// the browser out of noise and filters. Which one the site uses is set in
// settings.js — choose it on sound.html, not here.
(() => {
  'use strict';

  const quiet = window.matchMedia('(prefers-reduced-motion: reduce)');

  const muted = () => window.SITE_SOUND === 'off';

  let ctx = null;
  function audio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // ---- the brush -------------------------------------------------------

  // Where the three strokes lie in the recording, in seconds.
  const STROKES = [[0.25, 0.70], [1.07, 0.82], [2.01, 0.86]];
  const STROKE_LENGTH = 0.5;      // played a little faster, and faded by then
  let brushSound = null;
  let lastStroke = -1;

  // Fetched ahead of the first click, or the first page would turn in silence.
  function loadBrush() {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!Offline || brushSound) return;
    fetch('sounds/brush.wav')
      .then(r => r.arrayBuffer())
      .then(data => new Offline(1, 1, 44100).decodeAudioData(data))
      .then(buffer => { brushSound = buffer; })
      .catch(() => { /* no sound, then */ });
  }

  // ---- the raw material ------------------------------------------------

  // Noise with the edges rounded off: each sample is dragged towards the one
  // before it, which turns hiss into rustle. smooth 0 = raw hiss, 0.9 = a low
  // rumble. The tail thins out — paper settling rather than stopping dead.
  function noise(ac, length, smooth, fade) {
    const frames = Math.max(1, Math.ceil(ac.sampleRate * length));
    const buffer = ac.createBuffer(1, frames, ac.sampleRate);
    const data = buffer.getChannelData(0);
    const lift = 1 / (1 - smooth);        // keep the level even across smooth
    let last = 0;
    for (let i = 0; i < frames; i++) {
      last = last * smooth + (Math.random() * 2 - 1) * (1 - smooth);
      data[i] = last * lift * 0.5 * (1 - i / frames) ** fade;
    }
    return buffer;
  }

  // One stroke of sound: noise under a filter that slides downwards, with a
  // gain envelope. attack is a share of its length — a long one has no click.
  function stroke(ac, at, o) {
    const src = ac.createBufferSource();
    src.buffer = noise(ac, o.length, o.smooth, o.fade);

    const band = ac.createBiquadFilter();
    band.type = o.type || 'lowpass';
    band.Q.value = o.q || 0.5;
    band.frequency.setValueAtTime(o.from, at);
    band.frequency.exponentialRampToValueAtTime(o.to, at + o.length);

    const floor = ac.createBiquadFilter();
    floor.type = 'highpass';
    floor.frequency.value = o.floor || 140;
    floor.Q.value = 0.5;

    const vol = ac.createGain();
    vol.gain.setValueAtTime(0.0001, at);
    vol.gain.linearRampToValueAtTime(o.gain, at + o.length * (o.attack == null ? 0.2 : o.attack));
    vol.gain.exponentialRampToValueAtTime(0.0001, at + o.length);

    src.connect(band).connect(floor).connect(vol).connect(ac.destination);
    src.start(at);
    src.stop(at + o.length + 0.05);
  }

  // ---- the sounds -------------------------------------------------

  const RECIPES = {
    // A stroke of the brush, never the same one twice in a row.
    brush(ac, now) {
      if (!brushSound) return;
      let n = Math.floor(Math.random() * STROKES.length);
      if (n === lastStroke) n = (n + 1) % STROKES.length;
      lastStroke = n;
      const [from, length] = STROKES[n];
      const src = ac.createBufferSource();
      src.buffer = brushSound;
      src.playbackRate.value = length / STROKE_LENGTH * 0.9;
      const vol = ac.createGain();
      vol.gain.setValueAtTime(1, now);
      vol.gain.setValueAtTime(1, now + STROKE_LENGTH * 0.6);
      vol.gain.linearRampToValueAtTime(0, now + STROKE_LENGTH);
      src.connect(vol).connect(ac.destination);
      src.start(now, from, length);
    },

    // Paper crushed in the hand: a scatter of small crackles, each a
    // different pitch and loudness, thinning out as the sheet gives in.
    crumple(ac, now) {
      const grains = 22;
      for (let i = 0; i < grains; i++) {
        const t = (i / grains) ** 0.8 * 0.5;        // dense at the start
        const ease = 1 - i / grains;
        stroke(ac, now + t + Math.random() * 0.02, {
          length: 0.02 + Math.random() * 0.05,
          smooth: 0.55 + Math.random() * 0.2,
          fade: 1.2,
          type: 'bandpass',
          q: 1.1,
          from: 900 + Math.random() * 1900,
          to: 600 + Math.random() * 700,
          floor: 260,
          gain: (0.045 + Math.random() * 0.085) * (0.45 + ease * 0.55),
          attack: 0.12
        });
      }
    },

    // A thick glossy page lifting and falling back.
    glossy(ac, now) {
      stroke(ac, now, { length: 0.4, smooth: 0.72, fade: 1.4, from: 2800, to: 760, gain: 0.05, attack: 0.22 });
      stroke(ac, now + 0.15, { length: 0.32, smooth: 0.72, fade: 1.4, from: 1700, to: 520, gain: 0.03, attack: 0.22 });
    },

    // The same page, heard across the room rather than at the ear.
    soft(ac, now) {
      stroke(ac, now, { length: 0.42, smooth: 0.86, fade: 1.4, from: 1500, to: 420, gain: 0.042, attack: 0.3 });
      stroke(ac, now + 0.16, { length: 0.34, smooth: 0.86, fade: 1.4, from: 900, to: 320, gain: 0.024, attack: 0.3 });
    },

    // One quick sweep — thin paper, turned fast.
    swish(ac, now) {
      stroke(ac, now, { length: 0.22, smooth: 0.45, fade: 2, type: 'bandpass', q: 0.8,
        from: 3600, to: 900, floor: 300, gain: 0.05, attack: 0.1 });
    }
  };

  const NAMES = Object.keys(RECIPES);

  const chosen = () => (RECIPES[window.SITE_SOUND] ? window.SITE_SOUND : 'brush');

  // name is passed only by the sound page, to audition one
  function play(name) {
    if (!name && (muted() || quiet.matches)) return;
    const ac = audio();
    if (!ac) return;
    (RECIPES[name] || RECIPES[chosen()])(ac, ac.currentTime + 0.01);
  }

  // Leaving for another page of the site. A page takes its sound with it when
  // it goes, so the content fades out first and the stroke is heard whole.
  const LEAVE_MS = 420;
  // back / forward can bring this very page back, faded as it was left
  window.addEventListener('pageshow', () => document.documentElement.classList.remove('is-leaving-page'));
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    const url = new URL(a.getAttribute('href'), location.href);
    if (url.origin !== location.origin) return;
    if (!/\.html?$/.test(url.pathname) && url.pathname !== location.pathname) return;
    // same page, just a jump to an anchor — no page is being turned
    if (url.pathname === location.pathname && url.hash) return;
    play();
    if (muted() || quiet.matches) return;
    e.preventDefault();
    document.documentElement.classList.add('is-leaving-page');
    setTimeout(() => { location.href = url.href; }, LEAVE_MS);
  });

  if (!quiet.matches) loadBrush();

  window.PageFlip = { play, names: NAMES, chosen };
})();
