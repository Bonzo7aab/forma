const tokenKey = "forma-group-token";
const tokenEvent = "forma-group-token-change";

export function readGroupToken() {
  return sessionStorage.getItem(tokenKey);
}

export function writeGroupToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) sessionStorage.setItem(tokenKey, token);
  else sessionStorage.removeItem(tokenKey);
  window.dispatchEvent(new Event(tokenEvent));
}

export function subscribeGroupToken(callback: () => void) {
  window.addEventListener(tokenEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(tokenEvent, callback);
    window.removeEventListener("storage", callback);
  };
}
