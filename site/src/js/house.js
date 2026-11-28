/* ==========================================================================
   02 / ПРОЗРАЧНЫЙ ДОМ — лист с разрезом и спецификация слоёв.
   Задача модуля маленькая и вся про документ:
     1) один раз прорисовать лист «плоттером» (getTotalLength + stroke-dashoffset),
     2) переключать активный слой по наведению, фокусу с клавиатуры или клику.
   Никакого scroll-слушателя, rAF-цикла и sticky здесь нет: секция не участвует
   в прокрутке и не может её тормозить.
   Без JS остаётся статичный лист: весь разрез в полную силу, все выноски видны,
   список читается как обычная спецификация.
   ========================================================================== */

if (!window.TN || !window.TN.ready) return; /* без ядра остаёмся статичным листом */

TN.ready(function () {
  var section = document.getElementById('house');
  if (!section) return;

  var layers = TN.q('.house__lyr', section);
  var rows = TN.q('.house__row', section);
  var btns = TN.q('[data-house-go]', section);
  var figure = section.querySelector('.house__figure');
  if (!layers.length || !btns.length) return;

  var N = layers.length;
  var idx = -1;

  /* Длины контуров нужны до включения режима: CSS рисует их через stroke-dashoffset.
     Считаем один раз, пока лист ещё не показан. */
  TN.q('[data-draw]', section).forEach(function (el) {
    var len = 0;
    try { len = el.getTotalLength(); } catch (err) { len = 0; }
    if (len > 0) el.style.setProperty('--len', len.toFixed(1) + 'px');
  });

  section.classList.add('house--interactive');

  /* ---------------- переключение слоя ---------------- */
  function select(k) {
    if (k === idx || k < 0 || k >= N) return;
    idx = k;
    for (var j = 0; j < N; j++) {
      var on = j === k;
      layers[j].classList.toggle('is-on', on);
      if (rows[j]) rows[j].classList.toggle('is-on', on);
      if (btns[j]) btns[j].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  btns.forEach(function (btn, k) {
    /* наведение мыши — мгновенный предпросмотр слоя */
    btn.addEventListener('pointerenter', function () { select(k); });
    /* фокус с клавиатуры подсвечивает то же самое, что и мышь */
    btn.addEventListener('focus', function () { select(k); });
    /* клик/тап фиксирует выбор на тач-устройствах, где hover нет */
    btn.addEventListener('click', function () { select(k); });
  });

  select(0);

  /* ---------------- одноразовая прорисовка листа ---------------- */
  var drawn = false;
  function draw() {
    if (drawn) return;
    drawn = true;
    section.classList.add('house--drawn');
  }

  if (TN.reduce) {
    /* при reduced motion лист просто показан целиком, без прорисовки */
    draw();
    return;
  }

  if ('IntersectionObserver' in window && figure) {
    var io = new IntersectionObserver(function (entries) {
      for (var e = 0; e < entries.length; e++) {
        if (entries[e].isIntersecting) { draw(); io.disconnect(); break; }
      }
    }, { threshold: 0.1 });
    io.observe(figure);
  } else {
    draw();
  }
});
