"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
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
    if (session === "out") {
      root.classList.remove("has-mobile-nav");
      document.body.style.paddingBottom = "";
      return;
    }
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
  }, [session]);

  async function onSignOut() {
    setMoreOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  }

  function chooseMode(mode: "admin" | "user") {
    if (mode === "admin") {
      if (!onAdmin) router.push("/admin/trening");
      return;
    }
    if (onAdmin) router.push("/?grupa=1");
  }

  return (
    <>
      <header className="no-print sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6 lg:px-8">
          <Logo compact href={session === "in" ? "/admin/trening" : "/"} onClick={() => writeGroupToken(null)} />
          <div className="flex min-w-0 items-center gap-2">
            {session === "out" ? (
              <>
                <ThemeToggle />
                {onChangeGroup ? (
                  <div className="hidden sm:block">
                    <Button onClick={onChangeGroup}>Zmień grupę</Button>
                  </div>
                ) : null}
                <GuestMenu pathname={pathname} />
              </>
            ) : (
              <>
                <ThemeToggle className={cn("order-1", session === "loading" ? undefined : "max-sm:hidden")} />
                {session === "in" ? (
                  <div className="order-2 flex">
                    <TimerNavButton />
                  </div>
                ) : null}
                <div className="order-3 hidden items-center gap-2 sm:flex">
                  <DesktopNav
                    session={session}
                    onAdmin={onAdmin}
                    onPanel={onPanel}
                    onTraining={onTraining}
                    onLibrary={onLibrary}
                    onExamples={onExamples}
                    onKonto={onKonto}
                    onChangeGroup={onChangeGroup}
                  />
                </div>
                {session === "in" ? <NavModeSwitch admin={onAdmin} onChoose={chooseMode} className="order-none sm:order-4" /> : null}
                {session === "in" ? (
                  <div className="order-5 hidden sm:block">
                    <Button variant="secondary" onClick={() => void onSignOut()}>
                      Wyloguj
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </div>
        </div>
      </header>

      {session === "out" ? null : (
      <nav
        aria-label="Nawigacja mobilna"
        className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-line/80 bg-paper/95 backdrop-blur-md sm:hidden"
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))]">
          {session === "loading" ? (
            <div className="flex h-14 w-full items-center justify-center">
              <Loader compact label="Ładowanie" />
            </div>
          ) : session === "in" && onAdmin ? (
            <>
              <TabLink href="/admin" label="Panel" active={onPanel} icon={<PanelIcon />} />
              <TabLink href="/admin/trening" label="Trening" active={onTraining} icon={<TrainingIcon />} />
              <TabButton
                label="Więcej"
                active={moreOpen || onLibrary || onExamples || onKonto}
                open={moreOpen}
                icon={<MoreIcon />}
                onClick={() => setMoreOpen(true)}
              />
            </>
          ) : session === "in" ? (
            <>
              {onChangeGroup ? (
                <TabButton label="Zmień grupę" active={false} icon={<GroupIcon />} onClick={onChangeGroup} />
              ) : null}
              <TabButton label="Więcej" active={moreOpen} open={moreOpen} icon={<MoreIcon />} onClick={() => setMoreOpen(true)} />
            </>
          ) : null}
        </div>
      </nav>
      )}

      <Drawer open={moreOpen} title="Więcej" onClose={closeMore}>
        <div className="flex flex-col gap-2">
          {session === "in" && onAdmin ? (
            <>
              <MoreLink href="/admin/trening?widok=biblioteka" label="Biblioteka" active={onLibrary} onClick={closeMore} />
              <MoreLink href="/admin/trening?widok=przyklady" label="Przykłady" active={onExamples} onClick={closeMore} />
              <MoreLink href="/admin?widok=konto" label="Konto" active={onKonto} onClick={closeMore} />
            </>
          ) : null}
          <ThemeToggle menu />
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

function NavModeSwitch({
  admin,
  onChoose,
  className,
}: {
  admin: boolean;
  onChoose: (mode: "admin" | "user") => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label="Tryb nawigacji" className={cn("flex shrink-0 items-center rounded-full bg-gold-soft p-0.5 ring-1 ring-gold/40 sm:p-1", className)}>
      <ModeButton pressed={admin} onClick={() => onChoose("admin")}>
        Admin
      </ModeButton>
      <ModeButton pressed={!admin} onClick={() => onChoose("user")}>
        Użytkownik
      </ModeButton>
    </div>
  );
}

function ModeButton({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "rounded-full px-2 py-1 text-xs font-medium whitespace-nowrap outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine sm:px-3 sm:py-1.5 sm:text-sm",
        pressed ? "bg-gold text-pine-deep" : "text-gold hover:bg-gold/15",
      )}
    >
      {children}
    </button>
  );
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
}: {
  session: "loading" | "in" | "out";
  onAdmin: boolean;
  onPanel: boolean;
  onTraining: boolean;
  onLibrary: boolean;
  onExamples: boolean;
  onKonto: boolean;
  onChangeGroup?: () => void;
}) {
  const item = "rounded-full px-3 py-1.5 text-sm";
  const links =
    session === "loading" ? (
      <Loader compact label="Ładowanie" className="px-3" />
    ) : session === "in" && onAdmin ? (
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
      </>
    ) : null;

  return (
    <>
      {links ? <nav className="flex items-center gap-1 rounded-full bg-card p-1 ring-1 ring-line">{links}</nav> : null}
      {onChangeGroup ? <Button onClick={onChangeGroup}>Zmień grupę</Button> : null}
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
      <span className="w-full truncate text-center">{label}</span>
    </Link>
  );
}

