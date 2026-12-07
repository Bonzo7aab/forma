"use client";

import { FormEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { Board } from "@/components/board";
import { Header } from "@/components/header";
import { Loader, Panel } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/format";
import { readGroupToken, subscribeGroupToken, writeGroupToken } from "@/lib/group-session";

export function GroupHome() {
  const token = useSyncExternalStore(subscribeGroupToken, readGroupToken, () => null);
  if (token) return <Board token={token} onLeave={() => writeGroupToken(null)} />;
  return <GroupGate onUnlock={writeGroupToken} />;
}

function GroupGate({ onUnlock }: { onUnlock: (token: string) => void }) {
  const groups = useQuery(api.groups.listPublic);
  const viewer = useQuery(api.currentUser.viewer);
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
    <div className="min-h-screen bg-paper">
      <Header />
      <main>
        <section className="bg-pine text-foam dark:bg-pine-deep">
          <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:py-16">
            <h1 className="max-w-xl font-serif text-4xl leading-[1.08] tracking-tight sm:text-6xl">
              Wybierz grupę
            </h1>
            <p className="mt-3 max-w-md text-base leading-7 text-foam/80 sm:mt-4">
              {admin
                ? "Wybierz grupę, żeby otworzyć jej statystyki."
                : "Statystyki otwierają się po haśle grupy. Widać wtedy tylko osoby z tej grupy."}
            </p>
          </div>
        </section>
        <section className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-10">
          {groups === undefined ? (
            <Loader label="Ładowanie grup" />
          ) : groups.length === 0 ? (
            <Panel>
              <p className="text-sm text-muted">Administrator nie dodał jeszcze żadnej grupy.</p>
            </Panel>
          ) : (
            <div className="grid items-start gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
              {groups.map((group) => (
                <GroupCard
                  key={group.name}
                  name={group.name}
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
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function GroupCard({
  name,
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
    <div
      className={cn(
        "rounded-2xl border transition-[background-color,border-color,color] duration-200 ease-out motion-reduce:transition-none sm:rounded-3xl",
        open ? "border-pine bg-pine text-foam" : "border-line bg-card hover:border-pine/50",
      )}
    >
      <button
        type="button"
        aria-expanded={direct ? undefined : open}
        aria-busy={direct && pending}
        onClick={onSelect}
        className="flex w-full items-center gap-3 rounded-2xl py-4 pr-6 pl-4 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold sm:rounded-3xl sm:py-6 sm:pr-8 sm:pl-5"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-serif text-2xl tracking-tight sm:text-3xl">{name}</span>
          {direct && pending ? <span className="mt-1 block text-sm font-sans text-muted">Otwieranie…</span> : null}
          {direct && error ? (
            <span role="alert" className="mt-1 block text-sm font-sans text-clay">
              {error}
            </span>
          ) : null}
        </span>
        {direct && pending ? null : (
          <Chevron className={cn("size-5 shrink-0 transition-transform duration-200", open ? "rotate-90 text-foam/80" : "text-gold")} />
        )}
      </button>
      <div className="group-panel" data-open={shown ? "true" : "false"} inert={shown ? undefined : true}>
        <div className="min-h-0 overflow-hidden">
          {present ? (
            hasPassword ? (
              <form onSubmit={onSubmit} className="group-panel-body flex flex-col gap-3 px-4 pb-4 sm:px-5 sm:pb-5">
                <label className="text-xs font-medium uppercase tracking-[0.16em] text-foam/70">
                  Hasło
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
                    placeholder="Hasło grupy"
                    className="mt-2 h-12 w-full rounded-xl border border-transparent bg-paper px-3 text-base text-ink outline-none placeholder:text-muted/70 focus:border-gold"
                  />
                </label>
                {error ? (
                  <p role="alert" className="rounded-xl bg-paper px-3 py-2 text-sm text-clay">
                    {error}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={pending || !open}
                  className="inline-flex h-11 w-full items-center justify-center rounded-full bg-paper text-sm font-medium text-pine-text outline-none hover:bg-gold-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foam disabled:opacity-50"
                >
                  {pending ? "Sprawdzanie…" : "Pokaż statystyki"}
                </button>
              </form>
            ) : (
              <p className="group-panel-body px-4 pb-4 text-sm leading-6 text-foam/80 sm:px-5 sm:pb-5">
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
