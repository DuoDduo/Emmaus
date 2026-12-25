"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** The depth follows the stage's own width (cqw), so a wide screen does not swell past it. */
const DEPTH = "scale(0.985) perspective(150cqw)";
/** Resting angle, so the scene has depth even before the mouse moves. Turned, its near side
 * reaches further out than its far side: the shift puts it back between the page's margins. */
const REST = `translateX(-2.7%) ${DEPTH} rotateX(5deg) rotateY(-9deg)`;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * A 3D stage: children sit in perspective and turn gently towards the mouse.
 * Give children `[transform:translateZ(..)]` to lift them off the stage.
 * Touch screens and reduced-motion users get the still, resting angle.
 */
export function Tilt({
  children,
  className,
  maxDegrees = 7,
}: {
  children: ReactNode;
  className?: string;
  maxDegrees?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [transform, setTransform] = useState(REST);

  function handleMove(event: React.PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== "mouse" || !ref.current) return;
    const box = ref.current.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    setTransform(
      `translateX(0%) ${DEPTH} rotateX(${(-y * maxDegrees).toFixed(2)}deg) ` +
        `rotateY(${(x * maxDegrees * 1.4).toFixed(2)}deg)`,
    );
  }

  const style: CSSProperties = { transform, transformStyle: "preserve-3d" };
  return (
    <div className="@container">
      <div
        ref={ref}
        onPointerMove={handleMove}
        onPointerLeave={() => setTransform(REST)}
        className={cn("transition-transform duration-500 ease-out", className)}
        style={style}
      >
        {children}
      </div>
    </div>
  );
}
