/* ==========================================================================
   Ukrainian HAM (Cambridge, UK) - Christmas Edition 3D Canvas & Snow Engine
   1. Dense multi-depth background snowfall (3.2px - 14.4px ornate dendritic
      ice crystals + soft snowballs) strictly at z-index: 0 (one layer above
      each band's background color, behind all information at z-index: 2).
   2. Realistic 3D Red-and-Silver Filigree Santa Sleigh & 6 Paired Chestnut
      Reindeer (3 pairs in 3/4 depth perspective) matching the reference model:
      - Glossy crimson curved sleigh with brushed metallic silver trim &
        ornate scrolled silver filigree runners
      - Santa Claus in shaded red velvet suit, white fur trim & beard, with
        dark green & royal blue gold-ribbon gift boxes stacked behind him
      - 6 warm chestnut-brown sculpted reindeer (3 far-side + 3 near-side)
        with muscular anatomy, branching 3D stag antlers, cream neck/belly
        highlights, and TRUE 2-joint ungulate gallop biomechanics
        (shoulder -> backward-bending knee -> hoof; hip -> reverse-bending
        hock -> hoof) with realistic staggered rotary-gallop phases
      - Dynamic flexing leather & silver harness reins + physics stardust wake
   ========================================================================== */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------------
     1. Multi-Depth Falling Snowflakes (Viewport-Windowed Sprite Engine)
        - Each band's canvas is capped to min(bandHeight, viewportHeight) and
          translated smoothly with translate3d so tall pages like Our History
          never allocate giant 15,000px GPU textures (~15x less memory).
        - Snowflakes are pre-rendered once onto tiny offscreen sprite canvases
          and blitted via drawImage (~10x faster than per-frame vector paths
          and createRadialGradient allocations).
        - Preserves exact z-index: 0 layering (one layer above each band's
          background color, behind all content at z-index: 2).
     ------------------------------------------------------------------------ */
  function initChristmasSnow() {
    var bands = Array.prototype.slice.call(
      document.querySelectorAll('.hero, .page-hero, .band, .site-footer')
    );
    if (!bands.length) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var viewW = window.innerWidth || 1280;
    var viewH = window.innerHeight || 900;
    var tileH = Math.max(viewH + 140, 1100);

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
        canvasH: 0,
        top: 0,
        lastOffsetY: -1,
        wasVisible: false
      };
    });

    function buildCrystalSprite(radius, isDark, alpha) {
      var pad = Math.ceil(radius * 1.45) + 3;
      var size = pad * 2;
      var c = document.createElement('canvas');
      c.width = Math.round(size * dpr);
      c.height = Math.round(size * dpr);
      var ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(pad, pad);

      var strokeStyle = isDark
        ? 'rgba(235, 244, 255, ' + (alpha * 0.88).toFixed(3) + ')'
        : 'rgba(27, 77, 137, ' + (alpha * 0.46).toFixed(3) + ')';
      var coreStyle = isDark
        ? 'rgba(255, 255, 255, ' + (alpha * 0.95).toFixed(3) + ')'
        : 'rgba(96, 138, 186, ' + (alpha * 0.56).toFixed(3) + ')';

      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = Math.max(1.0, radius * 0.135);
      ctx.lineCap = 'round';

      for (var arm = 0; arm < 3; arm++) {
        ctx.beginPath();
        ctx.moveTo(-radius, 0);
        ctx.lineTo(radius, 0);
        ctx.stroke();

        var b1 = radius * 0.62;
        var t1 = radius * 0.28;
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

        if (radius >= 7.5) {
          var b2 = radius * 0.34;
          var t2 = radius * 0.20;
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

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1.1, radius * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = coreStyle;
      ctx.fill();

      return { canvas: c, half: pad, size: size };
    }

    function buildSoftSprite(radius, isDark, alpha) {
      var pad = Math.ceil(radius) + 3;
      var size = pad * 2;
      var c = document.createElement('canvas');
      c.width = Math.round(size * dpr);
      c.height = Math.round(size * dpr);
      var ctx = c.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var gr = ctx.createRadialGradient(pad, pad, 0, pad, pad, radius);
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
      ctx.arc(pad, pad, radius, 0, Math.PI * 2);
      ctx.fillStyle = gr;
      ctx.fill();

      return { canvas: c, half: pad, size: size };
    }

    function buildSpriteAtlas() {
      var tiers = [
        { r: 4.5, a: 0.52 },
        { r: 8.0, a: 0.64 },
        { r: 12.2, a: 0.72 }
      ];
      return {
        darkCrystal: tiers.map(function (t) { return buildCrystalSprite(t.r, true, t.a); }),
        lightCrystal: tiers.map(function (t) { return buildCrystalSprite(t.r, false, t.a); }),
        darkSoft: tiers.map(function (t) { return buildSoftSprite(t.r * 0.82, true, t.a); }),
        lightSoft: tiers.map(function (t) { return buildSoftSprite(t.r * 0.82, false, t.a); })
      };
    }

    var sprites = buildSpriteAtlas();

    function createFlakes() {
      var widthScale = Math.min(1.25, Math.max(0.55, viewW / 1280));
      var count = Math.round(92 * widthScale);
      var arr = [];

      for (var i = 0; i < count; i++) {
        var tierRoll = Math.random();
        var tier;
        var scale;
        var vy;
        var crystal;

        if (tierRoll < 0.34) {
          tier = 0;
          scale = 0.78 + Math.random() * 0.44;
          vy = 16 + Math.random() * 14;
          crystal = Math.random() < 0.42;
        } else if (tierRoll < 0.74) {
          tier = 1;
          scale = 0.78 + Math.random() * 0.44;
          vy = 26 + Math.random() * 18;
          crystal = Math.random() < 0.68;
        } else {
          tier = 2;
          scale = 0.80 + Math.random() * 0.36;
          vy = 36 + Math.random() * 22;
          crystal = Math.random() < 0.82;
        }

        arr.push({
          tier: tier,
          scale: scale,
          x: Math.random() * viewW,
          y: Math.random() * tileH,
          vy: vy,
          swayAmp: 14 + tier * 10 + Math.random() * 18,
          swaySpeed: 0.35 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          rot: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * (0.55 - tier * 0.08),
          alpha: 0.72 + Math.random() * 0.28,
          crystal: crystal
        });
      }
      return arr;
    }

    var flakes = createFlakes();

    function syncGeometry() {
      viewW = window.innerWidth || 1280;
      viewH = window.innerHeight || 900;
      tileH = Math.max(viewH + 140, 1100);
      var nextDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (nextDpr !== dpr) {
        dpr = nextDpr;
        sprites = buildSpriteAtlas();
      }

      var scrollY = window.scrollY || window.pageYOffset || 0;
      layers.forEach(function (layer) {
        var rect = layer.el.getBoundingClientRect();
        var w = Math.max(1, Math.round(rect.width));
        var h = Math.max(1, Math.round(rect.height));
        var cH = Math.max(1, Math.min(h, viewH + 40));
        layer.top = rect.top + scrollY;
        layer.height = h;
        if (layer.width !== w || layer.canvasH !== cH) {
          layer.width = w;
          layer.canvasH = cH;
          layer.canvas.width = Math.round(w * dpr);
          layer.canvas.height = Math.round(cH * dpr);
          layer.canvas.style.height = cH + 'px';
          layer.lastOffsetY = -1;
        }
      });
    }

    function renderFrame(elapsedSec) {
      var scrollY = window.scrollY || window.pageYOffset || 0;
      var viewTop = scrollY - 80;
      var viewBottom = scrollY + viewH + 80;
      var gust = Math.sin(elapsedSec * 0.24) * 18 + Math.sin(elapsedSec * 0.61) * 7;

      for (var i = 0; i < layers.length; i++) {
        var layer = layers[i];
        var bandTop = layer.top;
        var bandBottom = bandTop + layer.height;
        var inView = !(bandBottom < viewTop || bandTop > viewBottom);
        if (!inView) {
          layer.wasVisible = false;
          continue;
        }
        layer.wasVisible = true;

        var ctx = layer.ctx;
        if (!ctx) continue;

        var maxOff = Math.max(0, layer.height - layer.canvasH);
        var offsetY = Math.round(Math.max(0, Math.min(maxOff, scrollY - bandTop - 20)));
        if (offsetY !== layer.lastOffsetY) {
          layer.lastOffsetY = offsetY;
          layer.canvas.style.transform = 'translate3d(0,' + offsetY + 'px,0)';
        }

        var sliceTop = bandTop + offsetY;
        var sliceH = layer.canvasH;
        var span = layer.width + 44;

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, layer.width, sliceH);

        var cList = layer.isDark ? sprites.darkCrystal : sprites.lightCrystal;
        var sList = layer.isDark ? sprites.darkSoft : sprites.lightSoft;

        for (var j = 0; j < flakes.length; j++) {
          var f = flakes[j];
          var rel = (((f.y - sliceTop) % tileH) + tileH) % tileH;
          var localY = rel > tileH - 28 ? rel - tileH : rel;
          if (localY < -28 || localY > sliceH + 28) continue;

          var drawX = f.x + Math.sin(elapsedSec * f.swaySpeed + f.phase) * f.swayAmp + gust * (0.45 + f.tier * 0.25);
          drawX = ((((drawX + 22) % span) + span) % span) - 22;

          ctx.globalAlpha = f.alpha;
          if (f.crystal) {
            var spC = cList[f.tier];
            var drawSizeC = spC.size * f.scale;
            var halfC = drawSizeC * 0.5;
            ctx.save();
            ctx.translate(drawX, localY);
            ctx.rotate(f.rot);
            ctx.drawImage(spC.canvas, -halfC, -halfC, drawSizeC, drawSizeC);
            ctx.restore();
          } else {
            var spS = sList[f.tier];
            var drawSizeS = spS.size * f.scale;
            var halfS = drawSizeS * 0.5;
            ctx.drawImage(spS.canvas, drawX - halfS, localY - halfS, drawSizeS, drawSizeS);
          }
        }
        ctx.globalAlpha = 1;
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
      }, 150);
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
      if (document.hidden) {
        lastTime = now;
        window.requestAnimationFrame(tick);
        return;
      }

      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      var elapsedSec = (now - startTime) / 1000;
      var windDrift = Math.sin(elapsedSec * 0.18) * 10;

      for (var i = 0; i < flakes.length; i++) {
        var f = flakes[i];
        f.y = (f.y + f.vy * dt) % tileH;
        f.x += windDrift * (0.35 + f.tier * 0.2) * dt;
        f.rot += f.rotSpeed * dt;
      }

      renderFrame(elapsedSec);
      window.requestAnimationFrame(tick);
    }

    window.requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     2. Realistic 3D Red-and-Silver Santa Sleigh & 6 Paired Chestnut Reindeer
        with True Multi-Joint Ungulate Gallop Biomechanics (HiDPI Canvas)
     ------------------------------------------------------------------------ */
  function drawTaperedLimb(ctx, x1, y1, x2, y2, r1, r2, fillStyle) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;

    ctx.beginPath();
    ctx.moveTo(x1 + nx * r1, y1 + ny * r1);
    ctx.lineTo(x2 + nx * r2, y2 + ny * r2);
    ctx.arc(x2, y2, r2, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.lineTo(x1 - nx * r1, y1 - ny * r1);
    ctx.arc(x1, y1, r1, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }

  function drawClovenHoof(ctx, x, y, angle, scale, hoofColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-2.1 * scale, -1.0 * scale);
    ctx.lineTo(2.4 * scale, -0.6 * scale);
    ctx.lineTo(3.2 * scale, 2.1 * scale);
    ctx.lineTo(-1.8 * scale, 2.3 * scale);
    ctx.closePath();
    ctx.fillStyle = hoofColor;
    ctx.fill();
    ctx.restore();
  }

  // Draws one anatomical 2-joint front leg (shoulder -> backward-bending knee -> cannon -> hoof)
  function drawFrontLeg(ctx, sx, sy, phase, isNear, palette) {
    // Realistic deer front-leg kinematics: smooth reach forward, power sweep back, crisp knee fold under chest
    var upperAngle = Math.sin(phase) * 0.56 - 0.08;
    // Knee bends strictly backward (+angle >= 0.14); deepest bend on recovery fold
    var fold = Math.max(0, Math.cos(phase + 0.35));
    var kneeBend = 0.14 + Math.pow(fold, 1.35) * 1.18;

    var upperLen = 11.2;
    var lowerLen = 12.2;

    var kx = sx + Math.sin(upperAngle) * upperLen;
    var ky = sy + Math.cos(upperAngle) * upperLen;

    var lowerAngle = upperAngle - kneeBend;
    var hx = kx + Math.sin(lowerAngle) * lowerLen;
    var hy = ky + Math.cos(lowerAngle) * lowerLen;

    var upperCol = isNear ? palette.legNearUpper : palette.legFarUpper;
    var lowerCol = isNear ? palette.legNearLower : palette.legFarLower;

    drawTaperedLimb(ctx, sx, sy, kx, ky, 3.6, 2.1, upperCol);
    drawTaperedLimb(ctx, kx, ky, hx, hy, 2.0, 1.35, lowerCol);
    drawClovenHoof(ctx, hx, hy, -lowerAngle * 0.7, 0.92, palette.hoof);
  }

  // Draws one anatomical 2-joint hind leg (hip -> reverse-bending hock -> metatarsus -> hoof)
  function drawHindLeg(ctx, hx0, hy0, phase, isNear, palette) {
    // Thigh sweeps forward on gather, drives strongly backward on push-off
    var thighAngle = Math.sin(phase) * 0.52 + 0.12;
    // Authentic ungulate anatomy: lower shin bends forward at the hock joint (angle > 0 from rear)
    var tuck = Math.max(0, -Math.sin(phase + 0.55));
    var hockAngle = thighAngle - (0.48 + tuck * 0.78);
    var lowerAngle = hockAngle + (0.68 + tuck * 0.42);

    var thighLen = 10.6;
    var gaskinLen = 7.4;
    var cannonLen = 10.8;

    var stifleX = hx0 + Math.sin(thighAngle) * thighLen;
    var stifleY = hy0 + Math.cos(thighAngle) * thighLen;

    var hockX = stifleX + Math.sin(hockAngle) * gaskinLen;
    var hockY = stifleY + Math.cos(hockAngle) * gaskinLen;

    var hoofX = hockX + Math.sin(lowerAngle) * cannonLen;
    var hoofY = hockY + Math.cos(lowerAngle) * cannonLen;

    var upperCol = isNear ? palette.legNearUpper : palette.legFarUpper;
    var lowerCol = isNear ? palette.legNearLower : palette.legFarLower;

    drawTaperedLimb(ctx, hx0, hy0, stifleX, stifleY, 4.9, 2.9, upperCol);
    drawTaperedLimb(ctx, stifleX, stifleY, hockX, hockY, 2.7, 1.9, upperCol);
    drawTaperedLimb(ctx, hockX, hockY, hoofX, hoofY, 1.85, 1.3, lowerCol);
    drawClovenHoof(ctx, hoofX, hoofY, -lowerAngle * 0.65, 0.92, palette.hoof);
  }

  function drawAntlerBranch(ctx, flipX, col, shadowCol) {
    ctx.save();
    ctx.scale(flipX, 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle dark bevel shadow
    ctx.strokeStyle = shadowCol;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -8, -11, -14);
    ctx.moveTo(-2, -3);
    ctx.quadraticCurveTo(4, -7, 8, -9);
    ctx.moveTo(-5, -8);
    ctx.quadraticCurveTo(-2, -14, 1, -17);
    ctx.moveTo(-8, -11);
    ctx.lineTo(-10, -18);
    ctx.stroke();

    // Lit sculpted chestnut antler tines
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-5, -8, -11, -14);
    ctx.moveTo(-2, -3);
    ctx.quadraticCurveTo(4, -7, 8, -9);
    ctx.moveTo(-5, -8);
    ctx.quadraticCurveTo(-2, -14, 1, -17);
    ctx.moveTo(-8, -11);
    ctx.lineTo(-10, -18);
    ctx.stroke();

    ctx.restore();
  }

  // Draws one sculpted 3D chestnut-brown reindeer matching the user's reference photo
  function drawRealisticReindeer(ctx, x, y, scale, phase, isBackRow, isLead) {
    var palette = isBackRow
      ? {
          furTop: '#7D5432',
          furMid: '#5E3C20',
          furDark: '#3B2311',
          chestCream: '#947152',
          legNearUpper: '#5A381D',
          legNearLower: '#462A14',
          legFarUpper: '#3D2411',
          legFarLower: '#2F1B0C',
          antlerLit: '#6E4C30',
          antlerDark: '#3A2413',
          hoof: '#1D120A',
          collar: '#7A1826'
        }
      : {
          furTop: '#B57F4F',
          furMid: '#8B5930',
          furDark: '#523217',
          chestCream: '#D4B494',
          legNearUpper: '#86552E',
          legNearLower: '#6A4121',
          legFarUpper: '#5D391D',
          legFarLower: '#472B15',
          antlerLit: '#8E6440',
          antlerDark: '#4D321B',
          hoof: '#26170C',
          collar: '#B91C2E'
        };

    // Biomechanical stride bounce & pitch (rotary gallop)
    var verticalBounce = Math.sin(phase - 0.55) * 2.6;
    var bodyPitch = Math.cos(phase - 0.35) * 0.085;
    var neckBob = Math.sin(phase + 0.65) * 0.055;

    ctx.save();
    ctx.translate(x, y + verticalBounce * scale);
    ctx.scale(scale, scale);
    ctx.rotate(bodyPitch);

    // 1. Far-side legs (drawn BEHIND sculpted body)
    drawHindLeg(ctx, -16.5, 4.2, phase + 2.95, false, palette);
    drawFrontLeg(ctx, 13.5, 4.5, phase + 0.58, false, palette);

    // 2. Sculpted short upright tail
    ctx.beginPath();
    ctx.moveTo(-22.5, -3.5);
    ctx.quadraticCurveTo(-28, -5.5, -26.5, -1.5);
    ctx.quadraticCurveTo(-24.5, 0.5, -21.5, -0.5);
    ctx.closePath();
    ctx.fillStyle = palette.furMid;
    ctx.fill();

    // 3. Muscular 3D shaded reindeer torso (rounded croup, dipped back, deep muscular chest)
    var bodyGrad = ctx.createLinearGradient(0, -11, 0, 11);
    bodyGrad.addColorStop(0, palette.furTop);
    bodyGrad.addColorStop(0.55, palette.furMid);
    bodyGrad.addColorStop(1, palette.furDark);

    ctx.beginPath();
    ctx.moveTo(-21, -4.5);
    // Back & withers
    ctx.bezierCurveTo(-15, -10.5, -4, -9.2, 6, -8.8);
    ctx.bezierCurveTo(13, -9.2, 18.5, -7.2, 21.5, -2.5);
    // Broad sculpted chest
    ctx.bezierCurveTo(24.2, 1.8, 22.2, 7.6, 15.5, 8.8);
    // Tapered belly & flank
    ctx.bezierCurveTo(6.5, 10.0, -5.5, 7.5, -14.5, 8.6);
    // Rounded haunch
    ctx.bezierCurveTo(-21.5, 8.5, -24.5, 1.5, -21, -4.5);
    ctx.closePath();
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Warm sunlit fur sheen along back & rump
    ctx.beginPath();
    ctx.moveTo(-16, -6.2);
    ctx.quadraticCurveTo(-2, -7.8, 12, -6.6);
    ctx.strokeStyle = isBackRow ? 'rgba(218, 178, 136, 0.16)' : 'rgba(244, 216, 184, 0.28)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft pale cream chest ruff & lower belly fur tuft (signature reindeer coat)
    ctx.beginPath();
    ctx.moveTo(15.5, -1.5);
    ctx.quadraticCurveTo(22.2, 1.8, 18.5, 7.5);
    ctx.quadraticCurveTo(13.2, 8.4, 11.2, 5.2);
    ctx.closePath();
    ctx.fillStyle = palette.chestCream;
    ctx.globalAlpha = 0.55;
    ctx.fill();
    ctx.globalAlpha = 1;

    // 4. Sculpted Neck, Expressive Stag Head & Branching 3D Antlers
    ctx.save();
    ctx.translate(16.5, -5.2);
    ctx.rotate(-bodyPitch * 0.65 + neckBob);

    // Far antler (behind head)
    ctx.save();
    ctx.translate(8.5, -15.5);
    ctx.rotate(-0.18);
    drawAntlerBranch(ctx, 0.85, palette.antlerDark, palette.hoof);
    ctx.restore();

    // Thick furred neck curving upward into proud stag head
    var neckGrad = ctx.createLinearGradient(-4, -15, 16, 6);
    neckGrad.addColorStop(0, palette.furTop);
    neckGrad.addColorStop(0.6, palette.furMid);
    neckGrad.addColorStop(1, palette.furDark);

    ctx.beginPath();
    ctx.moveTo(-5.5, 1.5);
    ctx.bezierCurveTo(-2, -7, 2.5, -13.5, 7.2, -16.8);
    ctx.bezierCurveTo(10.8, -18.5, 15.8, -16.8, 21.8, -13.4);
    // Tapered deer muzzle & chin
    ctx.bezierCurveTo(23.5, -12.4, 23.2, -9.8, 20.6, -9.4);
    ctx.bezierCurveTo(16.2, -8.8, 13.0, -8.8, 11.2, -6.5);
    ctx.bezierCurveTo(9.0, -1.8, 7.8, 4.2, 3.8, 8.2);
    ctx.closePath();
    ctx.fillStyle = neckGrad;
    ctx.fill();

    // Cream winter throat mane
    ctx.beginPath();
    ctx.moveTo(9.2, -5.5);
    ctx.quadraticCurveTo(10.8, 1.5, 5.8, 7.2);
    ctx.quadraticCurveTo(3.2, 4.5, 5.2, -3.5);
    ctx.closePath();
    ctx.fillStyle = palette.chestCream;
    ctx.globalAlpha = 0.65;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Alert ear behind antler base
    ctx.beginPath();
    ctx.moveTo(5.8, -15.6);
    ctx.quadraticCurveTo(0.8, -19.2, 2.4, -14.2);
    ctx.closePath();
    ctx.fillStyle = palette.furMid;
    ctx.fill();

    // Near antler (full branching stag rack matching reference)
    ctx.save();
    ctx.translate(9.8, -15.8);
    ctx.rotate(0.08);
    drawAntlerBranch(ctx, 1, palette.antlerLit, palette.antlerDark);
    ctx.restore();

    // Expressive dark eye + highlight dot
    ctx.beginPath();
    ctx.arc(13.8, -13.4, 1.15, 0, Math.PI * 2);
    ctx.fillStyle = '#18100A';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14.2, -13.7, 0.38, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Nose (warm dark deer muzzle; lead near reindeer has a subtle festive ruby glint)
    if (isLead && !isBackRow) {
      var noseGlow = ctx.createRadialGradient(22.2, -11.8, 0.4, 22.2, -11.8, 5.2);
      noseGlow.addColorStop(0, 'rgba(225, 29, 72, 0.72)');
      noseGlow.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.beginPath();
      ctx.arc(22.2, -11.8, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = noseGlow;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(22.2, -11.8, 1.75, 0, Math.PI * 2);
      ctx.fillStyle = '#D91B3A';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(22.0, -11.6, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#24160D';
      ctx.fill();
    }

    // Festive crimson leather collar + tiny golden jingle bell
    ctx.beginPath();
    ctx.moveTo(-0.5, -2.5);
    ctx.quadraticCurveTo(4.2, 2.2, 8.6, 2.4);
    ctx.strokeStyle = palette.collar;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(7.8, 3.2, 1.4, 0, Math.PI * 2);
    ctx.fillStyle = '#F2C94C';
    ctx.fill();

    ctx.restore();

    // Harness saddle strap around torso
    ctx.beginPath();
    ctx.moveTo(2.5, -8.5);
    ctx.quadraticCurveTo(5.2, 0, 2.2, 8.4);
    ctx.strokeStyle = palette.collar;
    ctx.lineWidth = 2.0;
    ctx.stroke();

    // 5. Near-side legs (drawn IN FRONT of sculpted body with true 2-joint stride)
    drawHindLeg(ctx, -14.0, 4.8, phase + 3.55, true, palette);
    drawFrontLeg(ctx, 15.5, 4.8, phase, true, palette);

    ctx.restore();

    // Return world-space harness attachment coordinates for flexing reins
    return {
      collarX: x + 22 * scale,
      collarY: y + verticalBounce * scale - 2.5 * scale,
      saddleX: x + 4 * scale,
      saddleY: y + verticalBounce * scale + 2 * scale
    };
  }

  // Draws the realistic 3D Glossy Crimson & Ornate Silver Scrolled Sleigh from the user's reference photo
  function drawRealistic3DSleigh(ctx, x, y, scale, pitch, t) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.rotate(pitch);

    // 1. Far-side silver runner peek (subtle 3D perspective depth)
    ctx.save();
    ctx.translate(-5, -3.5);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-48, 22);
    ctx.quadraticCurveTo(-46, 26, -38, 26);
    ctx.lineTo(38, 26);
    ctx.bezierCurveTo(48, 26, 54, 20, 52, 13);
    ctx.stroke();
    ctx.restore();

    // 2. Wrapped Gift Boxes behind Santa (matching reference: dark forest green + royal blue with gold ribbons)
    // Dark green gift parcel
    ctx.save();
    ctx.translate(-26, -15);
    ctx.rotate(-0.12);
    var greenBox = ctx.createLinearGradient(0, -10, 14, 6);
    greenBox.addColorStop(0, '#1F5E3B');
    greenBox.addColorStop(1, '#0F3822');
    ctx.fillStyle = greenBox;
    ctx.fillRect(-8, -9, 16, 15);
    ctx.fillStyle = '#F2C94C';
    ctx.fillRect(-1.5, -9, 3, 15);
    ctx.fillRect(-8, -3, 16, 2.8);
    // Gold ribbon bow
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-2.5, -10.5, 3, 1.8, -0.3, 0, Math.PI * 2);
    ctx.ellipse(2.5, -10.5, 3, 1.8, 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Royal blue gift parcel in front-left
    ctx.save();
    ctx.translate(-17, -7.5);
    ctx.rotate(0.08);
    var blueBox = ctx.createLinearGradient(0, -7, 12, 7);
    blueBox.addColorStop(0, '#2563EB');
    blueBox.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = blueBox;
    ctx.fillRect(-7.5, -7.5, 15, 13);
    ctx.fillStyle = '#F2C94C';
    ctx.fillRect(-1.3, -7.5, 2.6, 13);
    ctx.fillRect(-7.5, -2, 15, 2.4);
    ctx.restore();

    // 3. 3D Sculpted Santa Claus (red velvet suit, white fur trim, rosy face, full beard, reaching to hold reins)
    ctx.save();
    ctx.translate(2, -16);
    var santaSway = Math.sin(t * 3.1) * 0.035;
    ctx.rotate(santaSway);

    // Santa velvet torso
    var coatGrad = ctx.createLinearGradient(-10, -10, 12, 16);
    coatGrad.addColorStop(0, '#E11D38');
    coatGrad.addColorStop(0.6, '#B91C2E');
    coatGrad.addColorStop(1, '#7A0D1C');
    ctx.beginPath();
    ctx.moveTo(-10, 16);
    ctx.bezierCurveTo(-11, 2, -6, -7, 2, -7);
    ctx.bezierCurveTo(10, -7, 13, 3, 13, 16);
    ctx.closePath();
    ctx.fillStyle = coatGrad;
    ctx.fill();

    // Black leather belt & gleaming gold buckle
    ctx.fillStyle = '#14181F';
    ctx.fillRect(-9.5, 7.5, 21.5, 3.2);
    ctx.strokeStyle = '#F2C94C';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(2.5, 7.3, 4.4, 3.6);

    // White plush fur trim down jacket front & hem
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(-10.5, 12.2, 24, 3.8);
    ctx.fillRect(3.2, -5.5, 3.2, 18);

    // Santa reaching arms (white fur cuffs + mittens holding reins)
    ctx.strokeStyle = '#B91C2E';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -1.5);
    ctx.quadraticCurveTo(12, 0.5, 18.5, -1.5);
    ctx.stroke();

    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 5.8;
    ctx.beginPath();
    ctx.moveTo(15.5, -1.1);
    ctx.lineTo(17.8, -1.5);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(20.2, -1.7, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#F3C7B3';
    ctx.fill();

    // Santa head, rosy cheeks, plush beard & 3D crimson hat
    ctx.beginPath();
    ctx.arc(3.5, -13.2, 5.8, 0, Math.PI * 2);
    ctx.fillStyle = '#F5CBB7';
    ctx.fill();

    // Fluffy white beard & moustache
    ctx.beginPath();
    ctx.moveTo(-1.2, -12.5);
    ctx.bezierCurveTo(-2.2, -5.2, 2.8, -2.5, 7.5, -4.5);
    ctx.bezierCurveTo(10.8, -6.2, 10.6, -11.5, 8.8, -13.0);
    ctx.closePath();
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Rosy nose & friendly eyes
    ctx.beginPath();
    ctx.arc(7.6, -13.2, 1.3, 0, Math.PI * 2);
    ctx.fillStyle = '#E58A7E';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5.8, -14.8, 0.8, 0, Math.PI * 2);
    ctx.fillStyle = '#1E293B';
    ctx.fill();

    // Santa crimson cap with white fur band & drooping pom-pom
    ctx.beginPath();
    ctx.moveTo(-2.5, -16.8);
    ctx.bezierCurveTo(-3.5, -24.5, 4.5, -26.5, 9.2, -20.5);
    ctx.lineTo(8.5, -16.5);
    ctx.closePath();
    ctx.fillStyle = '#C81E35';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-3.8, -16.5);
    ctx.quadraticCurveTo(3.2, -19.2, 9.6, -16.2);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-5.4, -20.2, 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    // 4. Glossy Sculpted 3D Red Sleigh Hull (exact classic swooping cutout profile from reference!)
    var hullGrad = ctx.createLinearGradient(-40, -18, 25, 22);
    hullGrad.addColorStop(0, '#EF233C');
    hullGrad.addColorStop(0.38, '#C81427');
    hullGrad.addColorStop(0.78, '#9A0F1F');
    hullGrad.addColorStop(1, '#680814');

    ctx.beginPath();
    // High scrolled rear backrest
    ctx.moveTo(-47, -14);
    ctx.bezierCurveTo(-51, -18, -44, -22, -39, -18);
    // Swoop down to side dip behind Santa
    ctx.bezierCurveTo(-31, -9, -19, -2, -9, -3);
    // Rise up to elegant front scroll & dashboard prow
    ctx.bezierCurveTo(-2, -4, 1, -14, 10, -13);
    ctx.bezierCurveTo(18, -12, 27, -14, 38, -11);
    ctx.bezierCurveTo(45, -9, 46, -1, 41, 6);
    // Curved lower belly returning to rear
    ctx.bezierCurveTo(34, 15, 20, 18, 4, 18);
    ctx.lineTo(-26, 17);
    ctx.bezierCurveTo(-39, 16, -45, 4, -47, -14);
    ctx.closePath();
    ctx.fillStyle = hullGrad;
    ctx.fill();

    // Glossy specular red lacquer reflection along side panel
    ctx.beginPath();
    ctx.moveTo(-34, 4);
    ctx.bezierCurveTo(-18, 10, 10, 10, 32, 3);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Brushed Metallic Silver Rim Trim hugging the top edge of the sleigh (signature detail from reference!)
    var silverGrad = ctx.createLinearGradient(-46, -20, 44, 24);
    silverGrad.addColorStop(0, '#F8FAFC');
    silverGrad.addColorStop(0.35, '#CBD5E1');
    silverGrad.addColorStop(0.65, '#FFFFFF');
    silverGrad.addColorStop(1, '#64748B');

    ctx.beginPath();
    ctx.moveTo(-47, -14);
    ctx.bezierCurveTo(-51, -18, -44, -22, -39, -18);
    ctx.bezierCurveTo(-31, -9, -19, -2, -9, -3);
    ctx.bezierCurveTo(-2, -4, 1, -14, 10, -13);
    ctx.bezierCurveTo(18, -12, 27, -14, 38, -11);
    ctx.bezierCurveTo(45, -9, 46, -1, 41, 6);
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = silverGrad;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 5. Ornate Brushed Silver Scrolled Filigree Runners (matching reference metalwork!)
    // Dark steel bevel first for 3D metallic depth
    ctx.strokeStyle = '#475569';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    // Main runner blade with front & back curls
    ctx.moveTo(-45, 23);
    ctx.bezierCurveTo(-48, 28, -40, 30, -32, 30);
    ctx.lineTo(35, 30);
    ctx.bezierCurveTo(46, 30, 52, 24, 50, 16);
    ctx.bezierCurveTo(49, 13, 44, 13, 43, 16.5);
    ctx.stroke();

    // Decorative S-scroll struts connecting sleigh hull to runner
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-29, 17);
    ctx.bezierCurveTo(-33, 22, -23, 25, -26, 30);
    ctx.moveTo(-10, 18);
    ctx.bezierCurveTo(-6, 23, -15, 25, -10, 30);
    ctx.moveTo(10, 18);
    ctx.bezierCurveTo(15, 23, 6, 25, 11, 30);
    ctx.moveTo(29, 16);
    ctx.bezierCurveTo(33, 21, 25, 25, 31, 30);
    ctx.stroke();

    // Bright chrome highlight pass over silver metalwork
    ctx.strokeStyle = silverGrad;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-45, 23);
    ctx.bezierCurveTo(-48, 28, -40, 30, -32, 30);
    ctx.lineTo(35, 30);
    ctx.bezierCurveTo(46, 30, 52, 24, 50, 16);
    ctx.bezierCurveTo(49, 13, 44, 13, 43, 16.5);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-29, 17);
    ctx.bezierCurveTo(-33, 22, -23, 25, -26, 30);
    ctx.moveTo(-10, 18);
    ctx.bezierCurveTo(-6, 23, -15, 25, -10, 30);
    ctx.moveTo(10, 18);
    ctx.bezierCurveTo(15, 23, 6, 25, 11, 30);
    ctx.moveTo(29, 16);
    ctx.bezierCurveTo(33, 21, 25, 25, 31, 30);
    ctx.stroke();

    ctx.restore();

    return {
      handX: x + 22 * scale,
      handY: y - 17 * scale,
      prowX: x + 40 * scale,
      prowY: y - 4 * scale,
      runnerBackX: x - 44 * scale,
      runnerBackY: y + 26 * scale
    };
  }

  function drawReinsChain(ctx, startX, startY, points, color, width, sagBase, t) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    var prevX = startX;
    var prevY = startY;
    for (var i = 0; i < points.length; i++) {
      var pt = points[i];
      var mx = (prevX + pt.x) * 0.5;
      var my = (prevY + pt.y) * 0.5 + sagBase + Math.sin(t * 4.5 + i) * 1.1;
      ctx.quadraticCurveTo(mx, my, pt.x, pt.y);
      prevX = pt.x;
      prevY = pt.y;
    }
    ctx.stroke();
    ctx.restore();
  }

  function initSleighPhysics() {
    var corridors = Array.prototype.slice.call(document.querySelectorAll('.xmas-sleigh-corridor'));
    if (!corridors.length) return;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var instances = corridors.map(function (corridor) {
      var canvas = corridor.querySelector('.xmas-sleigh-canvas');
      if (!canvas) return null;

      var w = Math.max(320, corridor.clientWidth || window.innerWidth || 1280);
      var h = Math.max(58, corridor.clientHeight || 92);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);

      return {
        corridor: corridor,
        canvas: canvas,
        ctx: canvas.getContext('2d'),
        w: w,
        h: h,
        x: Math.min(w * 0.16, 210),
        y: 0,
        vy: 0,
        pitch: 0,
        sleighLagY: 0,
        sleighLagVy: 0,
        particles: [],
        spawnAcc: 0,
        inView: true
      };
    }).filter(Boolean);

    if (!instances.length) return;

    if (typeof IntersectionObserver === 'function') {
      var io = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            for (var k = 0; k < instances.length; k++) {
              if (instances[k].corridor === entry.target) {
                instances[k].inView = entry.isIntersecting;
                break;
              }
            }
          });
        },
        { rootMargin: '80px 0px' }
      );
      instances.forEach(function (inst) { io.observe(inst.corridor); });
    }

    function resizeCorridors() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      instances.forEach(function (inst) {
        var w = Math.max(320, inst.corridor.clientWidth || window.innerWidth || 1280);
        var h = Math.max(58, inst.corridor.clientHeight || 92);
        if (inst.w !== w || inst.h !== h) {
          inst.w = w;
          inst.h = h;
          inst.canvas.width = Math.round(w * dpr);
          inst.canvas.height = Math.round(h * dpr);
        }
      });
    }

    window.addEventListener('resize', resizeCorridors, { passive: true });

    function renderRig(inst, t, dt) {
      var ctx = inst.ctx;
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, inst.w, inst.h);

      var isDesktop = inst.h >= 80;
      var sc = isDesktop ? 1.0 : 0.67;
      var baseY = inst.h * 0.56 + inst.y;
      var sleighX = inst.x;

      // 1. Physics Stardust & Soft Snow Wake behind sleigh runners
      for (var pIdx = inst.particles.length - 1; pIdx >= 0; pIdx--) {
        var p = inst.particles[pIdx];
        p.life += dt;
        if (p.life >= p.maxLife) {
          inst.particles.splice(pIdx, 1);
          continue;
        }
        p.vx *= 1 - 1.35 * dt;
        p.vy += 10 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        var pr = p.life / p.maxLife;
        var alpha = (1 - pr) * (0.65 + 0.35 * Math.sin(p.life * 20));
        if (p.color === 'gold') {
          ctx.fillStyle = 'rgba(212, 161, 42, ' + (alpha * 0.85).toFixed(3) + ')';
        } else if (p.color === 'silver') {
          ctx.fillStyle = 'rgba(148, 163, 184, ' + (alpha * 0.72).toFixed(3) + ')';
        } else {
          ctx.fillStyle = 'rgba(185, 28, 46, ' + (alpha * 0.55).toFixed(3) + ')';
        }

        if (p.star) {
          var s = p.size * (1.2 - pr * 0.45);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - s);
          ctx.lineTo(p.x + s * 0.3, p.y - s * 0.3);
          ctx.lineTo(p.x + s, p.y);
          ctx.lineTo(p.x + s * 0.3, p.y + s * 0.3);
          ctx.lineTo(p.x, p.y + s);
          ctx.lineTo(p.x - s * 0.3, p.y + s * 0.3);
          ctx.lineTo(p.x - s, p.y);
          ctx.lineTo(p.x - s * 0.3, p.y - s * 0.3);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1 - pr * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Natural reindeer rotary gallop speed (~1.55 strides/sec: graceful, powerful, never frantic)
      var strideRate = 7.4;
      var pairOffsets = [
        { dx: 92, dy: 5.5, phase: 0.0, lead: false },
        { dx: 152, dy: 2.8, phase: 1.55, lead: false },
        { dx: 212, dy: 0.2, phase: 3.1, lead: true }
      ];

      // 2. FAR-SIDE ROW: 3 Chestnut Reindeer in 3/4 depth perspective behind near-side row
      var farAnchors = [];
      for (var f = 0; f < pairOffsets.length; f++) {
        var fp = pairOffsets[f];
        var farAnchor = drawRealisticReindeer(
          ctx,
          sleighX + (fp.dx - 9) * sc,
          baseY + (fp.dy - 6) * sc,
          sc * 0.72,
          t * strideRate + fp.phase + 0.42,
          true,
          fp.lead
        );
        farAnchors.push({ x: farAnchor.collarX, y: farAnchor.collarY });
      }

      // 3. 3D Red-and-Silver Santa Sleigh (with gentle independent spring suspension)
      var sleighPitch = inst.pitch * 0.65 + inst.sleighLagVy * 0.0022;
      var sleighAnchors = drawRealistic3DSleigh(
        ctx,
        sleighX,
        baseY + inst.sleighLagY * 0.55 - 2 * sc,
        sc,
        sleighPitch,
        t
      );

      // Far-side reins connecting Santa to back row
      drawReinsChain(
        ctx,
        sleighAnchors.handX,
        sleighAnchors.handY - 1.5 * sc,
        farAnchors,
        'rgba(100, 116, 139, 0.52)',
        Math.max(0.85, 1.0 * sc),
        4.5 * sc,
        t + 0.6
      );

      // 4. NEAR-SIDE ROW: 3 Sunlit Sculpted Chestnut Reindeer (foreground depth)
      var nearAnchors = [];
      var nearTraces = [];
      for (var n = 0; n < pairOffsets.length; n++) {
        var np = pairOffsets[n];
        var nearAnchor = drawRealisticReindeer(
          ctx,
          sleighX + np.dx * sc,
          baseY + np.dy * sc,
          sc * 0.80,
          t * strideRate + np.phase,
          false,
          np.lead
        );
        nearAnchors.push({ x: nearAnchor.collarX, y: nearAnchor.collarY });
        nearTraces.push({ x: nearAnchor.saddleX, y: nearAnchor.saddleY });
      }

      // Near-side flexing leather/crimson reins + metallic silver trace harness
      drawReinsChain(
        ctx,
        sleighAnchors.handX,
        sleighAnchors.handY,
        nearAnchors,
        'rgba(148, 28, 43, 0.78)',
        Math.max(1.0, 1.25 * sc),
        5.5 * sc,
        t
      );
      drawReinsChain(
        ctx,
        sleighAnchors.prowX,
        sleighAnchors.prowY,
        nearTraces,
        'rgba(148, 163, 184, 0.72)',
        Math.max(0.9, 1.05 * sc),
        4.2 * sc,
        t + 1.2
      );

      // Spawn subtle stardust behind runners
      if (dt > 0) {
        inst.spawnAcc += dt * 24;
        while (inst.spawnAcc >= 1) {
          inst.spawnAcc -= 1;
          if (sleighAnchors.runnerBackX > -30 && sleighAnchors.runnerBackX < inst.w + 30) {
            var rCol = Math.random();
            inst.particles.push({
              x: sleighAnchors.runnerBackX + (Math.random() - 0.5) * 10,
              y: sleighAnchors.runnerBackY + (Math.random() - 0.5) * 8,
              vx: -24 - Math.random() * 24,
              vy: (Math.random() - 0.45) * 14,
              size: 1.5 + Math.random() * 2.4,
              life: 0,
              maxLife: 0.7 + Math.random() * 0.85,
              star: Math.random() < 0.48,
              color: rCol < 0.52 ? 'gold' : (rCol < 0.82 ? 'silver' : 'crimson')
            });
          }
        }
      }
    }

    if (reduceMotion) {
      instances.forEach(function (inst) {
        inst.x = inst.w * 0.38;
        inst.y = 0;
        renderRig(inst, 0.6, 0);
      });
      return;
    }

    var lastTime = performance.now();
    var startTime = lastTime;

    function tick(now) {
      if (document.hidden) {
        lastTime = now;
        window.requestAnimationFrame(tick);
        return;
      }

      var dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      var t = (now - startTime) / 1000;

      for (var i = 0; i < instances.length; i++) {
        var inst = instances[i];
        if (!inst.inView) continue;

        var amp = inst.h >= 80 ? 5.2 : 3.0;
        var targetY = Math.sin(t * 0.95) * amp + Math.sin(t * 2.1 + 0.7) * (amp * 0.25);
        var targetVy = Math.cos(t * 0.95) * amp * 0.95 + Math.cos(t * 2.1 + 0.7) * (amp * 0.25 * 2.1);

        var ay = (targetY - inst.y) * 16 + (targetVy - inst.vy) * 5;
        inst.vy += ay * dt;
        inst.y += inst.vy * dt;

        // Smooth aerodynamic speed modulation (slight boost on gentle dip, calm climb)
        var baseVx = inst.w >= 960 ? 84 : 62;
        var vx = baseVx + Math.max(-12, Math.min(16, inst.vy * 0.85));
        inst.x += vx * dt;

        // Wrap cleanly once entire 6-reindeer formation + sleigh exits right edge
        var sc = inst.h >= 80 ? 1.0 : 0.67;
        var rigRightSpan = 252 * sc;
        var rigLeftSpan = 65 * sc;
        if (inst.x - rigLeftSpan > inst.w + 40) {
          inst.x = -rigRightSpan - 30;
          inst.particles.length = 0;
        }

        // Smooth aerodynamic flight pitch
        var desiredPitch = Math.atan2(inst.vy * 0.5, vx);
        desiredPitch = Math.max(-0.085, Math.min(0.085, desiredPitch));
        inst.pitch += (desiredPitch - inst.pitch) * Math.min(1, dt * 7);

        // Spring-damped sleigh trailing suspension behind the reindeer team
        var springAcc = (inst.y * 0.45 - inst.sleighLagY) * 22 - inst.sleighLagVy * 5.2;
        inst.sleighLagVy += springAcc * dt;
        inst.sleighLagY += inst.sleighLagVy * dt;

        renderRig(inst, t, dt);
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
