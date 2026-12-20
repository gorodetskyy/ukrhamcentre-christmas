/* ==========================================================================
   Ukrainian HAM (Cambridge, UK) - Christmas Edition Effects
   Background-layered falling snowflakes sitting strictly ONE layer above each
   band's background color (z-index: 0) and BEHIND all text, cards, and media
   (z-index: 2). Adapts contrast automatically for white, paper, and dark ink.
   ========================================================================== */

(function () {
  'use strict';

  function initChristmasSnow() {
    var bands = Array.prototype.slice.call(
      document.querySelectorAll('.hero, .page-hero, .band, .site-footer')
    );
    if (!bands.length) return;

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var layers = bands.map(function (el) {
      var canvas = document.createElement('canvas');
      canvas.className = 'xmas-snow-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      el.insertBefore(canvas, el.firstChild);

      var isDark = el.classList.contains('band--dark') || el.classList.contains('site-footer');
      return {
        el: el,
        canvas: canvas,
        ctx: canvas.getContext('2d'),
        isDark: isDark,
        width: 0,
        height: 0,
        top: 0
      };
    });

    var viewW = window.innerWidth || 1280;
    var docH = Math.max(document.documentElement.scrollHeight, window.innerHeight || 900);

    function createFlakes() {
      var areaFactor = Math.max(1, (viewW * docH) / (1280 * 2400));
      var count = Math.min(180, Math.max(58, Math.round(78 * areaFactor)));
      var arr = [];
      for (var i = 0; i < count; i++) {
        var radius = 2.0 + Math.random() * 4.2;
        var isCrystal = radius >= 4.0 && Math.random() < 0.45;
        arr.push({
          x: Math.random() * viewW,
          y: Math.random() * docH,
          r: radius,
          vy: 16 + Math.random() * 24,
          swayAmp: 10 + Math.random() * 22,
          swaySpeed: 0.35 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI,
          rotSpeed: (Math.random() - 0.5) * 0.45,
          alpha: 0.34 + Math.random() * 0.42,
          crystal: isCrystal
        });
      }
      return arr;
    }

    var flakes = createFlakes();

    function syncGeometry() {
      viewW = window.innerWidth || 1280;
      docH = Math.max(document.documentElement.scrollHeight, window.innerHeight || 900);
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      var scrollY = window.scrollY || window.pageYOffset || 0;
      layers.forEach(function (layer) {
        var rect = layer.el.getBoundingClientRect();
        var w = Math.max(1, Math.round(rect.width));
        var h = Math.max(1, Math.round(rect.height));
        layer.top = rect.top + scrollY;
        if (layer.width !== w || layer.height !== h) {
          layer.width = w;
          layer.height = h;
          layer.canvas.width = Math.round(w * dpr);
          layer.canvas.height = Math.round(h * dpr);
        }
      });
    }

    function drawCrystal(ctx, x, y, r, rot, strokeStyle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = Math.max(0.9, r * 0.19);
      ctx.lineCap = 'round';

      for (var arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();

        var b = r * 0.56;
        var t = r * 0.28;
        ctx.beginPath();
        ctx.moveTo(b, 0);
        ctx.lineTo(b + t, -t);
        ctx.moveTo(b, 0);
        ctx.lineTo(b + t, t);
        ctx.moveTo(-b, 0);
        ctx.lineTo(-b - t, -t);
        ctx.moveTo(-b, 0);
        ctx.lineTo(-b - t, t);
        ctx.stroke();

        ctx.rotate(Math.PI / 3);
      }
      ctx.restore();
    }

    function renderFrame(elapsedSec) {
      var scrollY = window.scrollY || window.pageYOffset || 0;
      var viewTop = scrollY - 120;
      var viewBottom = scrollY + (window.innerHeight || 900) + 120;

      for (var i = 0; i < layers.length; i++) {
        var layer = layers[i];
        var bandTop = layer.top;
        var bandBottom = bandTop + layer.height;
        if (bandBottom < viewTop || bandTop > viewBottom) continue;

        var ctx = layer.ctx;
        if (!ctx) continue;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, layer.width, layer.height);

        for (var j = 0; j < flakes.length; j++) {
          var f = flakes[j];
          var localY = f.y - bandTop;
          if (localY < -14 || localY > layer.height + 14) continue;

          var drawX = f.x + Math.sin(elapsedSec * f.swaySpeed + f.phase) * f.swayAmp;
          if (drawX < -16) drawX += layer.width + 32;
          if (drawX > layer.width + 16) drawX -= layer.width + 32;

          if (layer.isDark) {
            if (f.crystal) {
              drawCrystal(ctx, drawX, localY, f.r * 1.15, f.rot, 'rgba(232, 241, 250, ' + (f.alpha * 0.85).toFixed(3) + ')');
            } else {
              ctx.beginPath();
              ctx.arc(drawX, localY, f.r * 0.72, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(255, 255, 255, ' + (f.alpha * 0.78).toFixed(3) + ')';
              ctx.fill();
            }
          } else {
            if (f.crystal) {
              drawCrystal(ctx, drawX, localY, f.r * 1.18, f.rot, 'rgba(27, 77, 137, ' + (f.alpha * 0.42).toFixed(3) + ')');
            } else {
              ctx.beginPath();
              ctx.arc(drawX, localY, f.r * 0.74, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(130, 162, 198, ' + (f.alpha * 0.56).toFixed(3) + ')';
              ctx.fill();
            }
          }
        }
      }
    }

    syncGeometry();
    renderFrame(0);

    var resizeTimer = null;
    function scheduleSync() {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        var oldW = viewW;
        syncGeometry();
        if (Math.abs(viewW - oldW) > 120) {
          flakes = createFlakes();
        }
        if (reduceMotion) {
          renderFrame(0);
        }
      }, 120);
    }

    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('load', syncGeometry, { passive: true });

    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(scheduleSync);
      ro.observe(document.body);
    }

    if (reduceMotion) return;

    var lastTime = performance.now();
    var startTime = lastTime;

    function tick(now) {
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      var elapsedSec = (now - startTime) / 1000;

      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt;
        f.rot += f.rotSpeed * dt;
        if (f.y > docH + 12) {
          f.y = -12;
          f.x = Math.random() * viewW;
        }
      }

      renderFrame(elapsedSec);
      window.requestAnimationFrame(tick);
    }

    window.requestAnimationFrame(tick);
  }

  document.addEventListener('DOMContentLoaded', initChristmasSnow);
})();
