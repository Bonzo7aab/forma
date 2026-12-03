"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { blockKindLabel, planSession, weekdayLabel } from "@/components/training-session";
import { useTrainingBoard, useTrainingOffline } from "@/components/training-offline";
import { Button, Drawer, Loader, Panel } from "@/components/ui";
import { errorText } from "@/lib/format";
import { cn } from "@/lib/cn";

function now() {
  return Date.now();
}

type ExampleTraining = {
  id: string;
  catalogKey: string;
  title: string;
  note: string;
  sortOrder: number;
  blocks: {
    title: string;
    sets: string;
    format?: string;
    items: { name: string; muscle: string; reps: string; note: string; catalogKey: string | null }[];
  }[];
};

export function ExampleTrainings() {
  const live = useQuery(api.exampleTrainings.list);
  const ensureCatalog = useMutation(api.exampleTrainings.ensureCatalog);
  const { offlineEmpty } = useTrainingBoard();
  const { canSync } = useTrainingOffline();
  const ensureExercises = useMutation(api.exampleExercises.ensureCatalog);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const ensured = useRef(false);

  useEffect(() => {
    if (!canSync || live === undefined || ensured.current) return;
    ensured.current = true;
    void Promise.all([ensureCatalog({}), ensureExercises({})])
      .then(([result]) => {
        if (result.inserted > 0) setStatus(`Wczytano ${result.inserted} przykładowych treningów.`);
      })
      .catch((cause) => setError(errorText(cause)));
  }, [canSync, live, ensureCatalog, ensureExercises]);

  if (offlineEmpty && live === undefined) {
    return <p className="text-sm text-muted">Przykłady są dostępne online. Połącz się, żeby je pobrać.</p>;
  }
  if (live === undefined) {
    return <Loader label="Ładowanie przykładów" />;
  }

  return (
    <Panel>
      <div>
        <h2 className="font-serif text-2xl">Przykładowe treningi</h2>
        <p className="mt-2 text-sm leading-6 text-muted">
          Gotowe plany z notatek. Skopiuj wybrany przykład do bieżącego treningu w wybranym dniu.
        </p>
      </div>
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
      {status ? <p className="mt-3 text-sm text-muted">{status}</p> : null}
      {live.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Brak przykładów. Odśwież stronę przy połączeniu.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-4">
          {live.map((training) => (
            <ExampleTrainingCard
              key={training.id}
              training={training}
              canSync={canSync}
              onCopied={(label) => setStatus(`Skopiowano „${training.title}” do ${label}.`)}
              onError={setError}
            />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ExampleTrainingCard({
  training,
  canSync,
  onCopied,
  onError,
}: {
  training: ExampleTraining;
  canSync: boolean;
  onCopied: (label: string) => void;
  onError: (message: string | null) => void;
}) {
  const copyIntoSession = useMutation(api.exampleTrainings.copyIntoSession);
  const createSession = useMutation(api.trainings.createSession);
  const { board } = useTrainingBoard();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const [pending, setPending] = useState(false);
  const exerciseCount = training.blocks.reduce((sum, block) => sum + block.items.length, 0);

  async function copyTo(sessionId: string, label: string) {
    if (!canSync) {
      onError("Potrzebne połączenie.");
      return;
    }
    setPending(true);
    onError(null);
    try {
      await copyIntoSession({
        exampleTrainingId: training.id as Id<"exampleTrainings">,
        targetSessionId: sessionId as Id<"trainingSessions">,
      });
      setPicking(false);
      onCopied(label);
    } catch (cause) {
      onError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function copyToSlot(slotId: string, label: string) {
    const slot = board?.find((row) => row.id === slotId);
    const plan = slot ? planSession(slot) : undefined;
    if (plan) {
      await copyTo(plan.id, label);
      return;
    }
    if (!canSync) {
      onError("Potrzebne połączenie.");
      return;
    }
    setPending(true);
    onError(null);
    try {
      const trainedAt = now();
      const sessionId = await createSession({
        slotId: slotId as Id<"trainingSlots">,
        trainedAt,
        note: training.title,
      });
      await copyIntoSession({
        exampleTrainingId: training.id as Id<"exampleTrainings">,
        targetSessionId: sessionId,
      });
      setPicking(false);
      onCopied(label);
    } catch (cause) {
      onError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  const dayChoices =
    board?.map((slot) => {
      const plan = planSession(slot);
      return {
        slotId: slot.id,
        sessionId: plan?.id,
        label: `${weekdayLabel(slot.weekday)} ${slot.time}`,
      };
    }) ?? [];

  return (
    <li className="rounded-2xl border border-line px-4 py-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            className="text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
          >
            <p className="font-medium">{training.title}</p>
            <p className="mt-1 text-sm text-muted">
              {training.blocks.length} {training.blocks.length === 1 ? "blok" : "bloki"} · {exerciseCount} ćwiczeń
            </p>
          </button>
          {training.note ? <p className="mt-1 text-sm leading-6 text-muted">{training.note}</p> : null}
        </div>
        <div className="flex shrink-0 flex-wrap gap-1">
          <Button type="button" variant="secondary" size="sm" onClick={() => setOpen((value) => !value)}>
            {open ? "Zwiń" : "Pokaż"}
          </Button>
          <Button type="button" size="sm" disabled={pending || dayChoices.length === 0} onClick={() => setPicking(true)}>
            Użyj
          </Button>
        </div>
      </div>
      {dayChoices.length === 0 ? (
        <p className="mt-2 text-sm text-muted">Najpierw dodaj dzień treningu w zakładce Treningi.</p>
      ) : null}
      {open ? (
        <div className="mt-4 flex flex-col gap-4 border-t border-line pt-4">
          {training.blocks.map((block, index) => (
            <div key={`${block.title}-${index}`}>
              <p className="text-xs font-medium uppercase tracking-[0.14em] text-gold">
                {block.title}
                {block.sets || block.format ? (
                  <span className="normal-case tracking-normal text-muted">
                    {" "}
                    · {block.sets ? `${block.sets} ` : ""}
                    {blockKindLabel(block.sets, block.format)}
                  </span>
                ) : null}
              </p>
              <ul className="mt-2">
                {block.items.map((item, itemIndex) => (
                  <li key={`${item.name}-${itemIndex}`} className="flex items-baseline justify-between gap-3 border-t border-line/70 py-1.5 text-sm first:border-t-0 first:pt-0">
                    <span className="min-w-0 truncate">
                      <span className="mr-2 text-muted">{itemIndex + 1}</span>
                      {item.name}
                    </span>
                    {item.reps ? <span className="shrink-0 text-muted">{item.reps}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      <Drawer open={picking} title="Użyj przykładu" onClose={() => setPicking(false)}>
        <p className="text-sm leading-6 text-muted">
          Ćwiczenia z „{training.title}” zostaną dopisane do wybranego dnia. Jeśli dzień ma już trening, przykład dopisze się na koniec.
        </p>
        <ul className="mt-4 flex flex-col gap-2">
          {dayChoices.map((day) => (
            <li key={day.slotId}>
              <button
                type="button"
                disabled={pending}
                onClick={() => void (day.sessionId ? copyTo(day.sessionId, day.label) : copyToSlot(day.slotId, day.label))}
                className={cn(
                  "flex h-12 w-full items-center justify-between rounded-2xl border border-line px-4 text-left text-sm outline-none hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine disabled:opacity-50",
                )}
              >
                <span>{day.label}</span>
                <span className="text-xs text-muted">{day.sessionId ? "Dopisz" : "Nowy trening"}</span>
              </button>
            </li>
          ))}
        </ul>
        {pending ? <p className="mt-3 text-sm text-muted">Kopiowanie…</p> : null}
      </Drawer>
    </li>
  );
}
