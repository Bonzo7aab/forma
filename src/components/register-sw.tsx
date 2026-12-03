"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";

const refreshParam = "odswiez";

export function RegisterServiceWorker({ version }: { version: string }) {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    let registration: ServiceWorkerRegistration | undefined;
    let stopped = false;

    async function register() {
      if (!("serviceWorker" in navigator)) return;
      registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      await navigator.serviceWorker.ready;
      if (!window.location.pathname.startsWith("/admin/trening")) return;
      await fetch(window.location.href, { cache: "no-store" });
    }

    async function lookForUpdate() {
      try {
        await registration?.update();
      } catch {
        // The open page keeps working when the worker check fails.
      }
      try {
        const response = await fetch("/api/version", { cache: "no-store" });
        if (!response.ok || stopped) return;
        const body = (await response.json()) as { id?: unknown };
        const remote = typeof body.id === "string" ? body.id : "";
        if (!remote || remote === "dev" || version === "dev" || remote === version) {
          if (!stopped) setUpdateReady(false);
          if (remote === version) clearRefreshParam();
          return;
        }
        if (!stopped) setUpdateReady(true);
      } catch {
        // Offline: leave the last result in place.
      }
    }

    function onVisible() {
      if (document.visibilityState === "visible") void lookForUpdate();
    }

    register()
      .catch(() => {})
      .finally(() => {
        void lookForUpdate();
      });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [version]);

  if (!updateReady) return null;

  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-[65] flex justify-center px-4 pb-[max(1rem,calc(4.75rem+env(safe-area-inset-bottom)))] sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex w-full max-w-lg items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-[0_8px_30px_rgba(28,25,21,0.12)]"
      >
        <p className="min-w-0 text-sm leading-5">Nowa wersja jest gotowa.</p>
        <div className="flex shrink-0 gap-1.5">
          <Button type="button" variant="ghost" onClick={() => setUpdateReady(false)}>
            Później
          </Button>
          <Button type="button" onClick={reloadFresh}>
            Odśwież
          </Button>
        </div>
      </div>
    </div>
  );
}

function reloadFresh() {
  const url = new URL(window.location.href);
  url.searchParams.set(refreshParam, String(Date.now()));
  window.location.replace(url.href);
}

function clearRefreshParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(refreshParam)) return;
  url.searchParams.delete(refreshParam);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}
