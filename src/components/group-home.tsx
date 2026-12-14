"use client";

import { FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Board } from "@/components/board";
import { Header } from "@/components/header";
import { BrandMark } from "@/components/logo";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/format";
import { readGroupToken, subscribeGroupToken, writeGroupToken } from "@/lib/group-session";

export function GroupHome() {
  const viewer = useQuery(api.currentUser.viewer);
  const router = useRouter();
  const searchParams = useSearchParams();
  const stayOnGroups = searchParams.get("grupa") === "1";
  const token = useSyncExternalStore(subscribeGroupToken, readGroupToken, () => null);

  useEffect(() => {
    if (viewer && !stayOnGroups) router.replace("/admin/trening");
  }, [viewer, stayOnGroups, router]);

  if (!stayOnGroups && (viewer === undefined || viewer)) {
    return <div className="min-h-screen bg-paper" />;
  }
  if (token) return <Board token={token} onLeave={() => writeGroupToken(null)} />;
  return <GroupGate onUnlock={writeGroupToken} />;
}

function GroupGate({ onUnlock }: { onUnlock: (token: string) => void }) {
  const viewer = useQuery(api.currentUser.viewer);
  const groups = useQuery(viewer ? api.groups.listManage : api.groups.listPublic, viewer === undefined ? "skip" : {});
  const unlock = useMutation(api.groups.unlock);
  const openGroup = useMutation(api.groups.open);
  const [selected, setSelected] = useState<string | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const admin = viewer != null;
  const chosen = groups?.find((group) => group.name === selected) ?? null;

  async function enter(name: string) {
    setPending(true);
    setSelected(name);
    setError(null);
    try {
      const result = await openGroup({ name });
      onUnlock(result.token);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosen || admin) return;
    setPending(true);
    setError(null);
    try {
      const result = await unlock({ name: chosen.name, password });
      setPassword("");
      onUnlock(result.token);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-paper text-ink">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_110%_70%_at_8%_-12%,var(--moss)_0%,transparent_58%),radial-gradient(ellipse_90%_60%_at_100%_0%,var(--gold-soft)_0%,transparent_52%),radial-gradient(ellipse_80%_50%_at_50%_100%,var(--glow)_0%,transparent_60%)]"
      />
      <Header />
      <main className="relative mx-auto flex w-full max-w-3xl flex-col px-4 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
        <div className="gate-rise flex flex-col items-start">
          <BrandMark className="size-16 sm:size-[4.75rem]" />
          <p className="mt-8 text-[0.7rem] font-semibold uppercase tracking-[0.28em] text-gold">Cztery kwartały</p>
          <h1 className="mt-3 font-sans text-[clamp(3.4rem,12vw,5.75rem)] font-bold leading-[0.92] tracking-tight text-ink">
            Forma
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-muted sm:text-lg">
            {admin
              ? "Otwórz grupę, żeby zobaczyć wyniki i zdjęcia."
              : "Wybierz grupę i podaj hasło. Zobaczysz tylko osoby z tej grupy."}
          </p>
        </div>

        <section className="gate-rise mt-12 sm:mt-16" style={{ animationDelay: "90ms" }} aria-label="Lista grup">
          {groups === undefined ? (
            <div role="status" aria-live="polite" className="flex items-center gap-3 py-8 text-sm text-muted">
              <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-pine motion-reduce:animate-none" aria-hidden />
              Ładowanie grup
            </div>
          ) : groups.length === 0 ? (
            <p className="max-w-md text-sm leading-6 text-muted">
              {admin ? "Nie ma jeszcze żadnej grupy. Dodaj pierwszą w Panelu." : "Administrator nie dodał jeszcze żadnej grupy."}
            </p>
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {groups.map((group, index) => (
                <li key={group.name} className="gate-rise" style={{ animationDelay: `${140 + index * 55}ms` }}>
                  <GroupRow
                    name={group.name}
                    index={index + 1}
                    hasPassword={group.hasPassword}
                    direct={admin}
                    open={!admin && selected === group.name}
                    enterDelay={replacing && selected === group.name ? 130 : 16}
                    password={password}
                    error={selected === group.name ? error : null}
                    pending={pending && selected === group.name}
                    onSelect={() => {
                      if (viewer === undefined) return;
                      if (admin) {
                        void enter(group.name);
                        return;
                      }
                      setReplacing(selected !== null && selected !== group.name);
                      setSelected(selected === group.name ? null : group.name);
                      setPassword("");
                      setError(null);
                    }}
                    onPassword={setPassword}
                    onSubmit={onSubmit}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}

function GroupRow({
  name,
  index,
  hasPassword,
  direct,
  open,
  enterDelay,
  password,
  error,
  pending,
  onSelect,
  onPassword,
  onSubmit,
}: {
  name: string;
  index: number;
  hasPassword: boolean;
  direct: boolean;
  open: boolean;
  enterDelay: number;
  password: string;
  error: string | null;
  pending: boolean;
  onSelect: () => void;
  onPassword: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const [present, setPresent] = useState(false);
  const [shown, setShown] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPresent(true);
      const frame = window.setTimeout(() => setShown(true), enterDelay);
      return () => window.clearTimeout(frame);
    }
    setShown(false);
    const frame = window.setTimeout(() => setPresent(false), 260);
    return () => window.clearTimeout(frame);
  }, [enterDelay, open]);

  useEffect(() => {
    if (shown && hasPassword) field.current?.focus({ preventScroll: true });
  }, [hasPassword, shown]);

  return (
    <div className={cn("transition-colors duration-200", open && "bg-moss/55")}>
      <button
        type="button"
        aria-expanded={direct ? undefined : open}
        aria-busy={direct && pending}
        onClick={onSelect}
        className="group flex w-full items-center gap-4 py-5 text-left outline-none transition-colors hover:bg-card/70 focus-visible:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pine sm:gap-5 sm:py-6"
      >
        <span className="w-8 shrink-0 text-sm font-medium tabular-nums tracking-wide text-muted/70 group-hover:text-gold">
          {String(index).padStart(2, "0")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-2xl font-semibold tracking-tight text-ink sm:text-[1.85rem]">{name}</span>
          <span className="mt-1 block text-sm text-muted">
            {direct
              ? pending
                ? "Otwieranie…"
                : "Otwórz wyniki"
              : hasPassword
                ? open
                  ? "Wpisz hasło poniżej"
                  : "Wymaga hasła"
                : "Brak hasła"}
          </span>
          {direct && error ? (
            <span role="alert" className="mt-1 block text-sm text-clay">
              {error}
            </span>
          ) : null}
        </span>
        {direct && pending ? (
          <span className="size-2.5 shrink-0 animate-pulse rounded-full bg-pine" aria-hidden />
        ) : (
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full border border-line text-muted transition-[transform,background-color,border-color,color] duration-200",
              open ? "rotate-90 border-pine/40 bg-moss text-pine-text" : "group-hover:border-pine/35 group-hover:text-ink",
            )}
          >
            {direct || hasPassword ? <Chevron className="size-4" /> : <Lock className="size-3.5" />}
          </span>
        )}
      </button>
      <div className="group-panel" data-open={shown ? "true" : "false"} inert={shown ? undefined : true}>
        <div className="min-h-0 overflow-hidden">
          {present ? (
            hasPassword ? (
              <form onSubmit={onSubmit} className="group-panel-body flex flex-col gap-3 pb-6 pl-12 sm:pl-[3.25rem]">
                <label className="text-[0.68rem] font-semibold uppercase tracking-[0.18em] text-muted">
                  Hasło grupy
                  <input
                    ref={field}
                    type="password"
                    name="group-password"
                    autoComplete="off"
                    enterKeyHint="go"
                    value={password}
                    onChange={(event) => onPassword(event.target.value)}
                    required
                    minLength={4}
                    placeholder="••••••••"
                    className="mt-2 h-12 w-full rounded-xl border border-line bg-card px-3 text-base text-ink outline-none placeholder:text-muted/60 focus:border-pine sm:max-w-sm"
                  />
                </label>
                {error ? (
                  <p role="alert" className="max-w-sm rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">
                    {error}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={pending || !open}
                  className="inline-flex h-11 w-full items-center justify-center rounded-full bg-pine text-sm font-semibold text-foam outline-none transition-[transform,opacity] hover:bg-pine-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine active:scale-[0.99] disabled:opacity-50 sm:w-auto sm:px-8"
                >
                  {pending ? "Sprawdzanie…" : "Pokaż statystyki"}
                </button>
              </form>
            ) : (
              <p className="group-panel-body max-w-md pb-6 pl-12 text-sm leading-6 text-muted sm:pl-[3.25rem]">
                Administrator nie ustawił jeszcze hasła tej grupy.
              </p>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Chevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M7.5 4.5 13 10l-5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Lock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <rect x="4.5" y="9" width="11" height="7.5" rx="1.5" />
      <path d="M7 9V6.8a3 3 0 0 1 6 0V9" strokeLinecap="round" />
    </svg>
  );
}
