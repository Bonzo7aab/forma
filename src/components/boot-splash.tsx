"use client";

import { useEffect } from "react";

const quarters = [
  "M21.71 3.69A16.4 16.4 0 0 1 36.31 18.29L28.16 19.14A8.2 8.2 0 0 0 20.86 11.84Z",
  "M36.31 21.71A16.4 16.4 0 0 1 21.71 36.31L20.86 28.16A8.2 8.2 0 0 0 28.16 20.86Z",
  "M18.29 36.31A16.4 16.4 0 0 1 3.69 21.71L11.84 20.86A8.2 8.2 0 0 0 19.14 28.16Z",
  "M3.69 18.29A16.4 16.4 0 0 1 18.29 3.69L19.14 11.84A8.2 8.2 0 0 0 11.84 19.14Z",
];

export const bootDetectScript = `(function(){try{var s=matchMedia("(display-mode: standalone)").matches||matchMedia("(display-mode: fullscreen)").matches||navigator.standalone;if(s)document.documentElement.classList.add("boot-on");}catch(e){}})();`;

export const bootSplashCss = `
#boot{display:none}
html.boot-on #boot{
  position:fixed;
  inset:0;
  z-index:100;
  display:grid;
  place-items:center;
  background:#f3efe6;
}
html.boot-on.dark #boot{background:#141210}
#boot svg{width:5.5rem;height:5.5rem}
#boot.boot-out{
  opacity:0;
  pointer-events:none;
  transition:opacity 480ms ease;
}
@media (prefers-reduced-motion: no-preference) {
  html.boot-on #boot .boot-q{
    animation:boot-quarter 2.6s ease-in-out infinite;
    animation-delay:.65s;
  }
  html.boot-on #boot .boot-q2{animation-delay:1.3s}
  html.boot-on #boot .boot-q3{animation-delay:1.95s}
  html.boot-on #boot .boot-gold{
    animation-name:boot-gold;
    animation-delay:0s;
  }
}
@keyframes boot-quarter{
  0%,42%,100%{opacity:.4}
  14%{opacity:1}
}
@keyframes boot-gold{
  0%,42%,100%{opacity:.62}
  14%{opacity:1}
}
@media print{
  #boot{display:none !important}
}
`;

export function BootSplash() {
  return (
    <div id="boot" role="status" aria-live="polite" aria-label="Ładowanie">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="19.5" fill="#1e4d3a" />
        <path className="boot-q" d={quarters[0]} fill="#f3efe6" />
        <path className="boot-q boot-q2" d={quarters[1]} fill="#f3efe6" />
        <path className="boot-q boot-q3" d={quarters[2]} fill="#f3efe6" />
        <path className="boot-q boot-gold" d={quarters[3]} fill="#e4c98a" />
        <circle cx="20" cy="20" r="2.15" fill="#e4c98a" />
      </svg>
    </div>
  );
}

export function BootGate() {
  useEffect(() => {
    const boot = document.getElementById("boot");
    if (!boot) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !document.documentElement.classList.contains("boot-on")) {
      boot.remove();
      return;
    }
    boot.classList.add("boot-out");
    const timer = window.setTimeout(() => boot.remove(), 520);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}
