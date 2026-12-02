"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Logo } from "@/components/logo";
import { TimerNavButton } from "@/components/timer-nav";
import { Button, Drawer, Loader } from "@/components/ui";
import { cn } from "@/lib/cn";
import { writeGroupToken } from "@/lib/group-session";

export function Header({ onChangeGroup }: { onChangeGroup?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const viewer = useQuery(api.currentUser.viewer);
  const { signOut } = useAuthActions();
  const [open, setOpen] = useState(false);
  const onAdmin = pathname.startsWith("/admin");
  const onTraining = pathname.startsWith("/admin/trening");
  const onPanel = pathname === "/admin";
  const closeMenu = useCallback(() => setOpen(false), []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const close = () => {
      if (query.matches) setOpen(false);
    };
    query.addEventListener("change", close);
    return () => query.removeEventListener("change", close);
  }, []);

  async function onSignOut() {
    setOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <>
    <header className="no-print sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
        <Logo compact onClick={() => writeGroupToken(null)} />
        <div className="flex items-center gap-2">
          <TimerNavButton />
          <div className="hidden items-center gap-2 sm:flex">
            <NavItems layout="bar" session={sessionOf(viewer)} onAdmin={onAdmin} onPanel={onPanel} onTraining={onTraining} onChangeGroup={onChangeGroup} onSignOut={onSignOut} />
          </div>
          <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card text-ink outline-none hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine sm:hidden"
          aria-label={open ? "Zamknij menu" : "Menu"}
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <path d="M4 6h12M4 10h12M4 14h12" />
            </svg>
          )}
        </button>
        </div>
      </div>
    </header>
    <Drawer open={open} title="Menu" onClose={closeMenu}>
      <div id="site-menu">
        <NavItems
          layout="menu"
          session={sessionOf(viewer)}
          onAdmin={onAdmin}
          onPanel={onPanel}
          onTraining={onTraining}
          onChangeGroup={
            onChangeGroup
              ? () => {
                  closeMenu();
                  onChangeGroup();
                }
              : undefined
          }
          onSignOut={onSignOut}
        />
      </div>
    </Drawer>
    </>
  );
}

function sessionOf(viewer: { username: string } | null | undefined) {
  if (viewer === undefined) return "loading" as const;
  if (viewer === null) return "out" as const;
  return "in" as const;
}

function NavItems({
  layout,
  session,
  onAdmin,
  onPanel,
  onTraining,
  onChangeGroup,
  onSignOut,
}: {
  layout: "bar" | "menu";
  session: "loading" | "in" | "out";
  onAdmin: boolean;
  onPanel: boolean;
  onTraining: boolean;
  onChangeGroup?: () => void;
  onSignOut: () => Promise<void>;
}) {
  const item = layout === "bar" ? "rounded-full px-3 py-1.5 text-sm" : "rounded-xl px-3 py-3 text-base";
  const links = (
    <>
      {session === "loading" ? (
        <Loader compact label="Ładowanie" className="px-3" />
      ) : session === "in" ? (
        <>
          <Link href="/admin" aria-current={onPanel ? "page" : undefined} className={linkClass(item, onPanel)}>
            Panel
          </Link>
          <Link href="/admin/trening" aria-current={onTraining ? "page" : undefined} className={linkClass(item, onTraining)}>
            Trening
          </Link>
          {onAdmin ? (
            <Link href="/" className={linkClass(item, false)}>
              Podgląd publiczny
            </Link>
          ) : null}
        </>
      ) : (
        <Link href="/logowanie" className={linkClass(item, false)}>
          Logowanie
        </Link>
      )}
    </>
  );

  if (layout === "bar") {
    return (
      <>
        <nav className="flex items-center gap-1 rounded-full bg-card p-1 ring-1 ring-line">{links}</nav>
        {onChangeGroup ? <Button onClick={onChangeGroup}>Zmień grupę</Button> : null}
        {session === "in" ? (
          <Button variant="secondary" onClick={() => void onSignOut()}>
            Wyloguj
          </Button>
        ) : null}
      </>
    );
  }

  return (
    <nav className="flex flex-col gap-1">
      {links}
      {onChangeGroup ? (
        <Button className="mt-2 h-12 w-full" onClick={onChangeGroup}>
          Zmień grupę
        </Button>
      ) : null}
      {session === "in" ? (
        <Button variant="secondary" className="h-12 w-full" onClick={() => void onSignOut()}>
          Wyloguj
        </Button>
      ) : null}
    </nav>
  );
}

function linkClass(item: string, active: boolean) {
  return cn(item, "font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine", active ? "bg-pine text-paper" : "text-muted hover:bg-paper hover:text-ink");
}
