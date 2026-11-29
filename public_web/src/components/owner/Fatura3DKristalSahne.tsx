"use client";

import { useEffect, useRef } from "react";

interface Fatura3DKristalSahneProps {
  /** 1: belge okunuyor, 2: görseller ve katalog eşleştiriliyor */
  asama: 1 | 2;
  /** Her yeni satır veya aşama geldiğinde artar; merkezden 3D dalga yayar */
  darbeSayaci?: number;
}

type Vec3 = [number, number, number];

// Icosahedron vertices (golden ratio)
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_VERTS: Vec3[] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
].map(([x, y, z]) => {
  const len = Math.hypot(x, y, z);
  return [x / len, y / len, z / len] as Vec3;
});

const ICO_EDGES: Array<[number, number]> = [];
for (let i = 0; i < ICO_VERTS.length; i++) {
  for (let j = i + 1; j < ICO_VERTS.length; j++) {
    const d = Math.hypot(
      ICO_VERTS[i][0] - ICO_VERTS[j][0],
      ICO_VERTS[i][1] - ICO_VERTS[j][1],
      ICO_VERTS[i][2] - ICO_VERTS[j][2],
    );
    if (d < 1.15) ICO_EDGES.push([i, j]);
  }
}

function rotate3D(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  let [x, y, z] = v;
  // Rotate X
  const cy = Math.cos(rx), sy = Math.sin(rx);
  [y, z] = [y * cy - z * sy, y * sy + z * cy];
  // Rotate Y
  const cx = Math.cos(ry), sx = Math.sin(ry);
  [x, z] = [x * cx + z * sx, -x * sx + z * cx];
  // Rotate Z
  const cz = Math.cos(rz), sz = Math.sin(rz);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

/**
 * Sıfır dış bağımlılıklı, 60fps 3D projeksiyonlu Vixrex kristal ve parçacık sahnesi.
 * Aşağı-yukarı giden düz lazer çizgisi yerine uzamsal 3D derinlik, orbital halkalar ve
 * yeni satır/aşama geldikçe merkezden yayılan ışık dalgaları çizer.
 */
export function Fatura3DKristalSahne({ asama, darbeSayaci = 0 }: Fatura3DKristalSahneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef(0);
  const asamaRef = useRef(asama);

  useEffect(() => {
    asamaRef.current = asama;
    pulseRef.current = 1;
  }, [asama]);

  useEffect(() => {
    if (darbeSayaci > 0) pulseRef.current = 1;
  }, [darbeSayaci]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const particles: Array<{ x: number; y: number; z: number; r: number; a: number }> = [];
    for (let i = 0; i < 84; i++) {
      // Deterministic pseudo-random distribution so SSR/CSR stays clean
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 24634.6345;
      const s3 = Math.sin(i * 39.425) * 19283.4211;
      const fx = s1 - Math.floor(s1);
      const fy = s2 - Math.floor(s2);
      const fz = s3 - Math.floor(s3);
      particles.push({
        x: (fx - 0.5) * 5.2,
        y: (fy - 0.5) * 3.4,
        z: (fz - 0.5) * 4.5,
        r: 0.9 + (i % 3) * 0.55,
        a: 0.22 + (i % 5) * 0.11,
      });
    }

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let raf = 0;
    let angle = 0;
    let pulseRadius = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width * 0.5;
      const cy = height * 0.48;
      const baseScale = Math.min(width, height) * 0.28;
      const fov = 4.2;

      const speed = asamaRef.current === 2 ? 0.0085 : 0.0055;
      if (!reducedMotion) angle += speed + pulseRef.current * 0.012;

      // Soft ambient core glow
      const glow = ctx.createRadialGradient(cx, cy, baseScale * 0.08, cx, cy, baseScale * 2.1);
      glow.addColorStop(0, "rgba(37, 164, 252, 0.22)");
      glow.addColorStop(0.5, "rgba(31, 112, 245, 0.08)");
      glow.addColorStop(1, "rgba(5, 12, 28, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // 3D depth particles
      for (const p of particles) {
        const [rx, ry, rz] = rotate3D([p.x, p.y, p.z], angle * 0.12, angle * 0.28, 0);
        const depth = fov / (fov + rz + 2.6);
        if (depth <= 0.1) continue;
        const sx = cx + rx * baseScale * 1.45 * depth;
        const sy = cy + ry * baseScale * 1.45 * depth;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.6, p.r * depth), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(125, 211, 252, ${(p.a * depth).toFixed(3)})`;
        ctx.fill();
      }

      // 2 tilted 3D orbital rings
      const drawOrbital = (radius: number, tiltX: number, tiltZ: number, phase: number, alpha: number) => {
        ctx.beginPath();
        const segs = 72;
        for (let i = 0; i <= segs; i++) {
          const t = (i / segs) * Math.PI * 2;
          const pt: Vec3 = [Math.cos(t) * radius, Math.sin(t) * radius, 0];
          const [rx, ry, rz] = rotate3D(pt, tiltX, phase, tiltZ);
          const d = fov / (fov + rz + 2.4);
          const sx = cx + rx * baseScale * d;
          const sy = cy + ry * baseScale * d;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      };

      drawOrbital(1.52, 1.08, 0.34, angle * 0.45, 0.28);
      drawOrbital(1.94, -0.82, -0.42, -angle * 0.3, 0.17);

      // Central 3D icosahedron crystal wireframe
      const projected = ICO_VERTS.map((v) => {
        const [rx, ry, rz] = rotate3D(v, angle * 0.52, angle, angle * 0.24);
        const d = fov / (fov + rz + 2.4);
        return { x: cx + rx * baseScale * d, y: cy + ry * baseScale * d, z: rz };
      });

      ctx.lineWidth = 1;
      for (const [a, b] of ICO_EDGES) {
        const pa = projected[a];
        const pb = projected[b];
        const zAvg = (pa.z + pb.z) * 0.5;
        const alpha = Math.max(0.08, Math.min(0.46, 0.26 - zAvg * 0.16));
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = `rgba(96, 197, 255, ${alpha.toFixed(3)})`;
        ctx.stroke();
      }

      // Expanding 3D energy wave on new line / stage change
      if (pulseRef.current > 0.02 && !reducedMotion) {
        pulseRadius += baseScale * 0.055;
        ctx.beginPath();
        ctx.arc(cx, cy, baseScale * 0.6 + pulseRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(125, 211, 252, ${(pulseRef.current * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        pulseRef.current *= 0.93;
      } else {
        pulseRadius = 0;
      }

      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };

    draw();

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fatura-3d-tuval"
      aria-hidden="true"
    />
  );
}
