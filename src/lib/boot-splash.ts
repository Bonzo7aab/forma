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
