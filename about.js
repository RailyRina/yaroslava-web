// About: the photograph and the tabs stand still, the text changes.
//
// One text softly replaces another, as beside the portraits (swap.js). A tab
// has an address — about.html#contacts opens Contacts — which is what the
// "Available" links under the works use.
(() => {
  'use strict';

  const tabs = Array.from(document.querySelectorAll('.tabs [role="tab"]'));
  const scroller = document.getElementById('about-scroll');
  if (!tabs.length || !scroller) return;
  const stack = scroller.querySelector('.tab-stack');
  const panelOf = tab => document.getElementById(tab.getAttribute('aria-controls'));

  let current = tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0];

  function open(tab, animate) {
    if (!tab || tab === current) return;
    current = tab;
    tabs.forEach(t => {
      t.setAttribute('aria-selected', String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
    });

    window.SoftSwap(stack, panelOf(tab), {
      instant: !animate,
      // a text left half-way down must not leap as the new one starts at its top
      before(from) {
        if (from) from.style.top = -scroller.scrollTop + 'px';
        scroller.scrollTop = 0;
      }
    });
  }

  const byHash = () => tabs.find(t => '#' + t.dataset.tab === location.hash);

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      open(tab, true);
      history.replaceState(null, '', '#' + tab.dataset.tab);
    });
    tab.addEventListener('keydown', e => {
      const to = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowLeft: (i - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1
      }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      tabs[to].focus();
      tabs[to].click();
    });
  });

  window.addEventListener('hashchange', () => open(byHash(), true));
  open(byHash(), false);
})();
