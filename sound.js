// The sound page: listen to each page-turn sound and keep one.
//
// The choice is written into settings.js, so it holds for everybody who
// opens the site — not only for this browser. That needs the studio server
// to be running; without it the page can only play the sounds, and says so.
(() => {
  'use strict';

  const SOUNDS = [
    { id: 'brush',   name: 'Мазок кисти', about: 'Мягкий мазок кистью по холсту, каждый раз немного другой.' },
    { id: 'crumple', name: 'Мнущаяся бумага', about: 'Лист сминают в руке: много мелких потрескиваний, затихающих к концу.' },
    { id: 'glossy',  name: 'Глянцевая страница', about: 'Толстая страница журнала поднимается и опускается обратно.' },
    { id: 'soft',    name: 'Приглушённая', about: 'Та же страница, но слышная будто из другого конца комнаты.' },
    { id: 'swish',   name: 'Быстрый взмах', about: 'Один короткий росчерк — тонкая бумага, перевёрнутая рывком.' },
    { id: 'off',     name: 'Без звука', about: 'Переходы между страницами молчат.' }
  ];
  const list = document.getElementById('sound-list');
  const note = document.getElementById('sound-note');
  if (!list) return;

  const current = () => (window.SITE_SOUND === 'off' ? 'off' : window.PageFlip.chosen());

  function say(text, bad) {
    note.textContent = text;
    note.classList.toggle('is-bad', !!bad);
  }

  function draw() {
    const now = current();
    list.innerHTML = '';
    SOUNDS.forEach(s => {
      const li = document.createElement('li');
      li.className = 'sound-item' + (s.id === now ? ' is-current' : '');
      li.innerHTML =
        '<div class="sound-text"><p class="sound-name"></p><p class="sound-about"></p></div>'
        + '<div class="sound-actions">'
        + (s.id === 'off' ? '' : '<button type="button" data-play>Послушать</button>')
        + '<button type="button" data-keep>' + (s.id === now ? 'Сейчас стоит' : 'Оставить') + '</button>'
        + '</div>';
      li.querySelector('.sound-name').textContent = s.name;
      li.querySelector('.sound-about').textContent = s.about;
      const playBtn = li.querySelector('[data-play]');
      if (playBtn) playBtn.addEventListener('click', () => window.PageFlip.play(s.id));
      const keep = li.querySelector('[data-keep]');
      keep.disabled = s.id === now;
      keep.addEventListener('click', () => choose(s.id));
      list.appendChild(li);
    });
  }

  async function choose(id) {
    if (id !== 'off') window.PageFlip.play(id);
    say('Сохраняю…');

    try {
      const res = await (window.siteFetch || fetch)('/api/sound', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sound: id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'сервер отказал');
      window.SITE_SOUND = id;
      draw();
      say(window.SITE_ON_GITHUB ? 'Готово — на сайте звук сменится через несколько минут.' : 'Готово — этот звук теперь у всех, кто откроет сайт.');
    } catch (e) {
      if (window.SITE_ON_GITHUB) say('Не сохранилось: ' + e.message, true);
      else say('Не сохранилось: студия не запущена. Запустите её (studio.cmd) '
        + 'и нажмите «Оставить» ещё раз. (' + e.message + ')', true);
    }
  }

  draw();
  say('');
})();
