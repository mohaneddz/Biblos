import { useEffect } from "react";
import type { ParticleKind } from "../../data/biomeScenes";
import { useOnScreen, useReducedMotion } from "../../hooks/useAmbientMotion";

type Particle = { x: number; y: number; size: number; speed: number; phase: number; depth: number };

type Recipe = {
  count: number;
  size: [number, number];
  /** Pixels per second. Negative rises. */
  fall: [number, number];
  drift: number;
  sway: number;
  color: string;
};

const RECIPES: Record<ParticleKind, Recipe> = {
  pollen: { count: 38, size: [1, 2.6], fall: [-9, -3], drift: 11, sway: 16, color: "255, 236, 176" },
  rain: { count: 80, size: [0.7, 1.3], fall: [420, 640], drift: -40, sway: 0, color: "214, 232, 222" },
  snow: { count: 60, size: [1.2, 3.6], fall: [16, 46], drift: 9, sway: 18, color: "255, 255, 255" },
  bubbles: { count: 30, size: [1.6, 6], fall: [-52, -18], drift: 0, sway: 12, color: "222, 246, 250" },
  marineSnow: { count: 66, size: [0.7, 2.1], fall: [5, 15], drift: 4, sway: 9, color: "206, 226, 236" },
  sand: { count: 70, size: [0.6, 1.8], fall: [2, 13], drift: 130, sway: 8, color: "255, 214, 164" },
  fireflies: { count: 24, size: [1.4, 2.8], fall: [-5, 5], drift: 5, sway: 28, color: "228, 246, 140" },
  leaves: { count: 18, size: [5, 10], fall: [22, 44], drift: 15, sway: 42, color: "222, 128, 58" },
};

const between = ([min, max]: [number, number], t: number) => min + (max - min) * t;

function draw(
  context: CanvasRenderingContext2D,
  kind: ParticleKind,
  recipe: Recipe,
  particle: Particle,
  x: number,
  time: number,
) {
  const alpha = 0.35 + particle.depth * 0.5;
  const fill = (a: number) => `rgba(${recipe.color}, ${a.toFixed(3)})`;

  if (kind === "rain") {
    context.strokeStyle = fill(alpha * 0.42);
    context.lineWidth = particle.size;
    context.beginPath();
    context.moveTo(x, particle.y);
    context.lineTo(x - 1.4, particle.y + 13 + particle.depth * 14);
    context.stroke();
    return;
  }

  if (kind === "bubbles") {
    context.strokeStyle = fill(alpha * 0.85);
    context.lineWidth = 1;
    context.beginPath();
    context.arc(x, particle.y, particle.size, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = fill(alpha * 0.8);
    context.beginPath();
    context.arc(x - particle.size * 0.35, particle.y - particle.size * 0.35, particle.size * 0.22, 0, Math.PI * 2);
    context.fill();
    return;
  }

  if (kind === "leaves") {
    const spin = time * 0.9 + particle.phase;
    context.save();
    context.translate(x, particle.y);
    context.rotate(Math.sin(spin) * 1.3);
    context.scale(1, 0.35 + Math.abs(Math.cos(spin)) * 0.65);
    context.fillStyle = fill(alpha + 0.12);
    context.beginPath();
    context.moveTo(-particle.size, 0);
    context.quadraticCurveTo(0, -particle.size * 0.8, particle.size, 0);
    context.quadraticCurveTo(0, particle.size * 0.8, -particle.size, 0);
    context.fill();
    context.restore();
    return;
  }

  const pulse = kind === "fireflies" ? Math.max(0, Math.sin(time * 1.7 + particle.phase)) : 1;
  if (kind === "fireflies") {
    context.fillStyle = fill(alpha * 0.2 * pulse);
    context.beginPath();
    context.arc(x, particle.y, particle.size * 4.5, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = fill(alpha * pulse);
  context.beginPath();
  context.arc(x, particle.y, particle.size, 0, Math.PI * 2);
  context.fill();
}

/** Weather and drifting life for a habitat. Stops completely off screen or under reduced motion. */
export function AmbientParticles({ kind, className = "" }: { kind: ParticleKind; className?: string }) {
  const [canvasRef, onScreen] = useOnScreen<HTMLCanvasElement>();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !onScreen || reducedMotion) return;

    const recipe = RECIPES[kind];
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const particles: Particle[] = Array.from({ length: recipe.count }, () => {
      const depth = Math.random();
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        size: between(recipe.size, depth),
        speed: between(recipe.fall, Math.random()),
        phase: Math.random() * Math.PI * 2,
        depth,
      };
    });

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      context.clearRect(0, 0, width, height);
      for (const particle of particles) {
        particle.y += particle.speed * delta;
        particle.x += recipe.drift * (0.4 + particle.depth) * delta;
        if (particle.y > height + 24) particle.y = -20;
        if (particle.y < -24) particle.y = height + 20;
        if (particle.x > width + 24) particle.x = -20;
        if (particle.x < -24) particle.x = width + 20;
        const x = particle.x + Math.sin(time * 0.6 + particle.phase) * recipe.sway;
        draw(context, kind, recipe, particle, x, time);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      context.clearRect(0, 0, width, height);
    };
  }, [canvasRef, kind, onScreen, reducedMotion]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none h-full w-full ${className}`} />;
}
