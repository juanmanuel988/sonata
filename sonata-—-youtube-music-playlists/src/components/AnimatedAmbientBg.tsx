import React, { useEffect, useRef } from 'react';

interface AnimatedAmbientBgProps {
  active: boolean;
  isLoreMode: boolean;
  isLightMode: boolean;
}

interface StarParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  hueType: 0 | 1 | 2;
}

export const AnimatedAmbientBg: React.FC<AnimatedAmbientBgProps> = ({
  active,
  isLoreMode,
  isLightMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particleCount = Math.min(48, Math.max(24, Math.floor((width * height) / 32000)));
    const stars: StarParticle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.14,
      vy: -0.05 - Math.random() * 0.12,
      alpha: 0.18 + Math.random() * 0.42,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 0.008 + Math.random() * 0.014,
      hueType: (i % 3) as 0 | 1 | 2,
    }));

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    let time = 0;
    const render = () => {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      time += 0.004;
      ctx.clearRect(0, 0, width, height);

      // Gentle drifting aurora ribbon
      const ax1 = width * (0.28 + Math.sin(time * 0.65) * 0.14);
      const ay1 = height * (0.24 + Math.cos(time * 0.45) * 0.09);
      const g1 = ctx.createRadialGradient(ax1, ay1, 10, ax1, ay1, Math.max(width, height) * 0.42);
      if (isLoreMode) {
        g1.addColorStop(0, 'rgba(92, 216, 238, 0.12)');
        g1.addColorStop(0.5, 'rgba(127, 72, 200, 0.08)');
        g1.addColorStop(1, 'rgba(15, 12, 27, 0)');
      } else if (isLightMode) {
        g1.addColorStop(0, 'rgba(205, 165, 105, 0.12)');
        g1.addColorStop(1, 'rgba(244, 241, 235, 0)');
      } else {
        g1.addColorStop(0, 'rgba(255, 255, 255, 0.045)');
        g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const ax2 = width * (0.74 + Math.cos(time * 0.5) * 0.12);
      const ay2 = height * (0.68 + Math.sin(time * 0.55) * 0.1);
      const g2 = ctx.createRadialGradient(ax2, ay2, 10, ax2, ay2, Math.max(width, height) * 0.36);
      if (isLoreMode) {
        g2.addColorStop(0, 'rgba(243, 226, 184, 0.08)');
        g2.addColorStop(0.55, 'rgba(127, 72, 200, 0.06)');
        g2.addColorStop(1, 'rgba(15, 12, 27, 0)');
      } else if (isLightMode) {
        g2.addColorStop(0, 'rgba(120, 145, 185, 0.09)');
        g2.addColorStop(1, 'rgba(244, 241, 235, 0)');
      } else {
        g2.addColorStop(0, 'rgba(127, 72, 200, 0.06)');
        g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      // Slow drifting subtle star particles
      for (const s of stars) {
        s.x += s.vx;
        s.y += s.vy;
        s.twinklePhase += s.twinkleSpeed;
        if (s.y < -6) {
          s.y = height + 6;
          s.x = Math.random() * width;
        }
        if (s.x < -6) s.x = width + 6;
        if (s.x > width + 6) s.x = -6;

        const twinkle = 0.55 + Math.sin(s.twinklePhase) * 0.45;
        const finalAlpha = s.alpha * twinkle;

        if (isLoreMode) {
          ctx.fillStyle =
            s.hueType === 0
              ? `rgba(92, 216, 238, ${finalAlpha})`
              : s.hueType === 1
                ? `rgba(243, 226, 184, ${finalAlpha})`
                : `rgba(167, 130, 235, ${finalAlpha})`;
        } else if (isLightMode) {
          ctx.fillStyle = `rgba(93, 86, 78, ${finalAlpha * 0.45})`;
        } else {
          ctx.fillStyle = `rgba(240, 240, 248, ${finalAlpha * 0.65})`;
        }

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [active, isLoreMode, isLightMode]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
};
