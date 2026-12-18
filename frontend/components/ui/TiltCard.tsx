"use client";

import React, { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

interface TiltCardProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  maxTilt?: number;
  scale?: number;
}

export function TiltCard({
  children,
  className = "",
  style,
  maxTilt = 5,
  scale = 1.01,
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<number | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, []);

  function isInteractiveHoverEnabled(): boolean {
    if (reducedMotion || typeof window === "undefined") return false;
    if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) {
      return false;
    }
    return true;
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!isInteractiveHoverEnabled()) return;
    const node = cardRef.current;
    if (!node) return;

    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;
    const rotateY = (relX - 0.5) * (maxTilt * 2);
    const rotateX = (0.5 - relY) * (maxTilt * 2);
    const glareX = Math.round(relX * 100);
    const glareY = Math.round(relY * 100);

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
    }

    frameRef.current = requestAnimationFrame(() => {
      node.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(${scale}, ${scale}, ${scale})`;
      node.style.setProperty("--tilt-gx", `${glareX}%`);
      node.style.setProperty("--tilt-gy", `${glareY}%`);
      node.style.setProperty("--tilt-opacity", "1");
    });
  }

  function handleMouseLeave() {
    const node = cardRef.current;
    if (!node) return;
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    node.style.transform = "";
    node.style.setProperty("--tilt-opacity", "0");
  }

  return (
    <div
      ref={cardRef}
      style={style}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`tilt-card ${className}`}
    >
      {children}
    </div>
  );
}
