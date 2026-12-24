// One text softly takes the place of another.
//
// A wide, blurred edge travels down the block: above it the new text is
// already there, below it the old one still is. There is no moment when the
// place is empty. Used by the side texts of Portrait and the tabs of About.
//
// SoftSwap(stack, panel) — stack holds the panels, one of them .is-active.
// Asked again while it is moving, it finishes first and then goes to the
// latest panel asked for, so a fast scroll never makes the text flicker.
(() => {
  'use strict';

  const DURATION = 1300;
  const SOFT = 150;       // how wide the blurred edge is, px
  const LEAD = 80;        // the old text goes a touch before the new one comes
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = new WeakMap();
  const ease = v => (1 - Math.cos(Math.PI * v)) / 2;

  function mask(el, value) {
    el.style.webkitMaskImage = value;
    el.style.maskImage = value;
  }

  window.SoftSwap = function swap(stack, to, opts = {}) {
    let s = state.get(stack);
    if (!s) state.set(stack, s = { busy: false, next: null });
    if (s.busy) { s.next = [to, opts]; return; }

    const from = Array.from(stack.children).find(p => p.classList.contains('is-active'));
    if (from === to) return;
    if (opts.before) opts.before(from);
    if (from) from.classList.remove('is-active');
    to.classList.add('is-active');
    if (!from || calm.matches || opts.instant) { if (from) from.style.top = ''; return; }

    from.classList.add('is-leaving');
    const reach = Math.min(Math.max(from.offsetHeight, to.offsetHeight), window.innerHeight);
    s.busy = true;
    let began = null;

    function paint(k) {
      const y = -LEAD + (reach + SOFT + LEAD) * ease(k);
      mask(to, `linear-gradient(to bottom, #000 ${y - SOFT}px, transparent ${y}px)`);
      mask(from, `linear-gradient(to bottom, transparent ${y - SOFT + LEAD}px, #000 ${y + LEAD}px)`);
    }
    function frame(now) {
      if (began === null) began = now;
      const k = Math.min(1, (now - began) / DURATION);
      if (k < 1) { paint(k); requestAnimationFrame(frame); return; }
      mask(to, '');
      mask(from, '');
      from.classList.remove('is-leaving');
      from.style.top = '';
      s.busy = false;
      const next = s.next;
      s.next = null;
      if (next) swap(stack, ...next);
    }
    paint(0);
    requestAnimationFrame(frame);
  };
})();
