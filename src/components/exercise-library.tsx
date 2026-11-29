"use client";

import { FormEvent, useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Button, Field, Panel, SelectField, TextArea, TextField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/format";

type Muscle = FunctionReturnType<typeof api.exampleExercises.muscles>[number];
type Example = FunctionReturnType<typeof api.exampleExercises.list>[number];

function muscleFromInput(muscles: Muscle[], value: string) {
  const match = muscles.find((muscle) => muscle.id === value);
  if (!match) {
    throw new Error("Wybierz partię mięśniową.");
  }
  return match.id;
}

function muscleLabel(muscles: Muscle[], id: Muscle["id"]) {
  return muscles.find((muscle) => muscle.id === id)?.label ?? id;
}

export function ExerciseLibrary() {
  const muscles = useQuery(api.exampleExercises.muscles);
  const exercises = useQuery(api.exampleExercises.list);
  const loadExamples = useMutation(api.exampleExercises.loadExamples);
  const [muscleFilter, setMuscleFilter] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loadingExamples, setLoadingExamples] = useState(false);

  async function onLoad() {
    setLoadingExamples(true);
    setError(null);
    setStatus(null);
    try {
      const result = await loadExamples({});
      setStatus(result.loaded ? `Wczytano ${result.count} przykładowych ćwiczeń.` : "Przykłady są już w bibliotece.");
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoadingExamples(false);
    }
  }

  const visible =
    exercises?.filter((exercise) => muscleFilter === "all" || exercise.muscle === muscleFilter) ?? [];

  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">Wszystkie partie</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Biblioteka jest tylko w panelu. Usunięcie przykładu nie kasuje ćwiczeń już wpisanych do treningu.
          </p>
        </div>
        <NewExerciseButton muscles={muscles ?? []} onCreated={() => setStatus("Dodano ćwiczenie.")} />
      </div>
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
      {status ? <p className="mt-3 text-sm text-muted">{status}</p> : null}
        {muscles === undefined || exercises === undefined ? (
          <div className="mt-4 h-40 animate-pulse rounded-2xl bg-paper" />
        ) : exercises.length === 0 ? (
          <div className="mt-4 flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Biblioteka jest pusta. Wczytaj przykłady dla wszystkich partii albo dodaj własne ćwiczenie.</p>
            <Button type="button" disabled={loadingExamples} onClick={onLoad}>
              {loadingExamples ? "Wczytywanie…" : "Wczytaj przykłady"}
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              <FilterChip active={muscleFilter === "all"} onClick={() => setMuscleFilter("all")}>
                Wszystkie
              </FilterChip>
              {muscles.map((muscle) => (
                <FilterChip
                  key={muscle.id}
                  active={muscleFilter === muscle.id}
                  onClick={() => setMuscleFilter(muscle.id)}
                >
                  {muscle.label}
                </FilterChip>
              ))}
            </div>
            {visible.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Brak ćwiczeń dla tej partii.</p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {visible.map((exercise) => (
                  <LibraryRow key={exercise.id} exercise={exercise} muscles={muscles} />
                ))}
              </ul>
            )}
          </>
        )}
    </Panel>
  );
}

function NewExerciseButton({ muscles, onCreated }: { muscles: Muscle[]; onCreated: () => void }) {
  const createExercise = useMutation(api.exampleExercises.create);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError(null);
    try {
      await createExercise({
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        description: String(data.get("description") ?? ""),
      });
      form.reset();
      setOpen(false);
      onCreated();
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="relative shrink-0">
      <Button type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open}>
        Nowe ćwiczenie
      </Button>
      {open ? (
        <>
          <button type="button" className="fixed inset-0 z-30 cursor-default" aria-label="Zamknij" onClick={() => setOpen(false)} />
          <div className="absolute top-full right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2.5rem)] rounded-3xl border border-line bg-card p-4 shadow-[0_16px_40px_rgba(28,25,21,0.12)]">
            <h3 className="font-serif text-2xl">Nowe ćwiczenie</h3>
            <p className="mt-2 text-sm leading-6 text-muted">Przykład do planu treningu. To nie jest pomiar z testów kwartalnych.</p>
            <form onSubmit={onCreate} className="mt-4 flex flex-col gap-4">
              <Field label="Nazwa">
                <TextField name="name" required minLength={2} maxLength={80} placeholder="Pompki klasyczne" autoFocus />
              </Field>
              <Field label="Partia">
                <SelectField name="muscle" key={muscles[0]?.id ?? "pending"} required disabled={muscles.length === 0} defaultValue={muscles[0]?.id ?? ""}>
                  {muscles.map((muscle) => (
                    <option key={muscle.id} value={muscle.id}>
                      {muscle.label}
                    </option>
                  ))}
                </SelectField>
              </Field>
              <Field label="Opis" hint="Jak wykonać ćwiczenie. Opcjonalnie.">
                <TextArea name="description" maxLength={280} placeholder="Dłonie pod barkami, ciało w jednej linii." />
              </Field>
              {error ? <p className="text-sm text-clay">{error}</p> : null}
              <div className="flex gap-2">
                <Button type="submit" disabled={pending || muscles.length === 0}>
                  {pending ? "Zapisywanie…" : "Dodaj ćwiczenie"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  Anuluj
                </Button>
              </div>
            </form>
          </div>
        </>
      ) : null}
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 rounded-full px-3 text-sm transition-colors",
        active ? "bg-pine text-paper" : "border border-line text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function LibraryRow({ exercise, muscles }: { exercise: Example; muscles: Muscle[] }) {
  const updateExercise = useMutation(api.exampleExercises.update);
  const removeExercise = useMutation(api.exampleExercises.remove);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateExercise({
        exampleExerciseId: exercise.id as Id<"exampleExercises">,
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        description: String(data.get("description") ?? ""),
      });
      setEditing(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  return (
    <li className="rounded-2xl border border-line px-4 py-3">
      {editing ? (
        <form onSubmit={onSave} className="flex flex-col gap-3">
          <TextField name="name" required minLength={2} maxLength={80} defaultValue={exercise.name} aria-label="Nazwa" />
          <SelectField name="muscle" required defaultValue={exercise.muscle} aria-label="Partia">
            {muscles.map((muscle) => (
              <option key={muscle.id} value={muscle.id}>
                {muscle.label}
              </option>
            ))}
          </SelectField>
          <TextArea name="description" maxLength={280} defaultValue={exercise.description} aria-label="Opis" />
          {error ? <p className="text-sm text-clay">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Zapisywanie…" : "Zapisz"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Anuluj
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="font-medium">{exercise.name}</p>
            <p className="text-sm text-muted">{muscleLabel(muscles, exercise.muscle)}</p>
            {exercise.description ? <p className="mt-1 text-sm leading-6 text-muted">{exercise.description}</p> : null}
          </div>
          <div className="flex shrink-0 flex-wrap gap-1 rounded-lg bg-paper px-1.5 py-1 ring-1 ring-line">
            <Button variant="ghost" onClick={() => setEditing(true)}>
              Edytuj
            </Button>
            {confirm ? (
              <Button
                variant="danger"
                onClick={async () => {
                  setError(null);
                  try {
                    await removeExercise({ exampleExerciseId: exercise.id as Id<"exampleExercises"> });
                  } catch (cause) {
                    setError(errorText(cause));
                    setConfirm(false);
                  }
                }}
              >
                Potwierdź
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirm(true)}>
                Usuń
              </Button>
            )}
          </div>
        </div>
      )}
      {error && !editing ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
    </li>
  );
}
