/* Общие утилиты. Доступны всем модулям как window.TN.
   Склеивается в общий <script>, поэтому объявляем один раз через window.TN. */
window.TN = (function () {
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduce = !!(mq && mq.matches);

  function q(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn, { once: true });
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* появление блоков при скролле: .reveal -> .is-in */
  function reveal(sel, opts) {
    opts = opts || {};
    var els = typeof sel === 'string' ? q(sel) : [].concat(sel);
    if (!els.length) return;
    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: opts.rootMargin || '0px 0px -10% 0px', threshold: opts.threshold || 0.15 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* задержка появления детей: --i */
  function stagger(root, sel) {
    if (!root) return;
    q(sel || ':scope > *', root).forEach(function (el, i) {
      el.style.setProperty('--i', String(i));
    });
  }

  /* один rAF-цикл на все секции */
  var subs = [], ticking = false;
  function schedule() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(flush);
  }
  function flush() {
    ticking = false;
    var y = window.pageYOffset || document.documentElement.scrollTop;
    for (var i = 0; i < subs.length; i++) {
      try { subs[i](y); } catch (err) { /* одна секция не должна ломать остальные */ }
    }
  }
  function onScroll(cb) { subs.push(cb); schedule(); }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);

  /* наблюдение за появлением/уходом элемента */
  function onIntersect(sel, cb, opts) {
    var els = typeof sel === 'string' ? q(sel) : [].concat(sel);
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { cb(el, true); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { cb(e.target, e.isIntersecting); });
    }, opts || { threshold: 0.01 });
    els.forEach(function (el) { io.observe(el); });
  }

  /* 0..1 — насколько блок прошёл через вьюпорт */
  function progress(el) {
    var r = el.getBoundingClientRect();
    var h = window.innerHeight || 800;
    return clamp((h - r.top) / (h + r.height), 0, 1);
  }

  /* счётчик до числа */
  function countUp(el, to, opts) {
    opts = opts || {};
    var dur = opts.duration || 1100;
    var dec = opts.decimals || 0;
    var suffix = opts.suffix || '';
    var fmt = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    if (reduce) { el.textContent = fmt.format(to) + suffix; return; }
    var t0 = 0;
    function step(t) {
      if (!t0) t0 = t;
      var p = clamp((t - t0) / dur, 0, 1);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt.format(to * e).replace(/,0+$/, '') + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* Автоинициализация появлений: секциям не нужно вызывать reveal самим.
     Плюс страховка: если что-то пойдёт не так, через 3 с показываем всё. */
  ready(function () {
    reveal('.reveal');
    q('[data-stagger]').forEach(function (el) { stagger(el); });
    window.setTimeout(function () {
      q('.reveal:not(.is-in)').forEach(function (el) { el.classList.add('is-in'); });
    }, 3000);
  });

  return {
    reduce: reduce,
    q: q,
    ready: ready,
    clamp: clamp,
    lerp: lerp,
    reveal: reveal,
    stagger: stagger,
    onScroll: onScroll,
    onIntersect: onIntersect,
    progress: progress,
    countUp: countUp
  };
}());
