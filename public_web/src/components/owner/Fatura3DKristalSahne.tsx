"use client";

import { useEffect, useRef } from "react";

interface Fatura3DKristalSahneProps {
  /** 1: belge okunuyor, 2: görseller ve katalog eşleştiriliyor */
  asama: 1 | 2;
  /** Her yeni satır veya aşama geldiğinde artar; merkezden 3D dalga yayar */
  darbeSayaci?: number;
  /** Sahne enerji seviyesi: yükleme (0.55), okuma (1.0), kartlar (0.28) */
  enerji?: number;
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

// Inner octahedron vertices
const OCTA_VERTS: Vec3[] = [
  [0, 0.62, 0], [0, -0.62, 0],
  [0.62, 0, 0], [-0.62, 0, 0],
  [0, 0, 0.62], [0, 0, -0.62],
];
const OCTA_EDGES: Array<[number, number]> = [
  [0, 2], [0, 3], [0, 4], [0, 5],
  [1, 2], [1, 3], [1, 4], [1, 5],
  [2, 4], [4, 3], [3, 5], [5, 2],
];

function rotate3D(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  let [x, y, z] = v;
  const cy = Math.cos(rx), sy = Math.sin(rx);
  [y, z] = [y * cy - z * sy, y * sy + z * cy];
  const cx = Math.cos(ry), sx = Math.sin(ry);
  [x, z] = [x * cx + z * sx, -x * sx + z * cx];
  const cz = Math.cos(rz), sz = Math.sin(rz);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

/**
 * Sıfır dış bağımlılıklı, 60fps 3D projeksiyonlu Vixrex uzamsal kristal ve parçacık sahnesi.
 * Dış ikosahedron, ters dönen iç oktahedron, 2 eğimli orbital veri halkası, fare paralaksı
 * ve gerçek fatura satırları geldikçe merkezden yayılan ışık dalgaları çizer.
 */
export function Fatura3DKristalSahne({
  asama,
  darbeSayaci = 0,
  enerji = 1,
}: Fatura3DKristalSahneProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef(0);
  const asamaRef = useRef(asama);
  const enerjiRef = useRef(enerji);

  useEffect(() => {
    asamaRef.current = asama;
    pulseRef.current = 1;
  }, [asama]);

  useEffect(() => {
    enerjiRef.current = enerji;
  }, [enerji]);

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
    for (let i = 0; i < 50; i++) {
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const s2 = Math.sin(i * 78.233) * 24634.6345;
      const s3 = Math.sin(i * 39.425) * 19283.4211;
      const fx = s1 - Math.floor(s1);
      const fy = s2 - Math.floor(s2);
      const fz = s3 - Math.floor(s3);
      particles.push({
        x: (fx - 0.5) * 6.4,
        y: (fy - 0.5) * 4.2,
        z: (fz - 0.5) * 5.2,
        r: 0.8 + (i % 3) * 0.55,
        a: 0.18 + (i % 5) * 0.1,
      });
    }

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    ro?.observe(canvas);

    let targetMouseX = 0;
    let targetMouseY = 0;
    let mouseX = 0;
    let mouseY = 0;
    const onMouseMove = (e: MouseEvent) => {
      targetMouseX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.45;
      targetMouseY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.3;
    };
    if (!reducedMotion && typeof window !== "undefined") {
      window.addEventListener("mousemove", onMouseMove, { passive: true });
    }

    let raf = 0;
    let angle = 0;
    let pulseRadius = 0;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      mouseX += (targetMouseX - mouseX) * 0.04;
      mouseY += (targetMouseY - mouseY) * 0.04;

      const cx = width * 0.5 + mouseX * 34;
      const cy = height * 0.44 + mouseY * 22;
      const baseScale = Math.min(width, height) * 0.3;
      const fov = 4.4;

      const eFactor = Math.max(0.2, enerjiRef.current);
      const speed = (asamaRef.current === 2 ? 0.0075 : 0.0045) * eFactor;
      if (!reducedMotion) angle += speed + pulseRef.current * 0.013;

      // Soft ambient core glow
      const glow = ctx.createRadialGradient(cx, cy, baseScale * 0.06, cx, cy, baseScale * 2.25);
      glow.addColorStop(0, "rgba(37, 164, 252, 0.2)");
      glow.addColorStop(0.45, "rgba(31, 112, 245, 0.08)");
      glow.addColorStop(1, "rgba(4, 10, 24, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // 3D depth particles
      for (const p of particles) {
        const [rx, ry, rz] = rotate3D([p.x, p.y, p.z], angle * 0.1, angle * 0.24, 0);
        const depth = fov / (fov + rz + 2.8);
        if (depth <= 0.1) continue;
        const sx = cx + rx * baseScale * 1.45 * depth;
        const sy = cy + ry * baseScale * 1.45 * depth;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.55, p.r * depth), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(96, 197, 255, ${(p.a * depth).toFixed(3)})`;
        ctx.fill();
      }

      // 2 tilted 3D orbital rings
      const drawOrbital = (radius: number, tiltX: number, tiltZ: number, phase: number, alpha: number, color: string) => {
        ctx.beginPath();
        const segs = 80;
        for (let i = 0; i <= segs; i++) {
          const t = (i / segs) * Math.PI * 2;
          const pt: Vec3 = [Math.cos(t) * radius, Math.sin(t) * radius, 0];
          const [rx, ry, rz] = rotate3D(pt, tiltX, phase, tiltZ);
          const d = fov / (fov + rz + 2.5);
          const sx = cx + rx * baseScale * d;
          const sy = cy + ry * baseScale * d;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = `rgba(${color}, ${alpha})`;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      };

      drawOrbital(1.52, 1.12, 0.36, angle * 0.45, 0.3, "37, 164, 252");
      drawOrbital(1.98, -0.84, -0.44, -angle * 0.32, 0.2, "31, 112, 245");

      // Outer 3D icosahedron crystal wireframe
      const projected = ICO_VERTS.map((v) => {
        const [rx, ry, rz] = rotate3D(v, angle * 0.48 + mouseY * 0.5, angle + mouseX * 0.5, angle * 0.2);
        const d = fov / (fov + rz + 2.5);
        return { x: cx + rx * baseScale * d, y: cy + ry * baseScale * d, z: rz };
      });

      ctx.lineWidth = 1;
      for (const [a, b] of ICO_EDGES) {
        const pa = projected[a];
        const pb = projected[b];
        const zAvg = (pa.z + pb.z) * 0.5;
        const alpha = Math.max(0.07, Math.min(0.4, 0.22 - zAvg * 0.14));
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = `rgba(37, 164, 252, ${alpha.toFixed(3)})`;
        ctx.stroke();
      }

      // Inner counter-rotating octahedron crystal
      const innerProj = OCTA_VERTS.map((v) => {
        const [rx, ry, rz] = rotate3D(v, -angle * 0.6, -angle * 1.35, angle * 0.75);
        const d = fov / (fov + rz + 2.5);
        return { x: cx + rx * baseScale * d, y: cy + ry * baseScale * d, z: rz };
      });
      ctx.lineWidth = 1.1;
      for (const [a, b] of OCTA_EDGES) {
        const pa = innerProj[a];
        const pb = innerProj[b];
        const zAvg = (pa.z + pb.z) * 0.5;
        const alpha = Math.max(0.12, Math.min(0.48, 0.32 - zAvg * 0.15));
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.strokeStyle = `rgba(96, 197, 255, ${alpha.toFixed(3)})`;
        ctx.stroke();
      }

      // Expanding 3D energy wave on new line / stage change
      if (pulseRef.current > 0.02 && !reducedMotion) {
        pulseRadius += baseScale * 0.058;
        ctx.beginPath();
        ctx.arc(cx, cy, baseScale * 0.62 + pulseRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(125, 211, 252, ${(pulseRef.current * 0.48).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        pulseRef.current *= 0.935;
      } else {
        pulseRadius = 0;
      }
    };

    let lastTime = 0;
    const FRAME_INTERVAL = 33;

    const frameLoop = (time: number) => {
      if (typeof document !== "undefined" && document.hidden) {
        raf = requestAnimationFrame(frameLoop);
        return;
      }
      if (time - lastTime >= FRAME_INTERVAL) {
        lastTime = time;
        draw();
      }
      if (!reducedMotion) raf = requestAnimationFrame(frameLoop);
    };

    if (!reducedMotion) {
      raf = requestAnimationFrame(frameLoop);
    } else {
      draw();
    }

    const onVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden && !reducedMotion) {
        lastTime = performance.now();
        draw();
      }
    };
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibilityChange);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      if (typeof window !== "undefined") {
        window.removeEventListener("mousemove", onMouseMove);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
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
