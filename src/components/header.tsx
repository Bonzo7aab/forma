"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  const searchParams = useSearchParams();
  const router = useRouter();
  const viewer = useQuery(api.currentUser.viewer);
  const { signOut } = useAuthActions();
  const [moreOpen, setMoreOpen] = useState(false);
  const view = searchParams.get("widok");
  const onAdmin = pathname.startsWith("/admin");
  const onTrainingPath = pathname.startsWith("/admin/trening");
  const onKonto = pathname === "/admin" && view === "konto";
  const onPanel = pathname === "/admin" && view !== "konto";
  const onTraining = onTrainingPath && view !== "biblioteka" && view !== "przyklady";
  const onLibrary = onTrainingPath && view === "biblioteka";
  const onExamples = onTrainingPath && view === "przyklady";
  const onPublic = pathname === "/";
  const session = sessionOf(viewer);
  const closeMore = useCallback(() => setMoreOpen(false), []);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname, view]);

  useEffect(() => {
    const query = window.matchMedia("(min-width: 640px)");
    const close = () => {
      if (query.matches) setMoreOpen(false);
    };
    query.addEventListener("change", close);
    return () => query.removeEventListener("change", close);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => {
      root.classList.add("has-mobile-nav");
      document.body.style.paddingBottom = mq.matches
        ? "calc(4.75rem + env(safe-area-inset-bottom, 0px))"
        : "";
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      root.classList.remove("has-mobile-nav");
      document.body.style.paddingBottom = "";
    };
  }, []);

  async function onSignOut() {
    setMoreOpen(false);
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
              <DesktopNav
                session={session}
                onAdmin={onAdmin}
                onPanel={onPanel}
                onTraining={onTraining}
                onLibrary={onLibrary}
                onExamples={onExamples}
                onKonto={onKonto}
                onChangeGroup={onChangeGroup}
                onSignOut={onSignOut}
              />
            </div>
          </div>
        </div>
      </header>

      <nav
        aria-label="Nawigacja mobilna"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-paper/95 backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
          {session === "loading" ? (
            <div className="flex h-14 w-full items-center justify-center">
              <Loader compact label="Ładowanie" />
            </div>
          ) : session === "in" ? (
            <>
              <TabLink href="/admin" label="Panel" active={onPanel || onKonto} icon={<PanelIcon />} />
              <TabLink href="/admin/trening" label="Trening" active={onTrainingPath} icon={<TrainingIcon />} />
              <TabLink href="/" label="Forma" active={onPublic} icon={<HomeIcon />} />
              <TabButton
                label="Więcej"
                active={moreOpen}
                icon={<MoreIcon />}
                onClick={() => setMoreOpen(true)}
              />
            </>
          ) : (
            <>
              <TabLink href="/" label="Forma" active={onPublic} icon={<HomeIcon />} />
              <TabLink href="/logowanie" label="Logowanie" active={pathname.startsWith("/logowanie")} icon={<LoginIcon />} />
            </>
          )}
        </div>
      </nav>

      <Drawer open={moreOpen} title="Więcej" onClose={closeMore}>
        <div className="flex flex-col gap-2">
          {session === "in" ? (
            <>
              <Link
                href="/admin/trening?widok=biblioteka"
                onClick={closeMore}
                className="flex h-12 items-center rounded-full bg-pine px-4 text-sm font-medium text-paper outline-none hover:bg-pine-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
              >
                Biblioteka
              </Link>
              <Link
                href="/admin/trening?widok=przyklady"
                onClick={closeMore}
                className="flex h-12 items-center rounded-full bg-pine px-4 text-sm font-medium text-paper outline-none hover:bg-pine-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
              >
                Przykłady
              </Link>
              <Link
                href="/admin?widok=konto"
                onClick={closeMore}
                className="flex h-12 items-center rounded-full border border-line bg-card px-4 text-sm font-medium text-ink outline-none hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
              >
                Konto
              </Link>
            </>
          ) : null}
          {onChangeGroup ? (
            <Button
              className="h-12 w-full"
              onClick={() => {
                closeMore();
                onChangeGroup();
              }}
            >
              Zmień grupę
            </Button>
          ) : null}
          {session === "in" ? (
            <Button variant="secondary" className="h-12 w-full" onClick={() => void onSignOut()}>
              Wyloguj
            </Button>
          ) : null}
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

function DesktopNav({
  session,
  onAdmin,
  onPanel,
  onTraining,
  onLibrary,
  onExamples,
  onKonto,
  onChangeGroup,
  onSignOut,
}: {
  session: "loading" | "in" | "out";
  onAdmin: boolean;
  onPanel: boolean;
  onTraining: boolean;
  onLibrary: boolean;
  onExamples: boolean;
  onKonto: boolean;
  onChangeGroup?: () => void;
  onSignOut: () => Promise<void>;
}) {
  const item = "rounded-full px-3 py-1.5 text-sm";
  return (
    <>
      <nav className="flex items-center gap-1 rounded-full bg-card p-1 ring-1 ring-line">
        {session === "loading" ? (
          <Loader compact label="Ładowanie" className="px-3" />
        ) : session === "in" ? (
          <>
            <Link href="/admin" aria-current={onPanel ? "page" : undefined} className={desktopLink(item, onPanel)}>
              Panel
            </Link>
            <Link href="/admin/trening" aria-current={onTraining ? "page" : undefined} className={desktopLink(item, onTraining)}>
              Trening
            </Link>
            <Link href="/admin/trening?widok=biblioteka" aria-current={onLibrary ? "page" : undefined} className={desktopLink(item, onLibrary)}>
              Biblioteka
            </Link>
            <Link href="/admin/trening?widok=przyklady" aria-current={onExamples ? "page" : undefined} className={desktopLink(item, onExamples)}>
              Przykłady
            </Link>
            <Link href="/admin?widok=konto" aria-current={onKonto ? "page" : undefined} className={desktopLink(item, onKonto)}>
              Konto
            </Link>
            {onAdmin ? (
              <Link href="/" className={desktopLink(item, false)}>
                Podgląd publiczny
              </Link>
            ) : null}
          </>
        ) : (
          <Link href="/logowanie" className={desktopLink(item, false)}>
            Logowanie
          </Link>
        )}
      </nav>
      {onChangeGroup ? <Button onClick={onChangeGroup}>Zmień grupę</Button> : null}
      {session === "in" ? (
        <Button variant="secondary" onClick={() => void onSignOut()}>
          Wyloguj
        </Button>
      ) : null}
    </>
  );
}

function TabLink({
  href,
  label,
  active,
  icon,
}: {
  href: string;
  label: string;
  active: boolean;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={tabClass(active)}
    >
      <span className={tabIconClass(active)}>{icon}</span>
      <span>{label}</span>
    </Link>
  );
}

function TabButton({
  label,
  active,
  icon,
  onClick,
}: {
  label: string;
  active: boolean;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-expanded={active} className={tabClass(active)} onClick={onClick}>
      <span className={tabIconClass(active)}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function tabClass(active: boolean) {
  return cn(
    "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-[0.68rem] font-medium tracking-wide outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
    active ? "text-pine" : "text-muted hover:text-ink",
  );
}

function tabIconClass(active: boolean) {
  return cn(
    "grid size-8 place-items-center rounded-xl transition-colors",
    active ? "bg-moss text-pine" : "text-muted",
  );
}

function desktopLink(item: string, active: boolean) {
  return cn(
    item,
    "font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
    active ? "bg-pine text-paper" : "text-muted hover:bg-paper hover:text-ink",
  );
}

function PanelIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <rect x="3.5" y="3.5" width="5.5" height="5.5" rx="1.2" />
      <rect x="11" y="3.5" width="5.5" height="5.5" rx="1.2" />
      <rect x="3.5" y="11" width="5.5" height="5.5" rx="1.2" />
      <rect x="11" y="11" width="5.5" height="5.5" rx="1.2" />
    </svg>
  );
}

function TrainingIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M6.5 7.5v5M13.5 7.5v5M4 9.5v1M16 9.5v1M6.5 10h7" strokeLinecap="round" />
      <path d="M5 7.5h3v5H5zM12 7.5h3v5h-3z" />
    </svg>
  );
}

function HomeIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M3.5 9.2 10 3.8l6.5 5.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 8.5V16h9V8.5" strokeLinejoin="round" />
    </svg>
  );
}

function LoginIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <circle cx="10" cy="7" r="2.75" />
      <path d="M4.5 16.2c1.2-2.6 3-3.9 5.5-3.9s4.3 1.3 5.5 3.9" strokeLinecap="round" />
    </svg>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
      <circle cx="5" cy="10" r="1.35" />
      <circle cx="10" cy="10" r="1.35" />
      <circle cx="15" cy="10" r="1.35" />
    </svg>
  );
}
