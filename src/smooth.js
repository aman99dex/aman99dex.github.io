import Lenis from "lenis";

// Makes the mouse wheel glide. Touch screens already do, and people who ask for less motion keep the plain wheel.
export const lenis = matchMedia("(prefers-reduced-motion: reduce)").matches ? null : new Lenis({ autoRaf: true, anchors: true, lerp: .09 });
