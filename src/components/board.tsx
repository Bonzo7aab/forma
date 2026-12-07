"use client";

import { FormEvent, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { GroupPhotoGallery, GroupPhotoStrip } from "@/components/group-photos";
import { Header } from "@/components/header";
import { Button, Field, Loader, TextField, pickerClass } from "@/components/ui";
import { cn } from "@/lib/cn";
import { dateInputToUtc, directionCopy, errorText, formatDelta, formatValue, scoreTone, sessionLabel, sessionTick, todayInput } from "@/lib/format";

type GroupBoard = Extract<FunctionReturnType<typeof api.board.forGroup>, { ok: true }>;
type TimelineSession = GroupBoard["sessions"][number] | GroupBoard["personalSessions"][number];

export function Board({ token, onLeave }: { token: string; onLeave: () => void }) {
  const data = useQuery(api.board.forGroup, { token });
  useEffect(() => {
    if (data?.ok === false) onLeave();
  }, [data, onLeave]);
  if (data === undefined || !data.ok) return <BoardSkeleton />;
  return <BoardView data={data} token={token} onLeave={onLeave} />;
}

function BoardView({ data, token, onLeave }: { data: GroupBoard; token: string; onLeave: () => void }) {
  const router = useRouter();
  const params = useSearchParams();
  const requested = params.get("osoba");
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"osoba" | "grupa" | "zdjecia">("grupa");
  const [fadeTabs, setFadeTabs] = useState(false);
  const [exerciseId, setExerciseId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const filtered = data.athletes.filter((athlete) =>
    athlete.name.toLocaleLowerCase("pl").includes(query.trim().toLocaleLowerCase("pl")),
  );

  const selected = filtered.find((athlete) => athlete.id === requested) ?? filtered[0] ?? null;
  const measurementCount = selected ? timeline(data, selected.id).length : data.sessions.length;
  const exercise =
    data.exercises.find((item) => item.id === exerciseId) ??
    (selected ? data.exercises.find((item) => seriesEnds(data, selected.id, item.id).latest !== null) : null) ??
    data.exercises[0] ??
    null;
  const session = data.sessions.find((item) => item.id === sessionId) ?? data.sessions.at(-1) ?? null;
  const hasSamples = data.athletes.some((athlete) => athlete.sample);

  function selectMode(next: "osoba" | "grupa" | "zdjecia") {
    if (next !== mode) setFadeTabs(true);
    setMode(next);
  }

  function chooseAthlete(id: string) {
    const next = new URLSearchParams(params.toString());
    next.set("osoba", id);
    router.replace(`/?${next.toString()}`, { scroll: false });
  }

  return (
    <div className="min-h-screen">
      <Header onChangeGroup={onLeave} />
      <main className="mx-auto grid w-full min-w-0 max-w-7xl gap-6 overflow-x-clip px-4 py-6 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:px-8 lg:py-8">
        <aside className="hidden min-w-0 lg:sticky lg:top-24 lg:block lg:max-h-[calc(100vh-7.5rem)] lg:overflow-auto">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-xl tracking-tight">{data.groupName}</h2>
            <p className="text-sm text-muted">
              {data.athletes.length} {pluralAthletes(data.athletes.length)}
            </p>
          </div>
          <AthleteFinder
            data={data}
            query={query}
            onQuery={setQuery}
            athletes={filtered}
            selectedId={selected?.id ?? null}
            mode={mode}
            stacked
            onChoose={(id) => {
              selectMode("osoba");
              chooseAthlete(id);
            }}
          />
        </aside>

        <section className="min-w-0">
          {hasSamples ? (
            <p className="mb-4 rounded-2xl bg-gold-soft px-4 py-3 text-sm text-gold">
              Widzisz dane przykładowe. Administrator może je usunąć i wpisać prawdziwe pomiary.
            </p>
          ) : null}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="text-xs uppercase tracking-[0.18em] text-gold">
                  {mode === "osoba" ? "Przebieg osoby" : mode === "zdjecia" ? "Zdjęcia grupy" : "Widok grupy"}
                </p>
                {mode === "grupa" ? (
                  <Button type="button" variant="secondary" size="sm" className="no-print" onClick={onLeave}>
                    Zmień grupę
                  </Button>
                ) : null}
              </div>
              <h1 className="mt-2 truncate font-serif text-4xl tracking-tight sm:text-5xl">
                {mode === "osoba" && selected ? selected.name : mode === "zdjecia" ? "Zdjęcia" : data.groupName}
              </h1>
              <p className="mt-2 truncate text-sm text-muted">
                {mode === "osoba"
                  ? `${selected?.group || "Bez grupy"} · ${measurementCount} ${pluralSessions(measurementCount)}`
                  : mode === "zdjecia"
                    ? "Tylko osoby z tej grupy je widzą."
                    : "Porównanie wyników z wybranego testu"}
              </p>
            </div>
            <div className="no-print inline-flex w-fit max-w-full self-start rounded-full border border-line bg-card p-1">
              {(
                [
                  ["osoba", "Osoba"],
                  ["grupa", "Grupa"],
                  ["zdjecia", "Zdjęcia"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => selectMode(value)}
                  className={cn(
                    "h-9 rounded-full px-4 text-sm transition-colors duration-200 motion-reduce:transition-none",
                    mode === value ? "bg-pine text-foam" : "text-muted",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div key={mode} className={cn("mt-8", fadeTabs && "tab-fade")}>
            {mode === "osoba" ? (
              <div className="mb-6 lg:hidden">
                <AthleteFinder
                  data={data}
                  query={query}
                  onQuery={setQuery}
                  athletes={filtered}
                  selectedId={selected?.id ?? null}
                  mode={mode}
                  onChoose={(id) => {
                    selectMode("osoba");
                    chooseAthlete(id);
                  }}
                />
              </div>
            ) : null}
            {mode === "grupa" ? (
              <GroupPhotoStrip token={token} groupName={data.groupName} onMore={() => selectMode("zdjecia")} />
            ) : null}
            {mode === "zdjecia" ? <GroupPhotoGallery token={token} groupName={data.groupName} /> : null}
            {mode !== "zdjecia" && data.athletes.length === 0 ? <EmptyBoard /> : null}
            {mode === "osoba" && selected && exercise ? (
              <PersonView
                data={data}
                athleteId={selected.id}
                exerciseId={exercise.id}
                onExercise={setExerciseId}
              />
            ) : null}
            {mode === "grupa" && data.athletes.length > 0 ? (
              <GroupView
                data={data}
                sessionId={session?.id ?? null}
                onSession={setSessionId}
                onOpenAthlete={(id) => {
                  selectMode("osoba");
                  chooseAthlete(id);
                }}
              />
            ) : null}
          </div>
        </section>
      </main>
    </div>
  );
}

function AthleteFinder({
  data,
  query,
  onQuery,
  athletes,
  selectedId,
  mode,
  stacked = false,
  onChoose,
}: {
  data: GroupBoard;
  query: string;
  onQuery: (value: string) => void;
  athletes: GroupBoard["athletes"];
  selectedId: string | null;
  mode: "osoba" | "grupa" | "zdjecia";
  stacked?: boolean;
  onChoose: (id: string) => void;
}) {
  return (
    <>
      <input
        value={query}
        onChange={(event) => onQuery(event.target.value)}
        placeholder="Szukaj osoby"
        className="h-11 w-full rounded-xl border border-line bg-card px-3 text-base outline-none focus:border-pine sm:text-sm"
        aria-label="Szukaj podopiecznego"
      />
      <AddPerson group={data.groupName} />
      <div
        className={cn(
          "mt-3 flex w-full min-w-0 gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          stacked && "lg:flex-col lg:overflow-visible lg:pb-0",
        )}
      >
        {athletes.map((athlete) => {
          const trend = athleteTrend(data, athlete.id);
          const active = selectedId === athlete.id && mode === "osoba";
          return (
            <button
              key={athlete.id}
              type="button"
              onClick={() => onChoose(athlete.id)}
              className={cn(
                "shrink-0 rounded-full border py-2 pr-2.5 pl-3 text-left transition-colors",
                stacked && "lg:w-full lg:rounded-2xl lg:px-3 lg:py-3",
                active ? "border-pine bg-pine text-foam" : "border-line bg-card hover:border-pine/40",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className={cn("font-medium whitespace-nowrap", stacked && "lg:truncate lg:whitespace-normal")}>
                  {athlete.name}
                </span>
                <TrendMark tone={trend} inverted={active} />
              </span>
              <span className={cn("mt-1 hidden text-xs", stacked && "lg:block", active ? "text-foam/70" : "text-muted")}>
                {athlete.group || "Bez grupy"}
              </span>
            </button>
          );
        })}
        {athletes.length === 0 ? <p className="px-1 py-6 text-sm text-muted">Nikt nie pasuje do wyszukiwania.</p> : null}
      </div>
    </>
  );
}

function AddPerson({ group }: { group: string }) {
  const viewer = useQuery(api.currentUser.viewer);
  const createAthlete = useMutation(api.athletes.create);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!viewer) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name;
    setPending(true);
    setError(null);
    try {
      await createAthlete({ name: nextName, group });
      setName("");
      setOpen(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 flex h-11 w-full items-center justify-center rounded-xl border border-dashed border-pine/40 bg-card text-sm font-medium text-pine-text hover:border-pine"
      >
        Dodaj osobę
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-card p-3">
      <TextField
        value={name}
        onChange={(event) => setName(event.target.value)}
        required
        minLength={2}
        placeholder="Imię i nazwisko"
        aria-label="Imię i nazwisko"
      />
      {error ? <p className="text-sm text-clay">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Dodawanie…" : "Dodaj"}</Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Anuluj
        </Button>
      </div>
    </form>
  );
}

function PersonView({
  data,
  athleteId,
  exerciseId,
  onExercise,
}: {
  data: GroupBoard;
  athleteId: string;
  exerciseId: string;
  onExercise: (id: string) => void;
}) {
  const viewer = useQuery(api.currentUser.viewer);
  const removeSession = useMutation(api.sessions.remove);
  const sessions = timeline(data, athleteId);
  const tableSessions = sessions.filter((session) =>
    data.exercises.some((exercise) => lookup(data, athleteId, exercise.id, session.id) !== null),
  );
  const [removeError, setRemoveError] = useState<string | null>(null);
  const exercise = data.exercises.find((item) => item.id === exerciseId) ?? data.exercises[0];
  const compared = data.exercises.filter((item) => {
    const pair = seriesEnds(data, athleteId, item.id);
    return pair.latest && pair.previous;
  }).length;
  const improved = data.exercises.filter((item) => {
    const pair = seriesEnds(data, athleteId, item.id);
    if (!pair.latest || !pair.previous) return false;
    return scoreTone(pair.latest.value, pair.previous.value, item.higherIsBetter) === "up";
  }).length;

  async function onRemove(sessionId: string) {
    const personal = data.personalSessions.find((item) => item.id === sessionId && item.athleteId === athleteId);
    if (!personal) return;
    setRemoveError(null);
    try {
      await removeSession({ sessionId: personal.id });
    } catch (cause) {
      setRemoveError(errorText(cause));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <RecordHistory data={data} athleteId={athleteId} />
      {removeError ? <p className="text-sm text-clay">{removeError}</p> : null}
      {compared > 0 ? (
        <p className="text-sm text-muted">
          <span className="font-medium text-ink">{improved} z {compared}</span> ćwiczeń lepszych niż w poprzednim teście.
        </p>
      ) : (
        <p className="text-sm text-muted">Pierwszy pomiar tej osoby — porównanie pojawi się przy kolejnym teście.</p>
      )}
      <div className="sm:hidden">
        <PersonTable data={data} athleteId={athleteId} sessions={tableSessions} onRemove={viewer ? onRemove : undefined} />
      </div>
      <div className="flex min-w-0 snap-x gap-2 overflow-x-auto overscroll-x-contain pb-1 [scrollbar-width:none] sm:grid sm:snap-none sm:grid-cols-3 sm:overflow-visible sm:pb-0 md:grid-cols-4 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden">
        {exerciseCards(data, athleteId).map(({ item, pair }) => {
          const empty = pair.latest === null;
          const tone = pair.latest && pair.previous ? scoreTone(pair.latest.value, pair.previous.value, item.higherIsBetter) : "flat";
          const active = item.id === exercise.id;
          const caption = exerciseCaption(pair, item.unit);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onExercise(item.id)}
              title={caption}
              className={cn(
                "flex w-[8.75rem] shrink-0 snap-start flex-col rounded-xl border px-2.5 py-2 text-left outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine sm:w-auto",
                empty
                  ? active
                    ? "border-pine/50 bg-line text-muted"
                    : "border-line bg-line/80 text-muted hover:border-muted/45"
                  : active
                    ? "border-pine bg-moss"
                    : "border-line bg-card hover:border-pine/35",
              )}
            >
              <span className={cn("truncate text-[11px] font-semibold tracking-wide", empty ? "text-muted/75" : "text-muted")}>
                {item.name}
              </span>
              <span className="mt-1 flex items-baseline gap-1">
                <span className={cn("font-serif text-[1.35rem] leading-none tabular-nums tracking-tight", empty && "text-muted/55")}>
                  {pair.latest ? formatValue(pair.latest.value, item.unit) : "—"}
                </span>
                {pair.latest ? <span className="text-[11px] text-muted">{item.unit}</span> : null}
              </span>
              <span
                className={cn(
                  "mt-1 truncate text-[11px] leading-4",
                  !empty && tone === "up" && "font-medium text-pine-text",
                  !empty && tone === "down" && "font-medium text-clay",
                  (empty || tone === "flat") && "text-muted/80",
                )}
              >
                {pair.latest && pair.previous ? (
                  <>
                    {tone === "up" ? "↑ " : tone === "down" ? "↓ " : ""}
                    {formatDelta(pair.latest.value, pair.previous.value, item.unit)} {item.unit}
                  </>
                ) : (
                  caption
                )}
              </span>
            </button>
          );
        })}
      </div>
      <article className="rounded-3xl border border-line bg-card p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-serif text-2xl tracking-tight">{exercise.name}</h2>
            <p className="mt-1 text-sm text-muted">{directionCopy(exercise.higherIsBetter)} · {exercise.unit}</p>
            {exercise.description ? <p className="mt-2 max-w-xl text-sm leading-6 text-muted">{exercise.description}</p> : null}
          </div>
        </div>
        <ProgressChart data={data} athleteId={athleteId} exercise={exercise} sessions={sessions} />
        <QuarterList data={data} athleteId={athleteId} exercise={exercise} sessions={sessions} />
      </article>
      <div className="hidden sm:block print:block">
        <PersonTable data={data} athleteId={athleteId} sessions={tableSessions} onRemove={viewer ? onRemove : undefined} />
      </div>
    </div>
  );
}

function scrollMask(edges: { left: boolean; right: boolean }) {
  if (edges.left && edges.right) {
    return "linear-gradient(to right, transparent, #000 1.25rem, #000 calc(100% - 1.75rem), transparent)";
  }
  if (edges.right) return "linear-gradient(to right, #000 calc(100% - 1.75rem), transparent)";
  if (edges.left) return "linear-gradient(to right, transparent, #000 1.25rem)";
  return undefined;
}

function FadingScroll({ count, children }: { count: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const update = () => {
      const max = node.scrollWidth - node.clientWidth;
      const left = node.scrollLeft > 1;
      const right = max - node.scrollLeft > 1;
      setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    return () => {
      node.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [count]);

  const mask = scrollMask(edges);
  return (
    <div
      ref={ref}
      style={mask ? { maskImage: mask, WebkitMaskImage: mask } : undefined}
      className="flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {children}
    </div>
  );
}

function GroupView({
  data,
  sessionId,
  onSession,
  onOpenAthlete,
}: {
  data: GroupBoard;
  sessionId: string | null;
  onSession: (id: string) => void;
  onOpenAthlete: (id: string) => void;
}) {
  const [sortExercise, setSortExercise] = useState<string>("name");
  const session = data.sessions.find((item) => item.id === sessionId) ?? data.sessions.at(-1) ?? null;
  const exercise = data.exercises.find((item) => item.id === sortExercise);
  const rows = data.athletes.slice().sort((a, b) => {
    if (!exercise || !session) return a.name.localeCompare(b.name, "pl");
    const left = lookup(data, a.id, exercise.id, session.id);
    const right = lookup(data, b.id, exercise.id, session.id);
    if (left === null && right === null) return a.name.localeCompare(b.name, "pl");
    if (left === null) return 1;
    if (right === null) return -1;
    const delta = exercise.higherIsBetter ? right - left : left - right;
    return delta || a.name.localeCompare(b.name, "pl");
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {data.sessions.length > 0 ? (
          <FadingScroll count={data.sessions.length}>
            {[...data.sessions].reverse().map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSession(item.id)}
                className={cn(
                  "h-10 shrink-0 rounded-full px-4 text-sm",
                  item.id === session?.id ? "bg-ink text-paper" : "bg-card text-muted",
                )}
              >
                {sessionLabel(item)}
              </button>
            ))}
          </FadingScroll>
        ) : (
          <span className="min-w-0 flex-1" />
        )}
        <label className="flex shrink-0 items-center gap-2 text-sm text-muted">
          <span className="whitespace-nowrap">Sortuj według</span>
          <select
            value={sortExercise}
            onChange={(event) => setSortExercise(event.target.value)}
            className={cn("h-10 max-w-36 rounded-full border border-line bg-card text-sm text-ink sm:max-w-none", pickerClass)}
          >
            <option value="name">Nazwiska</option>
            {data.exercises.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {session?.note ? <p className="text-sm text-muted">{session.note}</p> : null}
      <div className="min-w-0">
        <h2 className="mb-3 font-serif text-2xl tracking-tight sm:sr-only">Wszyscy razem</h2>
        <div className="overflow-x-auto overscroll-x-contain border-y border-line bg-paper -mx-4 sm:mx-0 sm:rounded-3xl sm:border-2 sm:bg-card print:mx-0 print:block print:rounded-3xl print:border-2 print:bg-card">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-line/45 text-left text-xs uppercase tracking-[0.14em] text-muted">
              <th className="sticky left-0 bg-paper px-4 py-3 font-medium sm:bg-card">Osoba</th>
              {data.exercises.map((item) => (
                <th key={item.id} className="px-4 py-3 font-medium">
                  {item.name}
                  <span className="mt-1 block normal-case tracking-normal">{item.unit}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((athlete) => (
              <tr key={athlete.id} className="border-b border-line/35 last:border-0">
                <th className="sticky left-0 bg-paper px-4 py-3 text-left sm:bg-card">
                  <button type="button" onClick={() => onOpenAthlete(athlete.id)} className="text-left">
                    <span className="block font-medium">{athlete.name}</span>
                    <span className="text-xs font-normal text-muted">{athlete.group || "Bez grupy"}</span>
                  </button>
                </th>
                {data.exercises.map((item) => {
                  const value = session ? lookup(data, athlete.id, item.id, session.id) : null;
                  return (
                    <td key={item.id} className="px-4 py-3 tabular-nums">
                      {value === null ? <span className="text-muted">—</span> : formatValue(value, item.unit)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

function PersonTable({
  data,
  athleteId,
  sessions,
  onRemove,
}: {
  data: GroupBoard;
  athleteId: string;
  sessions: TimelineSession[];
  onRemove?: (sessionId: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  return (
    <div className="min-w-0 overflow-x-auto overscroll-x-contain border-y border-line bg-paper -mx-4 sm:mx-0 sm:rounded-3xl sm:border-2 sm:bg-card">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <caption className="sr-only">Wyniki wszystkich testów</caption>
        <thead>
          <tr className="border-b border-line/45 text-left text-xs uppercase tracking-[0.14em] text-muted">
            <th className="sticky left-0 bg-paper px-4 py-3 font-medium sm:bg-card">Ćwiczenie</th>
            {sessions.map((session) => (
              <th key={session.id} className="px-4 py-3 font-medium">
                {sessionLabel(session)}
                {"athleteId" in session && onRemove ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (confirmId === session.id) {
                        setConfirmId(null);
                        onRemove(session.id);
                        return;
                      }
                      setConfirmId(session.id);
                    }}
                    className="mt-1 block text-xs font-normal normal-case tracking-normal text-clay print:hidden"
                  >
                    {confirmId === session.id ? "Potwierdź" : "Usuń"}
                  </button>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.exercises.map((item) => (
            <tr key={item.id} className="border-b border-line/35 last:border-0">
              <th className="sticky left-0 bg-paper px-4 py-3 text-left font-medium sm:bg-card">{item.name}</th>
              {sessions.map((session, index) => {
                const value = lookup(data, athleteId, item.id, session.id);
                const previousSession = sessions[index - 1];
                const previous = previousSession ? lookup(data, athleteId, item.id, previousSession.id) : null;
                const tone = value !== null && previous !== null ? scoreTone(value, previous, item.higherIsBetter) : "flat";
                return (
                  <td key={session.id} className="px-4 py-3 tabular-nums">
                    {value === null ? <span className="text-muted">—</span> : formatValue(value, item.unit)}
                    {value !== null && previous !== null ? (
                      <span className={cn("mt-1 block text-xs", tone === "up" && "text-pine-text", tone === "down" && "text-clay", tone === "flat" && "text-muted")}>
                        {formatDelta(value, previous, item.unit)}
                      </span>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProgressChart({
  data,
  athleteId,
  exercise,
  sessions,
}: {
  data: GroupBoard;
  athleteId: string;
  exercise: GroupBoard["exercises"][number];
  sessions: TimelineSession[];
}) {
  const points = sessions.map((session) => ({
    label: sessionLabel(session),
    tick: sessionTick(session),
    value: lookup(data, athleteId, exercise.id, session.id),
  }));
  const plotted = points.some((point) => point.value !== null);
  if (!plotted) {
    return <p className="py-16 text-center text-sm text-muted">Brak wyników tego ćwiczenia.</p>;
  }
  const numbers = points.flatMap((point) => (point.value === null ? [] : [point.value]));
  const low = Math.min(...numbers);
  const high = Math.max(...numbers);
  const pad = Math.max((high - low) * 0.45, Math.abs(high) * 0.04, 0.2);
  return (
    <div className="mt-4 h-56 sm:h-72">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 28, left: 0, bottom: 4 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis
            dataKey="tick"
            tick={{ fill: "var(--muted)", fontSize: 11 }}
            interval={0}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            domain={[low - pad, high + pad]}
            tick={{ fill: "var(--muted)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={42}
          />
          <Tooltip
            content={({ active, payload }) => {
              const point = payload?.[0]?.payload as { label?: string; value?: unknown } | undefined;
              const value = point?.value;
              if (!active || typeof value !== "number") return null;
              return (
                <div className="rounded-xl border border-line bg-card px-3 py-2 text-sm shadow-sm">
                  <p className="text-muted">{point?.label}</p>
                  <p className="font-medium tabular-nums">
                    {formatValue(value, exercise.unit)} {exercise.unit}
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="var(--pine)"
            strokeWidth={2.5}
            connectNulls={false}
            dot={{ r: 4, stroke: "var(--pine)", strokeWidth: 2, fill: "var(--card)" }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function EmptyBoard() {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-card px-6 py-16 text-center">
      <h1 className="font-serif text-4xl tracking-tight">Jeszcze bez pomiarów</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted">
        Gdy administrator doda podopiecznych, ćwiczenia i pierwszy test, wyniki tej grupy pojawią się tutaj.
      </p>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto w-full max-w-7xl px-4">
        <Loader label="Ładowanie wyników" />
      </main>
    </div>
  );
}

function TrendMark({ tone, inverted }: { tone: "up" | "down" | "flat"; inverted: boolean }) {
  const symbol = tone === "up" ? "↑" : tone === "down" ? "↓" : "·";
  return (
    <span className={cn("text-sm", !inverted && tone === "up" && "text-pine-text", !inverted && tone === "down" && "text-clay", inverted && "text-foam")}>
      {symbol}
    </span>
  );
}

function timeline(data: GroupBoard, athleteId: string) {
  const personal = data.personalSessions.filter((session) => session.athleteId === athleteId);
  return [...data.sessions, ...personal].sort((left, right) => left.testedAt - right.testedAt);
}

function lookup(data: GroupBoard, athleteId: string, exerciseId: string, sessionId: string) {
  const result = data.results.find(
    (item) => item.athleteId === athleteId && item.exerciseId === exerciseId && item.sessionId === sessionId,
  );
  return result ? result.value : null;
}

function exerciseCards(data: GroupBoard, athleteId: string) {
  return data.exercises
    .map((item) => ({ item, pair: seriesEnds(data, athleteId, item.id) }))
    .sort((left, right) => Number(right.pair.latest !== null) - Number(left.pair.latest !== null));
}

function exerciseCaption(pair: ReturnType<typeof seriesEnds>, unit: string) {
  if (!pair.latest) return "Brak danych";
  if (!pair.previous) return "Pierwszy pomiar";
  return `${formatDelta(pair.latest.value, pair.previous.value, unit)} ${unit} · ${sessionTick(pair.previous.session)}`;
}

function seriesEnds(data: GroupBoard, athleteId: string, exerciseId: string) {
  const points = timeline(data, athleteId)
    .map((session) => {
      const value = lookup(data, athleteId, exerciseId, session.id);
      return value === null ? null : { session, value };
    })
    .filter((point): point is { session: TimelineSession; value: number } => point !== null);
  return {
    latest: points.at(-1) ?? null,
    previous: points.length > 1 ? points[points.length - 2] : null,
  };
}

function athleteTrend(data: GroupBoard, athleteId: string) {
  let up = 0;
  let down = 0;
  for (const exercise of data.exercises) {
    const pair = seriesEnds(data, athleteId, exercise.id);
    if (!pair.latest || !pair.previous) continue;
    const tone = scoreTone(pair.latest.value, pair.previous.value, exercise.higherIsBetter);
    if (tone === "up") up += 1;
    if (tone === "down") down += 1;
  }
  if (up === 0 && down === 0) return "flat" as const;
  return up >= down ? ("up" as const) : ("down" as const);
}

function QuarterList({
  data,
  athleteId,
  exercise,
  sessions,
}: {
  data: GroupBoard;
  athleteId: string;
  exercise: GroupBoard["exercises"][number];
  sessions: TimelineSession[];
}) {
  return (
    <ul className="mt-2 divide-y divide-line/35 border-t border-line/45 sm:hidden print:hidden">
      {sessions.map((session, index) => {
        const value = lookup(data, athleteId, exercise.id, session.id);
        const previousSession = sessions[index - 1];
        const previous = previousSession ? lookup(data, athleteId, exercise.id, previousSession.id) : null;
        const tone = value !== null && previous !== null ? scoreTone(value, previous, exercise.higherIsBetter) : "flat";
        const latest = index === sessions.length - 1;
        return (
          <li key={session.id} className={cn("flex items-baseline justify-between gap-3 py-3", latest && "font-medium")}>
            <span>
              <span className="block text-sm">{sessionLabel(session)}</span>
            </span>
            <span className="text-right">
              <span className="block font-serif text-2xl tabular-nums tracking-tight">
                {value === null ? <span className="font-sans text-base font-normal text-muted">—</span> : formatValue(value, exercise.unit)}
              </span>
              {value !== null && previous !== null ? (
                <span className={cn("mt-0.5 block text-xs font-normal", tone === "up" && "text-pine-text", tone === "down" && "text-clay", tone === "flat" && "text-muted")}>
                  {formatDelta(value, previous, exercise.unit)} {exercise.unit}
                </span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function RecordHistory({ data, athleteId }: { data: GroupBoard; athleteId: string }) {
  const viewer = useQuery(api.currentUser.viewer);
  const record = useMutation(api.sessions.recordForAthlete);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(todayInput);
  const [note, setNote] = useState("");
  const [scores, setScores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!viewer) return null;

  const testedAt = dateInputToUtc(date);
  const sharedClash = data.sessions.some((session) => session.testedAt === testedAt);
  const existing = data.personalSessions.find(
    (session) => session.athleteId === athleteId && session.testedAt === testedAt,
  );

  function fillDate(next: string) {
    setDate(next);
    setError(null);
    const stamp = dateInputToUtc(next);
    const personal = data.personalSessions.find(
      (session) => session.athleteId === athleteId && session.testedAt === stamp,
    );
    if (!personal) {
      setNote("");
      setScores({});
      return;
    }
    setNote(personal.note);
    const nextScores: Record<string, string> = {};
    for (const exercise of data.exercises) {
      const value = lookup(data, athleteId, exercise.id, personal.id);
      if (value !== null) nextScores[exercise.id] = String(value);
    }
    setScores(nextScores);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sharedClash) return;
    setError(null);
    let entries;
    try {
      entries = data.exercises.map((exercise) => ({
        exerciseId: exercise.id as Id<"exercises">,
        value: parseMeasurement(scores[exercise.id] ?? "", exercise.name),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : errorText(cause));
      return;
    }
    if (entries.every((entry) => entry.value === null)) {
      setError("Wpisz przynajmniej jeden wynik.");
      return;
    }
    setPending(true);
    try {
      await record({
        athleteId: athleteId as Id<"athletes">,
        testedAt,
        note,
        entries,
      });
      setOpen(false);
      setNote("");
      setScores({});
    } catch (cause) {
      setError(cause instanceof Error && cause.message.startsWith("Wynik") ? cause.message : errorText(cause));
    } finally {
      setPending(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          fillDate(todayInput());
        }}
        className="no-print flex h-10 items-center self-start rounded-full border border-dashed border-pine/40 bg-card px-4 text-sm font-medium text-pine-text hover:border-pine"
      >
        Dodaj pomiar
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="no-print flex flex-col gap-4 rounded-3xl border border-line bg-card p-4 sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Data pomiaru">
          <TextField type="date" value={date} onChange={(event) => fillDate(event.target.value)} required />
        </Field>
        <Field label="Notatka">
          <TextField value={note} onChange={(event) => setNote(event.target.value)} placeholder="Opcjonalnie" />
        </Field>
      </div>
      {data.exercises.length === 0 ? (
        <p className="text-sm text-muted">Najpierw dodaj ćwiczenia.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.exercises.map((exercise) => (
            <Field key={exercise.id} label={`${exercise.name} (${exercise.unit})`}>
              <TextField
                inputMode="decimal"
                value={scores[exercise.id] ?? ""}
                aria-label={exercise.name}
                onChange={(event) => {
                  const value = event.target.value;
                  setScores((current) => ({ ...current, [exercise.id]: value }));
                }}
              />
            </Field>
          ))}
        </div>
      )}
      {existing ? <p className="text-sm text-muted">Ten pomiar już jest. Zapis zaktualizuje wyniki.</p> : null}
      {sharedClash ? <p className="text-sm text-clay">Na ten dzień jest już test.</p> : null}
      {error ? <p className="text-sm text-clay">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending || sharedClash || data.exercises.length === 0}>
          {pending ? "Zapisywanie…" : "Zapisz"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setError(null);
          }}
        >
          Anuluj
        </Button>
      </div>
    </form>
  );
}

function parseMeasurement(raw: string, exercise: string) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed.replace(",", "."));
  if (!Number.isFinite(value) || value <= 0 || value > 100000) {
    throw new Error(`Wynik „${exercise}” musi być liczbą większą od zera.`);
  }
  return value;
}

function pluralAthletes(count: number) {
  if (count === 1) return "osoba";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "osoby";
  return "osób";
}

function pluralSessions(count: number) {
  if (count === 1) return "pomiar";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "pomiary";
  return "pomiarów";
}
