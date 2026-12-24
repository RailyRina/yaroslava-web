// The list view: three columns, and only the middle one scrolls.
//
// The side columns stand still and show the work nearest the middle of the
// screen; one text softly replaces another (swap.js). The
// paintings scale a little with their distance from the centre, and the
// tulips between them drift a little against the scroll.
//
// portrait.js builds the works from the layout and calls Stage.init(element).
(() => {
  'use strict';

  const desktop = window.matchMedia('(min-width: 901px)');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function init(stage) {
    if (!stage || stage.dataset.stageReady === '1') return null;
    stage.dataset.stageReady = '1';

    const scroller = stage.querySelector('.stage-scroll');
    const works = Array.from(stage.querySelectorAll('.work'));
    const images = works.map(w => w.querySelector('.work-image'));
    const dividers = Array.from(stage.querySelectorAll('.divider'));
    const metaStack = stage.querySelector('.stage-left .side-stack');
    const textStack = stage.querySelector('.stage-right .side-stack');
    if (!scroller || !works.length || !metaStack || !textStack) return null;

    // The stage only drives the page while it is the view on screen.
    const live = () => !stage.hidden && desktop.matches && stage.dataset.view === 'list';

    // ---- Side panels: cloned from the works' own meta/text ----
    works.forEach((work, i) => {
      const meta = work.querySelector('.work-meta').cloneNode(true);
      const text = work.querySelector('.work-text').cloneNode(true);
      meta.dataset.index = text.dataset.index = i;
      metaStack.appendChild(meta);
      textStack.appendChild(text);
    });

    let active = -1;
    function setActive(i) {
      if (i === active) return;
      active = i;
      [metaStack, textStack].forEach(stack => window.SoftSwap(stack, stack.children[i]));
    }

    // ---- Per-frame update: active work + proximity effects ----
    function update() {
      if (!live()) {
        images.forEach(img => img.style.removeProperty('--t'));
        dividers.forEach(d => d.style.removeProperty('--p'));
        return;
      }
      const box = scroller.getBoundingClientRect();
      const mid = box.top + box.height / 2;
      let best = 0, bestDist = Infinity;
      images.forEach((img, i) => {
        const r = img.getBoundingClientRect();
        const dist = Math.abs((r.top + r.bottom) / 2 - mid);
        if (dist < bestDist) { bestDist = dist; best = i; }
        // 0 at the centre → 1 when a full image-height away
        const t = reduceMotion.matches ? 0 : Math.min(dist / (r.height * 0.9), 1);
        img.style.setProperty('--t', t.toFixed(3));
      });

      // The tulips lag behind the paintings by a few pixels — just enough to
      // read as depth, alternating so neighbouring ones never move in step.
      dividers.forEach((d, i) => {
        if (reduceMotion.matches) { d.style.setProperty('--p', 0); return; }
        const r = d.getBoundingClientRect();
        const rel = ((r.top + r.bottom) / 2 - mid) / (box.height || 1);
        const depth = i % 2 ? 15 : 10;
        d.style.setProperty('--p', (-Math.max(-1.2, Math.min(1.2, rel)) * depth).toFixed(2));
      });

      setActive(best);
    }

    // ---- Eased scrolling ----
    let target = scroller.scrollTop;
    let current = target;
    let raf = null;
    const maxScroll = () => scroller.scrollHeight - scroller.clientHeight;

    function tick() {
      current += (target - current) * 0.085;
      if (Math.abs(target - current) < 0.5) { current = target; raf = null; }
      else raf = requestAnimationFrame(tick);
      scroller.scrollTop = current;
      update();
    }
    function scrollBy(delta) {
      target = Math.max(0, Math.min(maxScroll(), target + delta));
      if (!raf) raf = requestAnimationFrame(tick);
    }

    window.addEventListener('wheel', e => {
      if (!live()) return;
      e.preventDefault();
      if (reduceMotion.matches) { scroller.scrollTop += e.deltaY; update(); return; }
      scrollBy(e.deltaY);
    }, { passive: false });

    // Keyboard: arrows / page keys / space
    window.addEventListener('keydown', e => {
      if (!live() || e.target.closest('input, textarea, button, a')) return;
      const step = {
        ArrowDown: 80, ArrowUp: -80,
        PageDown: scroller.clientHeight * 0.8, PageUp: -scroller.clientHeight * 0.8,
        ' ': scroller.clientHeight * 0.8
      }[e.key];
      if (step === undefined) return;
      e.preventDefault();
      scrollBy(step);
    });

    // Native scrolling (touchpad drag, scrollbar, touch) keeps everything in sync
    scroller.addEventListener('scroll', () => {
      if (!raf) { target = current = scroller.scrollTop; update(); }
    }, { passive: true });
    window.addEventListener('resize', update);

    // Reveal
    requestAnimationFrame(() => {
      stage.classList.add('is-ready');
      setActive(0);
      update();
    });

    // What the host page can ask for afterwards
    return {
      update,
      // Put a work in the middle of the screen without any easing
      goTo(index) {
        const img = images[index];
        if (!img) return;
        const box = scroller.getBoundingClientRect();
        const r = img.getBoundingClientRect();
        const delta = (r.top + r.bottom) / 2 - (box.top + box.height / 2);
        scroller.scrollTop = target = current = scroller.scrollTop + delta;
        update();
      }
    };
  }

  window.Stage = { init };
})();
