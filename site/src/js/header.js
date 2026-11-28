/* Поведение шапки и первого экрана.
   Всё через window.TN (см. _core.js). Файл склеивается в общий IIFE. */
var TN = window.TN;

TN.ready(function () {
  var root = document.documentElement;
  root.classList.add('js');

  /* ================= 1. ШАПКА: состояние при скролле =================
     Прозрачная над тёмным первым экраном; после 24px — фон --ink,
     hairline-линия и меньшая высота (класс .is-scrolled). */
  var hdr = document.querySelector('[data-hdr]');
  if (hdr) {
    var wasScrolled = null;
    TN.onScroll(function (y) {
      var on = y > 24;
      if (on === wasScrolled) return;
      wasScrolled = on;
      hdr.classList.toggle('is-scrolled', on);
    });
  }

  /* ================= 2. МОБИЛЬНОЕ МЕНЮ ================= */
  var burger = document.querySelector('[data-burger]');
  var menu = document.querySelector('[data-menu]');
  var isOpen = false;
  var lastFocus = null;

  function focusables() {
    if (!menu) return [];
    var list = TN.q('a[href], button:not([disabled])', menu);
    if (burger) list.unshift(burger);
    return list.filter(function (el) {
      return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    });
  }

  function setMenu(open) {
    if (!menu || !burger) return;
    isOpen = open;
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    document.body.classList.toggle('is-locked', open);

    if (open) {
      lastFocus = document.activeElement;
      var first = menu.querySelector('a[href]');
      if (first) first.focus({ preventScroll: true });
    } else {
      var back = (lastFocus && lastFocus !== document.body && typeof lastFocus.focus === 'function')
        ? lastFocus
        : burger;
      back.focus({ preventScroll: true });
      lastFocus = null;
    }
  }

  if (burger && menu) {
    burger.addEventListener('click', function () {
      setMenu(!isOpen);
    });

    /* клик по пункту — закрыть (переход по якорю остаётся) */
    TN.q('a[href]', menu).forEach(function (link) {
      link.addEventListener('click', function () {
        if (isOpen) setMenu(false);
      });
    });

    /* Esc — закрыть и вернуть фокус на бургер */
    document.addEventListener('keydown', function (e) {
      if (!isOpen) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        setMenu(false);
      }
    });

    /* Tab внутри открытого меню не уходит на страницу под ним */
    menu.addEventListener('keydown', function (e) {
      if (!isOpen || e.key !== 'Tab') return;
      var f = focusables();
      if (!f.length) return;
      var first = f[0];
      var last = f[f.length - 1];
      if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus({ preventScroll: true });
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus({ preventScroll: true });
      }
    });

    /* сброс при возврате на десктоп */
    var mqWide = window.matchMedia ? window.matchMedia('(min-width: 900px)') : null;
    function onWide(e) {
      if (e.matches && isOpen) setMenu(false);
    }
    if (mqWide) {
      if (mqWide.addEventListener) mqWide.addEventListener('change', onWide);
      else if (mqWide.addListener) mqWide.addListener(onWide);
    }
  }

  /* ================= 3. ПОЯВЛЕНИЕ БЛОКОВ ПЕРВОГО ЭКРАНА ================= */
  var hero = document.querySelector('.hero');
  if (hero) {
    TN.reveal('.hero .reveal');
    /* prefers-reduced-motion: гасим самоотрисовку чертежа и маску заголовка
       (CSS делает то же через @media, здесь — страховка по TN.reduce) */
    if (TN.reduce) hero.classList.add('is-static');
  }

  /* ================= 4. СЧЁТЧИКИ СТАТИСТИКИ =================
     Числа считаются при появлении полосы; при TN.reduce — сразу финал. */
  var stats = document.querySelector('.hero__stats');
  if (stats) {
    var done = false;
    TN.onIntersect(stats, function (el, visible) {
      if (!visible || done) return;
      done = true;
      TN.q('[data-count]', el).forEach(function (n, i) {
        var to = parseFloat(n.getAttribute('data-count'));
        var dur = parseFloat(n.getAttribute('data-dur'));
        if (isNaN(to)) return;
        window.setTimeout(function () {
          TN.countUp(n, to, { duration: isNaN(dur) ? 1100 : dur });
        }, i * 90);
      });
    }, { threshold: 0.2 });
  }
});
