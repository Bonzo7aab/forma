export const themeStorageKey = "forma-theme";

export const themeColorLight = "#f3efe6";
export const themeColorDark = "#141210";

export type ThemeMode = "light" | "dark";

export const themeBootScript = `(function(){try{var s=localStorage.getItem("${themeStorageKey}");var d=s==="dark"||(s!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";var c=d?"${themeColorDark}":"${themeColorLight}";var metas=document.querySelectorAll('meta[name="theme-color"]');if(!metas.length){var created=document.createElement("meta");created.setAttribute("name","theme-color");document.head.appendChild(created);metas=[created];}for(var i=0;i<metas.length;i++){metas[i].removeAttribute("media");metas[i].setAttribute("content",c);}}catch(e){}})();`;

export function applyTheme(mode: ThemeMode) {
  const dark = mode === "dark";
  const root = document.documentElement;
  root.classList.toggle("dark", dark);
  root.style.colorScheme = mode;
  const color = dark ? themeColorDark : themeColorLight;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.removeAttribute("media");
    meta.setAttribute("content", color);
  }
}
