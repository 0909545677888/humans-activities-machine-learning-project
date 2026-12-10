(() => {
  'use strict';

  const canvas = document.getElementById('trace-canvas');
  const getStartedBtn = document.getElementById('get-started-btn');
  const rippleLayer = getStartedBtn ? getStartedBtn.querySelector('.btn-ripple-layer') : null;
  const statusEl = document.getElementById('action-status');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Public hook for wiring the subsequent model workspace / router
  const handlers = new Set();
  window.TraceApp = {
    onGetStarted(callback) {
      if (typeof callback === 'function') {
        handlers.add(callback);
      }
      return () => handlers.delete(callback);
    }
  };

  let spawnCanvasPulse = () => {};
  let boostEnergy = () => {};
  let setTargetEnergy = () => {};

  // --- Kinetic Trace Canvas Engine ---
  if (canvas) {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      let width = 0;
      let height = 0;
      let dpr = 1;
      let animId = null;
      let time = 0;
      let lastTimestamp = 0;

      let pointerX = 0;
      let pointerY = 0;
      let targetPointerX = 0;
      let targetPointerY = 0;

      let energy = 1;
      let targetEnergy = 1;
      const pulses = [];

      // Periodic triaxial-inspired orbital trajectories (0..2PI closes seamlessly)
      const streams = [
        {
          color: '201, 74, 41',   // Signal Vermilion #C94A29
          ghostAlpha: 0.14,
          activeAlpha: 0.72,
          width: 2.2,
          headRadius: 3.8,
          hasReticle: true,
          speed: 0.42,
          tailSpan: 2.65,
          steps: 100,
          ampX: 0.37,
          ampY: 0.28,
          tilt: -0.24,
          phase: 0.35,
          harmonicX: 0.08,
          harmonicY: -0.14
        },
        {
          color: '27, 94, 87',    // Deep Pine #1B5E57
          ghostAlpha: 0.12,
          activeAlpha: 0.58,
          width: 1.8,
          headRadius: 3.1,
          hasReticle: true,
          speed: -0.31,
          tailSpan: 2.5,
          steps: 92,
          ampX: 0.33,
          ampY: 0.24,
          tilt: 0.26,
          phase: 2.15,
          harmonicX: -0.06,
          harmonicY: 0.16
        },
        {
          color: '150, 143, 129', // Warm Architectural Slate #968F81
          ghostAlpha: 0.09,
          activeAlpha: 0.34,
          width: 1.3,
          headRadius: 2.2,
          hasReticle: false,
          speed: 0.22,
          tailSpan: 2.8,
          steps: 80,
          ampX: 0.41,
          ampY: 0.18,
          tilt: 0.05,
          phase: 4.3,
          harmonicX: 0.09,
          harmonicY: 0.1
        }
      ];

      function resizeCanvas() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = window.innerWidth;
        height = window.innerHeight;
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (prefersReducedMotion.matches) {
          drawFrame(1.85);
        }
      }

      function getStreamRadii(stream) {
        const isNarrow = width < 640;
        const maxSafeX = (width * (isNarrow ? 0.42 : 0.44)) / 1.24;
        const maxSafeY = (height * (isNarrow ? 0.32 : 0.37)) / 1.24;

        const rx = Math.min(width * stream.ampX, maxSafeX);
        const ry = Math.min(height * stream.ampY, maxSafeY, isNarrow ? width * 0.54 : Infinity);

        return { rx, ry };
      }

      function sampleTrajectory(stream, u) {
        const cx = width * 0.5 + pointerX * 14;
        const cy = height * 0.5 + pointerY * 11;
        const { rx, ry } = getStreamRadii(stream);

        const rawX =
          Math.sin(u + stream.phase) * rx +
          Math.sin((u + stream.phase) * 3) * (rx * stream.harmonicX);
        const rawY =
          Math.cos(u + stream.phase) * ry +
          Math.cos((u + stream.phase) * 2) * (ry * stream.harmonicY);

        const cosTilt = Math.cos(stream.tilt);
        const sinTilt = Math.sin(stream.tilt);

        return {
          x: cx + rawX * cosTilt - rawY * sinTilt,
          y: cy + rawX * sinTilt + rawY * cosTilt
        };
      }

      function drawDatumAxes() {
        const cx = width * 0.5 + pointerX * 6;
        const cy = height * 0.5 + pointerY * 5;
        const spanX = Math.min(width * 0.45, 580);
        const spanY = Math.min(height * 0.39, 360);

        ctx.save();
        ctx.strokeStyle = 'rgba(182, 174, 158, 0.32)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 6]);

        // Horizontal datum line
        ctx.beginPath();
        ctx.moveTo(cx - spanX, cy);
        ctx.lineTo(cx + spanX, cy);
        ctx.stroke();

        // Vertical datum line
        ctx.beginPath();
        ctx.moveTo(cx, cy - spanY);
        ctx.lineTo(cx, cy + spanY);
        ctx.stroke();

        // Subtle axis end-ticks
        ctx.setLineDash([]);
        ctx.strokeStyle = 'rgba(168, 160, 144, 0.45)';
        const tick = 5;

        ctx.beginPath();
        ctx.moveTo(cx - spanX, cy - tick);
        ctx.lineTo(cx - spanX, cy + tick);
        ctx.moveTo(cx + spanX, cy - tick);
        ctx.lineTo(cx + spanX, cy + tick);
        ctx.moveTo(cx - tick, cy - spanY);
        ctx.lineTo(cx + tick, cy - spanY);
        ctx.moveTo(cx - tick, cy + spanY);
        ctx.lineTo(cx + tick, cy + spanY);
        ctx.stroke();
        ctx.restore();
      }

      function drawStream(stream, t) {
        // 1. Persistent full-cycle orbital ghost path
        const ghostSegments = 128;
        ctx.beginPath();
        for (let i = 0; i <= ghostSegments; i += 1) {
          const u = (i / ghostSegments) * Math.PI * 2;
          const pt = sampleTrajectory(stream, u);
          if (i === 0) {
            ctx.moveTo(pt.x, pt.y);
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${stream.color}, ${stream.ghostAlpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // 2. Active sweeping kinetic tail
        const points = [];
        const headU = t * stream.speed;
        const direction = stream.speed >= 0 ? 1 : -1;
        const dt = stream.tailSpan / stream.steps;

        for (let i = 0; i <= stream.steps; i += 1) {
          const u = headU - direction * (stream.steps - i) * dt;
          points.push(sampleTrajectory(stream, u));
        }

        for (let i = 1; i < points.length; i += 1) {
          const progress = i / (points.length - 1);
          const easedAlpha = Math.pow(progress, 1.55) * stream.activeAlpha;

          ctx.beginPath();
          ctx.moveTo(points[i - 1].x, points[i - 1].y);
          ctx.lineTo(points[i].x, points[i].y);
          ctx.strokeStyle = `rgba(${stream.color}, ${easedAlpha.toFixed(3)})`;
          ctx.lineWidth = stream.width * (0.4 + 0.6 * progress);
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        // 3. Subtle sampled motion breadcrumb nodes along the tail
        if (stream.hasReticle) {
          const sampleOffsets = [0.68, 0.84];
          for (const ratio of sampleOffsets) {
            const idx = Math.floor((points.length - 1) * ratio);
            const pt = points[idx];
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 1.6, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${stream.color}, ${(stream.activeAlpha * 0.55).toFixed(3)})`;
            ctx.fill();
          }
        }

        // 4. Leading beacon node + precision reticle
        const head = points[points.length - 1];

        ctx.beginPath();
        ctx.arc(head.x, head.y, stream.headRadius * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${stream.color}, ${(stream.activeAlpha * 0.2).toFixed(3)})`;
        ctx.fill();

        if (stream.hasReticle) {
          ctx.beginPath();
          ctx.arc(head.x, head.y, stream.headRadius * 2.35, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${stream.color}, ${(stream.activeAlpha * 0.45).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(head.x, head.y, stream.headRadius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${stream.color}, ${Math.min(stream.activeAlpha + 0.24, 0.96).toFixed(3)})`;
        ctx.fill();
      }

      function drawPulses(deltaSec) {
        for (let i = pulses.length - 1; i >= 0; i -= 1) {
          const p = pulses[i];
          p.progress += deltaSec / p.duration;
          if (p.progress >= 1) {
            pulses.splice(i, 1);
            continue;
          }

          const easeOut = 1 - Math.pow(1 - p.progress, 3);
          const radius = p.startRadius + (p.maxRadius - p.startRadius) * easeOut;
          const opacity = (1 - p.progress) * 0.42;

          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(201, 74, 41, ${opacity.toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }

      function drawFrame(t, deltaSec = 0) {
        ctx.clearRect(0, 0, width, height);

        drawDatumAxes();

        for (let i = streams.length - 1; i >= 0; i -= 1) {
          drawStream(streams[i], t);
        }

        if (pulses.length > 0) {
          drawPulses(deltaSec);
        }
      }

      function tick(timestamp) {
        if (!lastTimestamp) {
          lastTimestamp = timestamp;
        }
        const deltaSec = Math.min((timestamp - lastTimestamp) / 1000, 0.05);
        lastTimestamp = timestamp;

        pointerX += (targetPointerX - pointerX) * 0.06;
        pointerY += (targetPointerY - pointerY) * 0.06;
        energy += (targetEnergy - energy) * 0.07;

        time += deltaSec * energy;
        drawFrame(time, deltaSec);

        animId = window.requestAnimationFrame(tick);
      }

      spawnCanvasPulse = (originX, originY) => {
        if (prefersReducedMotion.matches) {
          return;
        }
        pulses.push({
          x: originX,
          y: originY,
          startRadius: 24,
          maxRadius: Math.min(Math.max(width, height) * 0.42, 360),
          progress: 0,
          duration: 0.95
        });
      };

      boostEnergy = (immediate, nextTarget) => {
        energy = immediate;
        targetEnergy = nextTarget;
      };

      setTargetEnergy = (value) => {
        targetEnergy = value;
      };

      window.addEventListener('resize', resizeCanvas, { passive: true });

      window.addEventListener(
        'pointermove',
        (event) => {
          if (width === 0 || height === 0) return;
          targetPointerX = (event.clientX / width - 0.5) * 2;
          targetPointerY = (event.clientY / height - 0.5) * 2;
        },
        { passive: true }
      );

      const handleMotionPreference = () => {
        if (animId !== null) {
          window.cancelAnimationFrame(animId);
          animId = null;
        }
        if (prefersReducedMotion.matches) {
          drawFrame(1.85);
        } else {
          lastTimestamp = 0;
          animId = window.requestAnimationFrame(tick);
        }
      };

      prefersReducedMotion.addEventListener('change', handleMotionPreference);

      resizeCanvas();
      handleMotionPreference();
    }
  }

  // --- CTA Button Feedback & Routing Hook ---
  if (getStartedBtn) {
    let statusTimeout = null;

    getStartedBtn.addEventListener('pointerenter', () => setTargetEnergy(1.55));
    getStartedBtn.addEventListener('pointerleave', () => setTargetEnergy(1));
    getStartedBtn.addEventListener('focus', () => setTargetEnergy(1.4));
    getStartedBtn.addEventListener('blur', () => setTargetEnergy(1));

    getStartedBtn.addEventListener('click', (event) => {
      const rect = getStartedBtn.getBoundingClientRect();
      const isKeyboard = event.detail === 0;
      const localX = isKeyboard ? rect.width / 2 : event.clientX - rect.left;
      const localY = isKeyboard ? rect.height / 2 : event.clientY - rect.top;

      // Crisp internal button ripple
      if (rippleLayer && !prefersReducedMotion.matches) {
        const ripple = document.createElement('span');
        ripple.className = 'btn-ripple';
        const diameter = Math.max(rect.width, rect.height);
        ripple.style.width = `${diameter}px`;
        ripple.style.height = `${diameter}px`;
        ripple.style.left = `${localX}px`;
        ripple.style.top = `${localY}px`;
        rippleLayer.appendChild(ripple);
        ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
      }

      // Canvas pulse originating from the button center
      spawnCanvasPulse(rect.left + rect.width / 2, rect.top + rect.height / 2);

      // Tactile kinetic surge
      boostEnergy(2.4, 1.15);

      getStartedBtn.classList.add('is-activated');
      if (statusEl) {
        statusEl.textContent = 'Opening activity workspace...';
        statusEl.classList.add('is-visible');
      }

      const payload = { timestamp: Date.now(), source: 'get-started' };
      window.dispatchEvent(new CustomEvent('trace:get-started', { detail: payload }));
      handlers.forEach((fn) => {
        try {
          fn(payload);
        } catch (err) {
          console.error('TraceApp onGetStarted handler error:', err);
        }
      });

      window.clearTimeout(statusTimeout);
      const navDelay = prefersReducedMotion.matches ? 40 : 260;
      statusTimeout = window.setTimeout(() => {
        window.location.href = 'analyze.html';
      }, navDelay);
    });
  }
})();