function TabButton({
  label,
  active,
  open,
  icon,
  onClick,
}: {
  label: string;
  active: boolean;
  open?: boolean;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button type="button" aria-expanded={open} className={tabClass(active)} onClick={onClick}>
      <span className={tabIconClass(active)}>{icon}</span>
      <span className="w-full truncate text-center">{label}</span>
    </button>
  );
}

function MoreLink({
  href,
  label,
  active,
  onClick,
}: {
  href: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={cn(
        "flex h-12 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
        active ? "bg-pine text-foam" : "border border-line bg-card text-ink hover:bg-gold-soft",
      )}
    >
      {label}
    </Link>
  );
}

function tabClass(active: boolean) {
  return cn(
    "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl px-2 py-1.5 text-[0.68rem] font-medium tracking-wide outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
    active ? "text-pine-text" : "text-muted hover:text-ink",
  );
}

function tabIconClass(active: boolean) {
  return cn(
    "grid size-8 place-items-center rounded-xl transition-colors",
    active ? "bg-moss text-pine-text" : "text-muted",
  );
}

function desktopLink(item: string, active: boolean) {
  return cn(
    item,
    "font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
    active ? "bg-pine text-foam" : "text-muted hover:bg-paper hover:text-ink",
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

function GroupIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M4 6.5h8.5M12.5 6.5 10.2 4.2M12.5 6.5 10.2 8.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 13.5H7.5M7.5 13.5l2.3 2.3M7.5 13.5l2.3-2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function GuestMenu({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const onLogin = pathname.startsWith("/logowanie");

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Menu"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="grid size-10 place-items-center rounded-full text-ink outline-none transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
      >
        <MoreIcon />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 min-w-40 rounded-2xl border border-line bg-card p-1.5 shadow-[0_8px_30px_rgba(28,25,21,0.12)]">
          <Link
            href="/logowanie"
            role="menuitem"
            aria-current={onLogin ? "page" : undefined}
            onClick={() => setOpen(false)}
            className={cn(
              "flex h-10 items-center rounded-xl px-3 text-sm font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine",
              onLogin ? "bg-pine text-foam" : "text-ink hover:bg-gold-soft",
            )}
          >
            Logowanie
          </Link>
        </div>
      ) : null}
    </div>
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
