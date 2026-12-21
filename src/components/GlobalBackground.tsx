import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  depth: number;
  isSilver: boolean;
}

interface SmokeBlob {
  nx: number;
  ny: number;
  radiusScale: number;
  speedX: number;
  speedY: number;
  phase: number;
  darkness: number;
}

/**
 * GlobalBackground
 * Continuous multi-layer animated crimson/obsidian live atmosphere:
 * - Deep obsidian-burgundy radial base
 * - Drifting black smoky volumetric layers
 * - Flowing translucent crimson fabric waves with subtle silver specular edges
 * - Floating red energy ribbons
 * - Depth-sorted glowing particles with zero loop seams
 */
export const GlobalBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { isLight } = useTheme();
  const isLightRef = useRef(isLight);
  isLightRef.current = isLight;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motionScale = prefersReducedMotion ? 0.2 : 1;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    // Smooth pointer parallax target
    let targetPx = 0;
    let targetPy = 0;
    let currentPx = 0;
    let currentPy = 0;

    const handlePointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetPx = nx * 24;
      targetPy = ny * 18;
    };

    const particles: EmberParticle[] = Array.from({ length: 58 }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.012,
      vy: -(0.008 + Math.random() * 0.018),
      size: 0.9 + Math.random() * 2.2,
      alpha: 0.2 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      depth: 0.4 + Math.random() * 0.9,
      isSilver: idx % 5 === 0,
    }));

    const smokeBlobs: SmokeBlob[] = [
      { nx: 0.2, ny: 0.3, radiusScale: 0.46, speedX: 0.11, speedY: 0.08, phase: 0.4, darkness: 0.72 },
      { nx: 0.75, ny: 0.25, radiusScale: 0.52, speedX: 0.09, speedY: 0.12, phase: 2.1, darkness: 0.68 },
      { nx: 0.5, ny: 0.78, radiusScale: 0.58, speedX: 0.07, speedY: 0.1, phase: 4.0, darkness: 0.78 },
      { nx: 0.15, ny: 0.85, radiusScale: 0.44, speedX: 0.13, speedY: 0.06, phase: 1.5, darkness: 0.7 },
    ];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const drawFabricWave = (
      t: number,
      baseYRatio: number,
      amp: number,
      freq: number,
      speed: number,
      thickness: number,
      topColor: string,
      bottomColor: string,
      rimAlpha: number,
      parallaxFactor: number
    ) => {
      const baseY = height * baseYRatio + currentPy * parallaxFactor;
      const step = Math.max(24, Math.floor(width / 36));

      ctx.beginPath();
      const topPoints: Array<{ x: number; y: number }> = [];

      for (let x = -step; x <= width + step; x += step) {
        const nx = (x + currentPx * parallaxFactor) / Math.max(1, width);
        const y =
          baseY +
          Math.sin(nx * freq + t * speed) * amp +
          Math.cos(nx * (freq * 1.7) - t * speed * 0.72) * (amp * 0.45) +
          Math.sin(nx * (freq * 0.55) + t * speed * 0.35) * (amp * 0.3);
        topPoints.push({ x, y });
      }

      if (topPoints.length < 2) return;

      ctx.moveTo(topPoints[0].x, topPoints[0].y);
      for (let i = 1; i < topPoints.length - 1; i++) {
        const xc = (topPoints[i].x + topPoints[i + 1].x) * 0.5;
        const yc = (topPoints[i].y + topPoints[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(topPoints[i].x, topPoints[i].y, xc, yc);
      }
      const last = topPoints[topPoints.length - 1];
      ctx.lineTo(last.x, last.y);

      // Specular metallic crimson-silver silk edge
      ctx.strokeStyle = `rgba(216, 210, 197, ${rimAlpha})`;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Close translucent fabric body downward
      ctx.lineTo(width + step, baseY + thickness);
      ctx.lineTo(-step, baseY + thickness);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, baseY - amp, 0, baseY + thickness);
      grad.addColorStop(0, topColor);
      grad.addColorStop(0.55, bottomColor);
      grad.addColorStop(1, 'rgba(5, 5, 6, 0)');
      ctx.fillStyle = grad;
      ctx.fill();
    };

    const drawCircuitTraces = (t: number) => {
      const traceAlpha = 0.16;
      const nodes: Array<Array<[number, number]>> = [
        [
          [0, height * 0.14],
          [width * 0.18, height * 0.14],
          [width * 0.24, height * 0.22],
          [width * 0.36, height * 0.22],
        ],
        [
          [width, height * 0.18],
          [width * 0.84, height * 0.18],
          [width * 0.77, height * 0.27],
          [width * 0.65, height * 0.27],
        ],
        [
          [0, height * 0.82],
          [width * 0.22, height * 0.82],
          [width * 0.29, height * 0.74],
          [width * 0.38, height * 0.74],
        ],
        [
          [width, height * 0.86],
          [width * 0.79, height * 0.86],
          [width * 0.72, height * 0.77],
          [width * 0.62, height * 0.77],
        ],
      ];

      ctx.save();
      ctx.lineWidth = 1.1;
      nodes.forEach((pts, idx) => {
        const grad = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[3][0], pts[3][1]);
        grad.addColorStop(0, `rgba(226, 232, 240, ${traceAlpha})`);
        grad.addColorStop(0.55, 'rgba(181, 18, 42, 0.24)');
        grad.addColorStop(1, 'rgba(24, 21, 24, 0.04)');
        ctx.strokeStyle = grad;
        ctx.beginPath();
        pts.forEach(([x, y], pIdx) => {
          const ox = x + currentPx * 0.25;
          const oy = y + currentPy * 0.25;
          if (pIdx === 0) ctx.moveTo(ox, oy);
          else ctx.lineTo(ox, oy);
        });
        ctx.stroke();

        // Subtle glowing crimson node pulse at segment end
        const end = pts[2];
        const nx = end[0] + currentPx * 0.25;
        const ny = end[1] + currentPy * 0.25;
        const glow = 0.55 + 0.45 * Math.sin(t * 1.4 + idx);
        ctx.fillStyle = `rgba(181, 18, 42, ${0.42 * glow})`;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });

      // Subtle crosshair HUD markers
      ctx.strokeStyle = 'rgba(24, 21, 24, 0.14)';
      ctx.lineWidth = 1;
      const markers: Array<[number, number]> = [
        [width * 0.3, height * 0.44],
        [width * 0.92, height * 0.44],
      ];
      for (const [mx, my] of markers) {
        const x = mx + currentPx * 0.2;
        const y = my + currentPy * 0.2;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.moveTo(x, y - 6);
        ctx.lineTo(x, y + 6);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawEnergyRibbon = (
      t: number,
      yRatio: number,
      amp: number,
      freq: number,
      speed: number,
      phaseOffset: number,
      alpha: number,
      lineWidth: number,
      lightMode: boolean
    ) => {
      const step = Math.max(20, Math.floor(width / 44));
      const baseY = height * yRatio + currentPy * 0.65;

      ctx.beginPath();
      for (let x = -step; x <= width + step; x += step) {
        const nx = x / Math.max(1, width);
        const y =
          baseY +
          Math.sin(nx * freq + t * speed + phaseOffset) * amp +
          Math.sin(nx * (freq * 2.1) - t * speed * 0.6 + phaseOffset) * (amp * 0.28);
        if (x === -step) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      const ribbonGrad = ctx.createLinearGradient(0, 0, width, 0);
      if (lightMode) {
        ribbonGrad.addColorStop(0, 'rgba(181, 18, 42, 0)');
        ribbonGrad.addColorStop(0.25, `rgba(181, 18, 42, ${alpha * 0.42})`);
        ribbonGrad.addColorStop(0.5, `rgba(225, 29, 56, ${alpha * 0.55})`);
        ribbonGrad.addColorStop(0.75, `rgba(110, 96, 102, ${alpha * 0.28})`);
        ribbonGrad.addColorStop(1, 'rgba(181, 18, 42, 0)');
      } else {
        ribbonGrad.addColorStop(0, 'rgba(181, 18, 42, 0)');
        ribbonGrad.addColorStop(0.22, `rgba(181, 18, 42, ${alpha * 0.7})`);
        ribbonGrad.addColorStop(0.5, `rgba(225, 29, 56, ${alpha})`);
        ribbonGrad.addColorStop(0.78, `rgba(216, 210, 197, ${alpha * 0.42})`);
        ribbonGrad.addColorStop(1, 'rgba(48, 0, 9, 0)');
      }

      ctx.strokeStyle = ribbonGrad;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const lightMode = isLightRef.current;

      if (!document.hidden) {
        elapsed += rawDt * motionScale;

        // Smooth parallax interpolation
        const ease = 1 - Math.exp(-rawDt * 3.5);
        currentPx += (targetPx - currentPx) * ease;
        currentPy += (targetPy - currentPy) * ease;

        const breath = 0.88 + 0.12 * Math.sin(elapsed * 0.35);
        const focalX = width * 0.54 + currentPx * 0.9;
        const focalY = height * 0.42 + currentPy * 0.9;
        const maxDim = Math.max(width, height);

        if (lightMode) {
          // Authentic Light Mode: Warm Alabaster-Pearl Base + Brand Crimson Silk Waves
          ctx.fillStyle = '#f3efe9';
          ctx.fillRect(0, 0, width, height);

          const pearlGrad = ctx.createRadialGradient(
            width * 0.52 + currentPx * 0.35,
            height * 0.44 + currentPy * 0.35,
            maxDim * 0.04,
            width * 0.52,
            height * 0.44,
            maxDim * 0.88
          );
          pearlGrad.addColorStop(0, '#ffffff');
          pearlGrad.addColorStop(0.52, '#f5f0e9');
          pearlGrad.addColorStop(1, '#e6ded3');
          ctx.fillStyle = pearlGrad;
          ctx.fillRect(0, 0, width, height);

          // Soft blush-crimson focal aura matching Dark Mode identity
          const crimsonAura = ctx.createRadialGradient(
            width * 0.55 + currentPx * 0.75,
            height * 0.48 + currentPy * 0.75,
            0,
            width * 0.55,
            height * 0.48,
            maxDim * 0.52
          );
          crimsonAura.addColorStop(0, `rgba(200, 16, 46, ${0.09 * breath})`);
          crimsonAura.addColorStop(0.55, `rgba(181, 18, 42, ${0.04 * breath})`);
          crimsonAura.addColorStop(1, 'rgba(243, 239, 233, 0)');
          ctx.fillStyle = crimsonAura;
          ctx.fillRect(0, 0, width, height);

          drawCircuitTraces(elapsed);

          drawFabricWave(
            elapsed,
            0.46,
            height * 0.058,
            3.2,
            0.25,
            height * 0.34,
            'rgba(181, 18, 42, 0.075)',
            'rgba(225, 29, 56, 0.045)',
            0.09,
            0.4
          );
          drawFabricWave(
            elapsed + 4.8,
            0.62,
            height * 0.068,
            2.8,
            0.2,
            height * 0.38,
            'rgba(120, 108, 114, 0.065)',
            'rgba(181, 18, 42, 0.04)',
            0.08,
            0.65
          );

          drawEnergyRibbon(elapsed, 0.24, height * 0.038, 3.6, 0.36, 0.0, 0.34, 1.2, true);
          drawEnergyRibbon(elapsed, 0.56, height * 0.052, 2.9, 0.3, 2.3, 0.38, 1.4, true);
          drawEnergyRibbon(elapsed, 0.8, height * 0.04, 4.4, 0.42, 4.7, 0.26, 1.0, true);
        } else {
          // Original Dark Mode: Deep Obsidian + Crimson Burgundy Base
          ctx.fillStyle = '#050506';
          ctx.fillRect(0, 0, width, height);

          const baseGlow = ctx.createRadialGradient(
            focalX,
            focalY,
            maxDim * 0.04,
            focalX,
            focalY,
            maxDim * 0.78
          );
          baseGlow.addColorStop(0, `rgba(181, 18, 42, ${0.21 * breath})`);
          baseGlow.addColorStop(0.35, `rgba(48, 0, 9, ${0.55 * breath})`);
          baseGlow.addColorStop(0.75, 'rgba(15, 3, 6, 0.45)');
          baseGlow.addColorStop(1, 'rgba(5, 5, 6, 0.96)');
          ctx.fillStyle = baseGlow;
          ctx.fillRect(0, 0, width, height);

          // Secondary metallic reflection sweep
          const reflectionGrad = ctx.createLinearGradient(0, 0, width, height);
          const sweepShift = 0.45 + 0.08 * Math.sin(elapsed * 0.24);
          reflectionGrad.addColorStop(0, 'rgba(5, 5, 6, 0)');
          reflectionGrad.addColorStop(sweepShift, 'rgba(216, 210, 197, 0.025)');
          reflectionGrad.addColorStop(Math.min(1, sweepShift + 0.14), 'rgba(181, 18, 42, 0.05)');
          reflectionGrad.addColorStop(1, 'rgba(5, 5, 6, 0)');
          ctx.fillStyle = reflectionGrad;
          ctx.fillRect(0, 0, width, height);

          // 2. Flowing Translucent Crimson Fabric Waves
          drawFabricWave(
            elapsed,
            0.32,
            height * 0.065,
            3.4,
            0.26,
            height * 0.46,
            'rgba(181, 18, 42, 0.14)',
            'rgba(48, 0, 9, 0.26)',
            0.07,
            0.35
          );
          drawFabricWave(
            elapsed + 4.2,
            0.48,
            height * 0.08,
            2.8,
            0.21,
            height * 0.5,
            'rgba(225, 29, 56, 0.1)',
            'rgba(48, 0, 9, 0.34)',
            0.09,
            0.6
          );
          drawFabricWave(
            elapsed + 9.7,
            0.66,
            height * 0.075,
            3.9,
            0.3,
            height * 0.42,
            'rgba(140, 10, 32, 0.16)',
            'rgba(16, 3, 6, 0.36)',
            0.06,
            0.85
          );

          // 3. Deep Black Smoky Volumetric Layers
          for (const blob of smokeBlobs) {
            const sx =
              width * (blob.nx + 0.08 * Math.sin(elapsed * blob.speedX + blob.phase)) +
              currentPx * 0.45;
            const sy =
              height * (blob.ny + 0.07 * Math.cos(elapsed * blob.speedY + blob.phase)) +
              currentPy * 0.45;
            const r = maxDim * blob.radiusScale;
            const smoke = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
            smoke.addColorStop(0, `rgba(5, 5, 6, ${blob.darkness})`);
            smoke.addColorStop(0.55, `rgba(8, 3, 5, ${blob.darkness * 0.45})`);
            smoke.addColorStop(1, 'rgba(5, 5, 6, 0)');
            ctx.fillStyle = smoke;
            ctx.fillRect(0, 0, width, height);
          }

          // 4. Floating Red Energy Ribbons
          drawEnergyRibbon(elapsed, 0.24, height * 0.05, 4.2, 0.44, 0.0, 0.36, 1.4, false);
          drawEnergyRibbon(elapsed, 0.56, height * 0.065, 3.1, 0.34, 2.3, 0.42, 1.8, false);
          drawEnergyRibbon(elapsed, 0.78, height * 0.045, 5.0, 0.52, 4.7, 0.28, 1.1, false);
        }

        // 5. Subtle Glowing Particles
        for (const p of particles) {
          p.x += p.vx * rawDt * motionScale + Math.sin(elapsed * 0.9 + p.phase) * 0.00018 * motionScale;
          p.y += p.vy * rawDt * motionScale;

          if (p.y < -0.04) {
            p.y = 1.04;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;

          const px = p.x * width + currentPx * p.depth;
          const py = p.y * height + currentPy * p.depth;
          const pulse = 0.55 + 0.45 * Math.sin(elapsed * 1.6 + p.phase);
          const finalAlpha = p.alpha * pulse;

          const glowRadius = p.size * 5.2;
          const pGrad = ctx.createRadialGradient(px, py, 0, px, py, glowRadius);
          if (lightMode) {
            if (p.isSilver) {
              pGrad.addColorStop(0, `rgba(92, 82, 88, ${finalAlpha * 0.42})`);
              pGrad.addColorStop(0.45, `rgba(181, 18, 42, ${finalAlpha * 0.22})`);
              pGrad.addColorStop(1, 'rgba(243, 239, 233, 0)');
            } else {
              pGrad.addColorStop(0, `rgba(200, 16, 46, ${finalAlpha * 0.52})`);
              pGrad.addColorStop(0.45, `rgba(181, 18, 42, ${finalAlpha * 0.2})`);
              pGrad.addColorStop(1, 'rgba(243, 239, 233, 0)');
            }
          } else if (p.isSilver) {
            pGrad.addColorStop(0, `rgba(216, 210, 197, ${finalAlpha})`);
            pGrad.addColorStop(0.35, `rgba(181, 18, 42, ${finalAlpha * 0.45})`);
            pGrad.addColorStop(1, 'rgba(5, 5, 6, 0)');
          } else {
            pGrad.addColorStop(0, `rgba(225, 29, 56, ${finalAlpha})`);
            pGrad.addColorStop(0.45, `rgba(181, 18, 42, ${finalAlpha * 0.35})`);
            pGrad.addColorStop(1, 'rgba(5, 5, 6, 0)');
          }

          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        // 6. Subtle Edge Vignette for crisp foreground contrast
        const vignette = ctx.createRadialGradient(
          width * 0.5,
          height * 0.5,
          maxDim * 0.25,
          width * 0.5,
          height * 0.5,
          maxDim * 0.82
        );
        vignette.addColorStop(0, 'rgba(5, 5, 6, 0)');
        vignette.addColorStop(1, lightMode ? 'rgba(62, 34, 40, 0.08)' : 'rgba(5, 5, 6, 0.62)');
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, width, height);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        display: 'block',
      }}
    />
  );
};
