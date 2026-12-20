/* ==========================================================================
   Ukrainian HAM (Cambridge, UK) - Christmas Edition Physics & Snow Engine
   1. Dense multi-depth background snowfall (3.5px - 14px ornate crystals +
      soft snowballs) strictly at z-index: 0 (one layer above background
      color, behind all text, cards, photos, and controls at z-index: 2).
   2. Real-time aerodynamic sleigh & articulated galloping reindeer physics:
      - Conservation-of-energy swoop & climb speed modulation
      - Velocity-coupled pitch angle (nose up on climb, tilt on dive)
      - Spring-damped sleigh trailing lag + dynamic flexing reins
      - Independent staggered gallop stride cycles for all 3 reindeer
      - Live physics stardust & snow-wake particles trailing the runners
   ========================================================================== */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     1. Multi-Depth Dense Falling Snowflakes (Background-Layered per Band)
     ------------------------------------------------------------------------ */
  function initChristmasSnow() {
    var bands = Array.prototype.slice.call(
      document.querySelectorAll('.hero, .page-hero, .band, .site-footer')
    );
    if (!bands.length) return;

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
      var count = Math.min(480, Math.max(195, Math.round(255 * areaFactor)));
      var arr = [];

      for (var i = 0; i < count; i++) {
        var tierRoll = Math.random();
        var tier;
        var radius;
        var vy;
        var alpha;
        var crystal;

        if (tierRoll < 0.34) {
          // Far winter snow layer
          tier = 0;
          radius = 3.2 + Math.random() * 2.8;
          vy = 16 + Math.random() * 14;
          alpha = 0.38 + Math.random() * 0.28;
          crystal = Math.random() < 0.38;
        } else if (tierRoll < 0.74) {
          // Mid layer: clearly visible ornate snowflakes
          tier = 1;
          radius = 6.0 + Math.random() * 3.8;
          vy = 26 + Math.random() * 18;
          alpha = 0.48 + Math.random() * 0.32;
          crystal = Math.random() < 0.68;
        } else {
          // Foreground background-layer large statement crystals
          tier = 2;
          radius = 9.8 + Math.random() * 4.6;
          vy = 36 + Math.random() * 22;
          alpha = 0.52 + Math.random() * 0.34;
          crystal = Math.random() < 0.82;
        }

        arr.push({
          tier: tier,
          x: Math.random() * viewW,
          y: Math.random() * docH,
          r: radius,
          vy: vy,
          swayAmp: 14 + tier * 10 + Math.random() * 18,
          swaySpeed: 0.35 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * (0.55 - tier * 0.08),
          alpha: alpha,
          crystal: crystal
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

    function drawDendriteCrystal(ctx, x, y, r, rot, strokeStyle, coreStyle) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = Math.max(1.0, r * 0.135);
      ctx.lineCap = 'round';

      for (var arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();

        // Outer V-branches
        var b1 = r * 0.62;
        var t1 = r * 0.28;
        ctx.beginPath();
        ctx.moveTo(b1, 0);
        ctx.lineTo(b1 + t1, -t1);
        ctx.moveTo(b1, 0);
        ctx.lineTo(b1 + t1, t1);
        ctx.moveTo(-b1, 0);
        ctx.lineTo(-b1 - t1, -t1);
        ctx.moveTo(-b1, 0);
        ctx.lineTo(-b1 - t1, t1);
        ctx.stroke();

        // Inner V-branches for larger statement crystals
        if (r >= 7.5) {
          var b2 = r * 0.34;
          var t2 = r * 0.20;
          ctx.beginPath();
          ctx.moveTo(b2, 0);
          ctx.lineTo(b2 + t2, -t2);
          ctx.moveTo(b2, 0);
          ctx.lineTo(b2 + t2, t2);
          ctx.moveTo(-b2, 0);
          ctx.lineTo(-b2 - t2, -t2);
          ctx.moveTo(-b2, 0);
          ctx.lineTo(-b2 - t2, t2);
          ctx.stroke();
        }

        ctx.rotate(Math.PI / 3);
      }

      // Delicate central crystal core dot
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.1, r * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = coreStyle;
      ctx.fill();

      ctx.restore();
    }

    function drawSoftFlake(ctx, x, y, r, isDark, alpha) {
      var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      if (isDark) {
        gr.addColorStop(0, 'rgba(255, 255, 255, ' + (alpha * 0.92).toFixed(3) + ')');
        gr.addColorStop(0.55, 'rgba(224, 237, 250, ' + (alpha * 0.58).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(224, 237, 250, 0)');
      } else {
        gr.addColorStop(0, 'rgba(116, 154, 198, ' + (alpha * 0.58).toFixed(3) + ')');
        gr.addColorStop(0.55, 'rgba(155, 185, 218, ' + (alpha * 0.34).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(155, 185, 218, 0)');
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = gr;
      ctx.fill();
    }

    function renderFrame(elapsedSec) {
      var scrollY = window.scrollY || window.pageYOffset || 0;
      var viewTop = scrollY - 140;
      var viewBottom = scrollY + (window.innerHeight || 900) + 140;
      var gust = Math.sin(elapsedSec * 0.24) * 18 + Math.sin(elapsedSec * 0.61) * 7;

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
          if (localY < -20 || localY > layer.height + 20) continue;

          var drawX = f.x + Math.sin(elapsedSec * f.swaySpeed + f.phase) * f.swayAmp + gust * (0.45 + f.tier * 0.25);
          var span = layer.width + 44;
          drawX = ((((drawX + 22) % span) + span) % span) - 22;

          if (f.crystal) {
            if (layer.isDark) {
              drawDendriteCrystal(
                ctx,
                drawX,
                localY,
                f.r,
                f.rot,
                'rgba(235, 244, 255, ' + (f.alpha * 0.88).toFixed(3) + ')',
                'rgba(255, 255, 255, ' + (f.alpha * 0.95).toFixed(3) + ')'
              );
            } else {
              drawDendriteCrystal(
                ctx,
                drawX,
                localY,
                f.r,
                f.rot,
                'rgba(27, 77, 137, ' + (f.alpha * 0.46).toFixed(3) + ')',
                'rgba(96, 138, 186, ' + (f.alpha * 0.56).toFixed(3) + ')'
              );
            }
          } else {
            drawSoftFlake(ctx, drawX, localY, f.r * 0.82, layer.isDark, f.alpha);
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
        if (reduceMotion) renderFrame(0);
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
      var windDrift = Math.sin(elapsedSec * 0.18) * 10;

      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y += f.vy * dt;
        f.x += windDrift * (0.35 + f.tier * 0.2) * dt;
        f.rot += f.rotSpeed * dt;
        if (f.y > docH + 18) {
          f.y = -18;
          f.x = Math.random() * viewW;
        }
      }

      renderFrame(elapsedSec);
      window.requestAnimationFrame(tick);
    }

    window.requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     2. Realistic Physics-Driven Sleigh & Articulated Galloping Reindeer
     ------------------------------------------------------------------------ */
  function initSleighPhysics() {
    var corridors = Array.prototype.slice.call(document.querySelectorAll('.xmas-sleigh-corridor'));
    if (!corridors.length) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var instances = corridors.map(function (corridor) {
      var flight = corridor.querySelector('.xmas-sleigh-flight');
      var svg = corridor.querySelector('.xmas-sleigh-svg');
      if (!flight || !svg) return null;

      var trailCanvas = document.createElement('canvas');
      trailCanvas.className = 'xmas-sleigh-trail';
      trailCanvas.setAttribute('aria-hidden', 'true');
      corridor.insertBefore(trailCanvas, corridor.firstChild);

      var sleighGroup = svg.querySelector('.xmas-sleigh-rig');
      var reinTop = svg.querySelector('.xmas-rein-top');
      var reinBottom = svg.querySelector('.xmas-rein-bottom');
      var scarf = svg.querySelector('.xmas-santa-scarf');
      var deerNodes = Array.prototype.slice.call(svg.querySelectorAll('.xmas-reindeer')).map(function (g, idx) {
        return {
          root: g,
          baseX: parseFloat(g.getAttribute('data-base-x') || '0'),
          baseY: parseFloat(g.getAttribute('data-base-y') || '0'),
          phase: idx * 1.95,
          frontLegs: g.querySelector('.rd-legs-front'),
          backLegs: g.querySelector('.rd-legs-back'),
          head: g.querySelector('.rd-head')
        };
      });

      var w = Math.max(320, corridor.clientWidth || window.innerWidth || 1280);
      var h = Math.max(46, corridor.clientHeight || 72);
      trailCanvas.width = Math.round(w * dpr);
      trailCanvas.height = Math.round(h * dpr);

      return {
        corridor: corridor,
        flight: flight,
        svg: svg,
        sleighGroup: sleighGroup,
        reinTop: reinTop,
        reinBottom: reinBottom,
        scarf: scarf,
        deer: deerNodes,
        canvas: trailCanvas,
        ctx: trailCanvas.getContext('2d'),
        w: w,
        h: h,
        x: Math.min(w * 0.14, 180),
        y: 0,
        vy: 0,
        pitch: 0,
        sleighLagY: 0,
        sleighLagVy: 0,
        sleighPitch: 0,
        particles: [],
        spawnAcc: 0
      };
    }).filter(Boolean);

    if (!instances.length) return;

    function resizeCorridors() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      instances.forEach(function (inst) {
        var w = Math.max(320, inst.corridor.clientWidth || window.innerWidth || 1280);
        var h = Math.max(46, inst.corridor.clientHeight || 72);
        if (inst.w !== w || inst.h !== h) {
          inst.w = w;
          inst.h = h;
          inst.canvas.width = Math.round(w * dpr);
          inst.canvas.height = Math.round(h * dpr);
        }
      });
    }

    window.addEventListener('resize', resizeCorridors, { passive: true });

    if (reduceMotion) {
      instances.forEach(function (inst) {
        var svgW = inst.svg.getBoundingClientRect().width || 290;
        inst.flight.style.transform = 'translate3d(' + Math.round((inst.w - svgW) * 0.5) + 'px, 0px, 0)';
      });
      return;
    }

    var lastTime = performance.now();
    var startTime = lastTime;

    function tick(now) {
      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      var t = (now - startTime) / 1000;

      for (var i = 0; i < instances.length; i++) {
        var inst = instances[i];
        var rect = inst.corridor.getBoundingClientRect();
        if (rect.bottom < -60 || rect.top > (window.innerHeight || 900) + 60) continue;

        var svgRect = inst.svg.getBoundingClientRect();
        var svgW = svgRect.width || 296;
        var svgH = svgRect.height || 54;
        var scaleX = svgW / 380;
        var scaleY = svgH / 70;

        // Multi-harmonic aerodynamic swoop-and-climb flight curve
        var targetAmp = inst.h > 60 ? 7.5 : 4.2;
        var targetY = Math.sin(t * 1.15) * targetAmp + Math.sin(t * 2.45 + 0.8) * (targetAmp * 0.28);
        var targetVy = Math.cos(t * 1.15) * targetAmp * 1.15 + Math.cos(t * 2.45 + 0.8) * (targetAmp * 0.28 * 2.45);

        // Smooth spring convergence onto flight path
        var ay = (targetY - inst.y) * 18 + (targetVy - inst.vy) * 5;
        inst.vy += ay * dt;
        inst.y += inst.vy * dt;

        // Conservation of energy: faster slightly during gentle dive, slower on climb
        var baseVx = inst.w >= 960 ? 88 : 66;
        var vx = baseVx + Math.max(-16, Math.min(20, inst.vy * 0.95));
        inst.x += vx * dt;

        if (inst.x > inst.w + 90) {
          inst.x = -svgW - 40;
          inst.particles.length = 0;
        }

        // Velocity-coupled pitch angle (atan2) for realistic banking & climbing
        var desiredPitch = Math.atan2(inst.vy * 0.65, vx) * (180 / Math.PI);
        desiredPitch = Math.max(-7.5, Math.min(7.5, desiredPitch));
        inst.pitch += (desiredPitch - inst.pitch) * Math.min(1, dt * 8);

        // Spring-damped sleigh trailing behind the reindeer team
        var springAcc = (inst.y * 0.45 - inst.sleighLagY) * 24 - inst.sleighLagVy * 5.5;
        inst.sleighLagVy += springAcc * dt;
        inst.sleighLagY += inst.sleighLagVy * dt;
        var desiredSleighPitch = -inst.pitch * 0.35 + inst.sleighLagVy * 0.14;
        inst.sleighPitch += (desiredSleighPitch - inst.sleighPitch) * Math.min(1, dt * 7);

        inst.flight.style.transform =
          'translate3d(' + inst.x.toFixed(2) + 'px, ' + inst.y.toFixed(2) + 'px, 0) rotate(' + inst.pitch.toFixed(2) + 'deg)';

        // Apply subtle independent spring suspension to the sleigh hull
        if (inst.sleighGroup) {
          inst.sleighGroup.setAttribute(
            'transform',
            'translate(0, ' + (inst.sleighLagY * 0.55).toFixed(2) + ') rotate(' + inst.sleighPitch.toFixed(2) + ' 104 42)'
          );
        }

        // Flutter Santa's crimson scarf in the headwind
        if (inst.scarf) {
          var flutter = Math.sin(t * 14.5) * 3.5 + Math.cos(t * 9.2) * 1.8;
          inst.scarf.setAttribute('transform', 'rotate(' + flutter.toFixed(2) + ' 99 24)');
        }

        // Articulated gallop stride cycles for each of the 3 reindeer
        var gallopSpeed = 8.4 + (vx - baseVx) * 0.04;
        var collarCoords = [];

        for (var d = 0; d < inst.deer.length; d++) {
          var rd = inst.deer[d];
          var ph = t * gallopSpeed + rd.phase;
          var lift = Math.sin(ph) * 2.4;
          var stridePitch = Math.cos(ph) * 4.8;
          var frontSwing = Math.sin(ph + 0.55) * 24;
          var backSwing = Math.sin(ph + Math.PI + 0.15) * 26;
          var headNod = Math.sin(ph - 0.5) * 5.5;

          var curY = rd.baseY + lift;
          rd.root.setAttribute(
            'transform',
            'translate(' + rd.baseX + ', ' + curY.toFixed(2) + ') rotate(' + stridePitch.toFixed(2) + ' 28 24)'
          );
          if (rd.frontLegs) {
            rd.frontLegs.setAttribute('transform', 'rotate(' + frontSwing.toFixed(2) + ' 36 25)');
          }
          if (rd.backLegs) {
            rd.backLegs.setAttribute('transform', 'rotate(' + backSwing.toFixed(2) + ' 17 27)');
          }
          if (rd.head) {
            rd.head.setAttribute('transform', 'rotate(' + headNod.toFixed(2) + ' 39 18)');
          }

          collarCoords.push({
            x: rd.baseX + 39,
            y: curY + 20
          });
        }

        // Update flexing catenary harness reins physically connecting Santa's hand to the galloping reindeer
        if (collarCoords.length === 3 && inst.reinTop && inst.reinBottom) {
          var handX = 123;
          var handY = 26 + inst.sleighLagY * 0.55;
          var sag1 = 5.5 + Math.sin(t * 5.2) * 1.1;
          var c0 = collarCoords[0];
          var c1 = collarCoords[1];
          var c2 = collarCoords[2];

          inst.reinTop.setAttribute(
            'd',
            'M' + handX + ' ' + handY.toFixed(1) +
            ' Q' + ((handX + c0.x) * 0.5).toFixed(1) + ' ' + ((handY + c0.y) * 0.5 + sag1).toFixed(1) + ' ' + c0.x.toFixed(1) + ' ' + c0.y.toFixed(1) +
            ' Q' + ((c0.x + c1.x) * 0.5).toFixed(1) + ' ' + ((c0.y + c1.y) * 0.5 + 3.5).toFixed(1) + ' ' + c1.x.toFixed(1) + ' ' + c1.y.toFixed(1) +
            ' Q' + ((c1.x + c2.x) * 0.5).toFixed(1) + ' ' + ((c1.y + c2.y) * 0.5 + 3.0).toFixed(1) + ' ' + c2.x.toFixed(1) + ' ' + c2.y.toFixed(1)
          );

          var prowX = 138;
          var prowY = 39 + inst.sleighLagY * 0.55;
          inst.reinBottom.setAttribute(
            'd',
            'M' + prowX + ' ' + prowY.toFixed(1) +
            ' Q' + ((prowX + c0.x) * 0.5).toFixed(1) + ' ' + ((prowY + c0.y + 8) * 0.5 + 4).toFixed(1) + ' ' + (c0.x - 4).toFixed(1) + ' ' + (c0.y + 5).toFixed(1) +
            ' Q' + ((c0.x + c1.x) * 0.5).toFixed(1) + ' ' + ((c0.y + c1.y) * 0.5 + 8).toFixed(1) + ' ' + (c1.x - 4).toFixed(1) + ' ' + (c1.y + 5).toFixed(1) +
            ' Q' + ((c1.x + c2.x) * 0.5).toFixed(1) + ' ' + ((c1.y + c2.y) * 0.5 + 7.5).toFixed(1) + ' ' + (c2.x - 4).toFixed(1) + ' ' + (c2.y + 5).toFixed(1)
          );
        }

        // Physics stardust & sparkling wake emitted behind sleigh runners
        inst.spawnAcc += dt * 28;
        var emitX = inst.x + 58 * scaleX;
        var emitY = inst.h * 0.5 + inst.y + (inst.sleighLagY * 0.55 + 16) * scaleY;

        while (inst.spawnAcc >= 1) {
          inst.spawnAcc -= 1;
          if (emitX > -20 && emitX < inst.w + 20) {
            var roll = Math.random();
            var color = roll < 0.52 ? 'gold' : (roll < 0.80 ? 'crimson' : 'ice');
            inst.particles.push({
              x: emitX + (Math.random() - 0.5) * 14,
              y: emitY + (Math.random() - 0.5) * 12,
              vx: -20 - Math.random() * 28,
              vy: (Math.random() - 0.4) * 16,
              size: 1.5 + Math.random() * 2.6,
              life: 0,
              maxLife: 0.75 + Math.random() * 0.9,
              star: Math.random() < 0.45,
              color: color
            });
          }
        }

        // Render physics trail particles
        var ctx = inst.ctx;
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, inst.w, inst.h);

          for (var pIdx = inst.particles.length - 1; pIdx >= 0; pIdx--) {
            var p = inst.particles[pIdx];
            p.life += dt;
            if (p.life >= p.maxLife) {
              inst.particles.splice(pIdx, 1);
              continue;
            }
            // Air drag + subtle gravity settle
            p.vx *= 1 - 1.4 * dt;
            p.vy += 12 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;

            var progress = p.life / p.maxLife;
            var alpha = (1 - progress) * (0.65 + 0.35 * Math.sin(p.life * 22));
            var fill;
            if (p.color === 'gold') {
              fill = 'rgba(212, 161, 42, ' + (alpha * 0.85).toFixed(3) + ')';
            } else if (p.color === 'crimson') {
              fill = 'rgba(158, 34, 53, ' + (alpha * 0.65).toFixed(3) + ')';
            } else {
              fill = 'rgba(27, 77, 137, ' + (alpha * 0.48).toFixed(3) + ')';
            }

            ctx.fillStyle = fill;
            if (p.star) {
              var s = p.size * (1.25 - progress * 0.4);
              ctx.beginPath();
              ctx.moveTo(p.x, p.y - s);
              ctx.lineTo(p.x + s * 0.32, p.y - s * 0.32);
              ctx.lineTo(p.x + s, p.y);
              ctx.lineTo(p.x + s * 0.32, p.y + s * 0.32);
              ctx.lineTo(p.x, p.y + s);
              ctx.lineTo(p.x - s * 0.32, p.y + s * 0.32);
              ctx.lineTo(p.x - s, p.y);
              ctx.lineTo(p.x - s * 0.32, p.y - s * 0.32);
              ctx.closePath();
              ctx.fill();
            } else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * (1 - progress * 0.45), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      window.requestAnimationFrame(tick);
    }

    window.requestAnimationFrame(tick);
  }

  document.addEventListener('DOMContentLoaded', function () {
    initChristmasSnow();
    initSleighPhysics();
  });
})();
