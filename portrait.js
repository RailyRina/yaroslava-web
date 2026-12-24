// Portrait: the works of the gallery, one at a time.
//
// The page is built from gallery-layout.json, the same file the grid uses, so
// a work added or described in the studio appears here by itself. stage.js
// then runs the scrolling and the side texts.
//
// portrait.html#work-g3 opens on that work — the address every picture in
// the gallery carries.
(async () => {
  'use strict';

  const stageEl = document.getElementById('stage');
  if (!stageEl) return;
  const esc = v => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let works = [];
  try {
    works = (await (await fetch('gallery-layout.json', { cache: 'no-store' })).json()).works;
  } catch { return; }

  stageEl.querySelector('.works').innerHTML = works.map((work, i) => {
    const price = (work.price || '').trim();
    return (i ? '<div class="divider' + (i % 2 ? '' : ' small') + '" aria-hidden="true">'
        + '<img src="images/tulip.png" alt=""></div>' : '')
      + '<article class="work" id="work-' + esc(work.id) + '">'
      + '<figure class="work-image"><span class="work-media">'
      + '<img src="' + esc(work.src) + '" alt="' + esc(work.alt) + '"></span></figure>'
      + '<div class="work-meta">'
      + '<p class="work-title">' + esc(work.title) + '</p>'
      + '<p class="work-medium">' + esc(work.medium) + '</p>'
      + '</div>'
      + '<div class="work-text">'
      + (work.text ? '<p>' + esc(work.text) + '</p>' : '')
      + (price ? '<p class="work-price">' + esc(price) + '</p>' : '')
      + '<a class="work-status" href="about.html#contacts">' + (work.sale === false ? 'Sold' : 'Available') + '</a>'
      + '</div>'
      + '</article>';
  }).join('');

  const stage = window.Stage && window.Stage.init(stageEl);

  function goToHash() {
    const at = works.findIndex(w => '#work-' + w.id === decodeURIComponent(location.hash));
    if (at < 0) return;
    if (stage && matchMedia('(min-width: 901px)').matches) stage.goTo(at);
    else {
      // on a phone the pictures above take their height only once loaded
      const work = document.getElementById('work-' + works[at].id);
      const above = Array.from(stageEl.querySelectorAll('.work-media img')).slice(0, at);
      Promise.all(above.map(img => img.decode().catch(() => {}))).then(() => work.scrollIntoView());
    }
  }
  requestAnimationFrame(goToHash);
  window.addEventListener('hashchange', goToHash);
})();
