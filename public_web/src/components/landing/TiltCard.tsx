"use client";

import { useCallback, useEffect, useRef, type PointerEvent, type ReactNode } from "react";

type KartOlcusu = { left: number; top: number; width: number; height: number };

export function TiltCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);
  const olcuRef = useRef<KartOlcusu | null>(null);
  const kareRef = useRef<number | null>(null);
  const noktaRef = useRef<{ x: number; y: number } | null>(null);

  const olcuyuGecersizKil = useCallback(() => {
    olcuRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("scroll", olcuyuGecersizKil, { capture: true });
        window.removeEventListener("resize", olcuyuGecersizKil);
      }
      if (kareRef.current !== null) {
        if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
          window.cancelAnimationFrame(kareRef.current);
        }
        kareRef.current = null;
      }
    };
  }, [olcuyuGecersizKil]);

  const kareyiIsle = () => {
    kareRef.current = null;
    const card = cardRef.current;
    const olcu = olcuRef.current;
    const nokta = noktaRef.current;
    if (!card || !olcu || !nokta || olcu.width === 0 || olcu.height === 0) return;

    const x = nokta.x - olcu.left;
    const y = nokta.y - olcu.top;
    const rx = -((y / olcu.height) - 0.5) * 9;
    const ry = ((x / olcu.width) - 0.5) * 10;

    card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-4px)`;

    const glare = glareRef.current;
    if (glare) {
      const px = ((x / olcu.width) * 100).toFixed(1);
      const py = ((y / olcu.height) * 100).toFixed(1);
      glare.style.background = `radial-gradient(circle at ${px}% ${py}%, rgba(56,189,248,0.16), transparent 65%)`;
    }
  };

  const kareyiPlanla = () => {
    if (kareRef.current !== null) return;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      kareRef.current = window.requestAnimationFrame(kareyiIsle);
      return;
    }
    kareyiIsle();
  };

  const handlePointerEnter = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    olcuRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    card.style.willChange = "transform";
    if (typeof window.addEventListener === "function") {
      window.addEventListener("scroll", olcuyuGecersizKil, { passive: true, capture: true });
      window.addEventListener("resize", olcuyuGecersizKil, { passive: true });
    }
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    if (!olcuRef.current) {
      const card = cardRef.current;
      if (!card) return;
      const rect = card.getBoundingClientRect();
      olcuRef.current = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      card.style.willChange = "transform";
    }

    noktaRef.current = { x: event.clientX, y: event.clientY };
    kareyiPlanla();
  };

  const handlePointerLeave = () => {
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("scroll", olcuyuGecersizKil, { capture: true });
      window.removeEventListener("resize", olcuyuGecersizKil);
    }
    if (kareRef.current !== null) {
      if (typeof window !== "undefined" && typeof window.cancelAnimationFrame === "function") {
        window.cancelAnimationFrame(kareRef.current);
      }
      kareRef.current = null;
    }
    noktaRef.current = null;
    olcuRef.current = null;
    if (cardRef.current) {
      cardRef.current.style.transform = "";
      cardRef.current.style.willChange = "";
    }
  };

  return (
    <div className="lp-tilt-wrap h-full">
      <div
        ref={cardRef}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className={`lp-tilt-card ${className}`}
      >
        <div ref={glareRef} aria-hidden="true" className="lp-tilt-glare" />
        {children}
      </div>
    </div>
  );
}
