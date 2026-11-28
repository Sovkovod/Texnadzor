/* hero-plate · параллакс дома за указателем + пауза «осмотра».
   Просвет частей, штриховка, контрольные точки и выноски — на CSS. */

var houseFig = document.querySelector('[data-house]');
if (houseFig) {
  var mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var mqFine = window.matchMedia('(pointer: fine)');

  if (mqFine.matches && !mqReduce.matches) {
    var hTx = 0, hTy = 0, hCx = 0, hCy = 0, hRaf = 0;

    var houseFrame = function () {
      hCx += (hTx - hCx) * 0.09;
      hCy += (hTy - hCy) * 0.09;
      houseFig.style.setProperty('--mx', hCx.toFixed(3));
      houseFig.style.setProperty('--my', hCy.toFixed(3));
      hRaf = (Math.abs(hTx - hCx) > 0.002 || Math.abs(hTy - hCy) > 0.002)
        ? requestAnimationFrame(houseFrame) : 0;
    };
    var houseKick = function () { if (!hRaf) hRaf = requestAnimationFrame(houseFrame); };

    houseFig.addEventListener('pointermove', function (e) {
      var r = houseFig.getBoundingClientRect();
      hTx = Math.max(-1, Math.min(1, ((e.clientX - r.left) / (r.width || 1)) * 2 - 1));
      hTy = Math.max(-1, Math.min(1, ((e.clientY - r.top) / (r.height || 1)) * 2 - 1));
      houseKick();
    }, { passive: true });

    houseFig.addEventListener('pointerleave', function () {
      hTx = 0; hTy = 0; houseKick();
    }, { passive: true });
  }

  /* «осмотр» не крутится, когда блок вне экрана или вкладка скрыта */
  var sweepEl = houseFig.querySelector('.house__sweep');
  if (sweepEl && !mqReduce.matches) {
    var sweepInView = true;
    var sweepHidden = document.hidden;
    var sweepSync = function () {
      sweepEl.classList.toggle('is-paused', !sweepInView || sweepHidden);
    };

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        sweepInView = entries[0].isIntersecting;
        sweepSync();
      }, { threshold: 0 }).observe(houseFig);
    }
    document.addEventListener('visibilitychange', function () {
      sweepHidden = document.hidden;
      sweepSync();
    });
    sweepSync();
  }
}
