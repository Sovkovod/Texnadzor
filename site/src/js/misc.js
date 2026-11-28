/* misc.js — интерактив секций 08–11: аккордеон FAQ и мягкое появление строк.
   Владелец: trust-blocks. Ничего не ломает без JS: все ответы раскрыты в разметке,
   класс .acc--js (его ставит этот файл) включает режим «один открытый». */

window.TN.ready(function () {
  var TN = window.TN;
  var q = TN.q;

  /* ==================================================================
     1. FAQ-аккордеон
     Разметка: button[aria-expanded][aria-controls] + div[role=region].
     Без .acc--js все панели раскрыты (см. trust.css).
     ================================================================== */
  q('[data-acc]').forEach(function (root) {
    var recs = [];
    q('.faq__item', root).forEach(function (item) {
      var btn = item.querySelector('.faq__q');
      var panel = item.querySelector('.faq__a');
      if (btn && panel) recs.push({ item: item, btn: btn, panel: panel, open: true });
    });
    if (!recs.length) return;

    function setOpen(rec, open) {
      rec.open = open;
      rec.btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      rec.item.classList.toggle('is-open', open);
      rec.panel.classList.toggle('is-open', open);
    }
    function openOnly(rec) {
      recs.forEach(function (r) { if (r !== rec) setOpen(r, false); });
      setOpen(rec, true);
    }
    /* глубокая ссылка: #faq-a-5 открывает свой пункт */
    function openByHash() {
      var id = (window.location.hash || '').replace(/^#/, '');
      if (!id) return false;
      var target = document.getElementById(id);
      if (!target) return false;
      for (var i = 0; i < recs.length; i++) {
        if (recs[i].panel === target || recs[i].panel.contains(target)) {
          openOnly(recs[i]);
          return true;
        }
      }
      return false;
    }

    /* включаем режим аккордеона без анимации первого схлопывания */
    root.classList.add('acc--js', 'acc--instant');
    recs.forEach(function (rec) { setOpen(rec, false); });
    if (!openByHash()) openOnly(recs[0]);
    /* пересчёт без transition — затем снимаем блокировку анимации */
    void root.offsetHeight;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.remove('acc--instant'); });
    });

    recs.forEach(function (rec) {
      rec.btn.addEventListener('click', function () {
        if (rec.open) setOpen(rec, false);
        else openOnly(rec);
      });
    });

    /* клавиатура: стрелки/Home/End переводят фокус между вопросами */
    root.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k !== 'ArrowDown' && k !== 'ArrowUp' && k !== 'Home' && k !== 'End') return;
      var cur = -1, i;
      for (i = 0; i < recs.length; i++) {
        if (recs[i].btn === document.activeElement) { cur = i; break; }
      }
      if (cur < 0) return;
      e.preventDefault();
      if (k === 'Home') i = 0;
      else if (k === 'End') i = recs.length - 1;
      else i = (cur + (k === 'ArrowDown' ? 1 : -1) + recs.length) % recs.length;
      recs[i].btn.focus();
    });

    window.addEventListener('hashchange', openByHash);
  });

  /* ==================================================================
     2. Появление строк при скролле (data-rv)
     Класс .reveal добавляет JS — без JS контент просто виден сразу.
     ================================================================== */
  var rv = q('[data-rv]');
  if (rv.length) {
    rv.forEach(function (el) {
      var i = 0;
      var sib = el.parentNode ? el.parentNode.firstElementChild : null;
      while (sib && sib !== el) {
        if (sib.hasAttribute('data-rv')) i++;
        sib = sib.nextElementSibling;
      }
      el.style.setProperty('--i', String(i));
      el.classList.add('reveal');
    });
    TN.reveal(rv);
  }
});
