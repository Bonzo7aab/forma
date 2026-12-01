"use client";

import { type ReactNode, FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Button, Drawer, Field, Panel, TextArea, TextField } from "@/components/ui";
import { directionCopy, errorText } from "@/lib/format";

export function ExerciseEditor() {
  const exercises = useQuery(api.exercises.listManage);
  const createExercise = useMutation(api.exercises.create);
  const updateExercise = useMutation(api.exercises.update);
  const setActive = useMutation(api.exercises.setActive);
  const moveExercise = useMutation(api.exercises.move);
  const removeExercise = useMutation(api.exercises.remove);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setError(null);
    try {
      await createExercise({
        name: String(data.get("name") ?? ""),
        unit: String(data.get("unit") ?? ""),
        description: String(data.get("description") ?? ""),
        higherIsBetter: data.get("higherIsBetter") === "on",
      });
      form.reset();
      setCreating(false);
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  function exerciseForm() {
    return (
      <form onSubmit={onCreate} className="flex flex-col gap-4">
        <Field label="Nazwa">
          <TextField name="name" required placeholder="Bieg 30 m" />
        </Field>
        <Field label="Jednostka" hint="Na przykład s, cm, m, powt., poziom.">
          <TextField name="unit" required placeholder="s" />
        </Field>
        <Field label="Opis" hint="Opcjonalnie. Jak wykonać pomiar.">
          <TextArea name="description" maxLength={280} placeholder="Sprint na 30 m ze startu wysokiego." />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input name="higherIsBetter" type="checkbox" defaultChecked className="size-4 accent-pine" />
          Wyższy wynik jest lepszy
        </label>
        {error ? <p className="text-sm text-clay">{error}</p> : null}
        <Button type="submit">Dodaj ćwiczenie</Button>
      </form>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="lg:hidden">
        <Button type="button" onClick={() => setCreating(true)}>Nowe ćwiczenie</Button>
        <Drawer open={creating} title="Nowe ćwiczenie" onClose={() => setCreating(false)}>
          {exerciseForm()}
        </Drawer>
      </div>
      <Panel className="hidden lg:block">
        <h2 className="font-serif text-2xl">Nowe ćwiczenie</h2>
        <div className="mt-4">{exerciseForm()}</div>
      </Panel>
      {exercises === undefined ? (
        <div className="h-40 animate-pulse rounded-3xl bg-card" />
      ) : exercises.length === 0 ? (
        <p className="text-sm text-muted">Nie ma jeszcze ćwiczeń. Dodaj pierwsze.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {exercises.map((exercise, index) => (
            <li
              key={exercise.id}
              className={`rounded-3xl border border-line bg-card px-4 py-4 shadow-[0_1px_0_rgba(28,25,21,0.03)] ${exercise.active ? "" : "opacity-70"}`}
            >
              {editing === exercise.id ? (
                <form
                  className="grid gap-3"
                  onSubmit={async (event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    try {
                      await updateExercise({
                        exerciseId: exercise.id as Id<"exercises">,
                        name: String(form.get("name") ?? ""),
                        unit: String(form.get("unit") ?? ""),
                        description: String(form.get("description") ?? ""),
                        higherIsBetter: form.get("higherIsBetter") === "on",
                      });
                      setEditing(null);
                    } catch (cause) {
                      setError(errorText(cause));
                    }
                  }}
                >
                  <TextField name="name" defaultValue={exercise.name} required aria-label="Nazwa" />
                  <TextField name="unit" defaultValue={exercise.unit} required aria-label="Jednostka" />
                  <TextArea name="description" defaultValue={exercise.description} maxLength={280} placeholder="Opis pomiaru" aria-label="Opis" />
                  <label className="flex items-center gap-2 text-sm">
                    <input name="higherIsBetter" type="checkbox" defaultChecked={exercise.higherIsBetter} className="size-4 accent-pine" />
                    Wyższy wynik jest lepszy
                  </label>
                  <div className="flex gap-2">
                    <Button type="submit">Zapisz</Button>
                    <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                      Anuluj
                    </Button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex min-w-0 items-baseline gap-2">
                        <span className="truncate font-serif text-xl tracking-tight">{exercise.name}</span>
                        {!exercise.active ? <span className="shrink-0 text-xs text-muted">ukryte</span> : null}
                      </p>
                      {exercise.description ? <p className="mt-1 text-sm leading-6 text-muted">{exercise.description}</p> : null}
                    </div>
                    <span className="shrink-0 rounded-full bg-moss px-2.5 py-1 text-xs font-medium text-pine">{exercise.unit}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/80 pt-2">
                    <p className="min-w-0 truncate text-xs text-muted">{directionCopy(exercise.higherIsBetter)}</p>
                    <div className="flex shrink-0 items-center">
                      <IconButton
                        label="Wyżej"
                        disabled={index === 0}
                        onClick={() => moveExercise({ exerciseId: exercise.id as Id<"exercises">, direction: "up" })}
                      >
                        <Chevron direction="up" />
                      </IconButton>
                      <IconButton
                        label="Niżej"
                        disabled={index === exercises.length - 1}
                        onClick={() => moveExercise({ exerciseId: exercise.id as Id<"exercises">, direction: "down" })}
                      >
                        <Chevron direction="down" />
                      </IconButton>
                      <span className="mx-1 h-4 w-px bg-line" aria-hidden />
                      <IconButton label="Edytuj" onClick={() => setEditing(exercise.id)}>
                        <Pencil />
                      </IconButton>
                      <IconButton
                        label={exercise.active ? "Ukryj" : "Przywróć"}
                        onClick={() => setActive({ exerciseId: exercise.id as Id<"exercises">, active: !exercise.active })}
                      >
                        {exercise.active ? <EyeOff /> : <Eye />}
                      </IconButton>
                      {confirmId === exercise.id ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            await removeExercise({ exerciseId: exercise.id as Id<"exercises"> });
                            setConfirmId(null);
                          }}
                        >
                          Potwierdź
                        </Button>
                      ) : (
                        <IconButton label="Usuń" danger onClick={() => setConfirmId(exercise.id)}>
                          <Trash />
                        </IconButton>
                      )}
                    </div>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function IconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={danger ? "danger" : "ghost"}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
      className="!size-8 !px-0"
    >
      {children}
    </Button>
  );
}

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      {children}
    </svg>
  );
}

function Chevron({ direction }: { direction: "up" | "down" }) {
  return (
    <Glyph>
      <path d={direction === "up" ? "M5 12.5 10 7.5 15 12.5" : "M5 7.5 10 12.5 15 7.5"} strokeLinecap="round" strokeLinejoin="round" />
    </Glyph>
  );
}

function Pencil() {
  return (
    <Glyph>
      <path d="M12.2 4.2 15.8 7.8 7.5 16.1 3.5 16.5 3.9 12.5Z" strokeLinejoin="round" />
    </Glyph>
  );
}

function Eye() {
  return (
    <Glyph>
      <path d="M2.5 10S5.2 5.5 10 5.5 17.5 10 17.5 10 14.8 14.5 10 14.5 2.5 10 2.5 10Z" />
      <circle cx="10" cy="10" r="2" />
    </Glyph>
  );
}

function EyeOff() {
  return (
    <Glyph>
      <path d="M3.5 4.5 16.5 15.5" strokeLinecap="round" />
      <path d="M8.2 6.1A8 8 0 0 1 10 5.5c4.8 0 7.5 4.5 7.5 4.5a13 13 0 0 1-2.2 2.7M6.2 7.4C4 8.7 2.5 10 2.5 10A13 13 0 0 0 8 13.6" strokeLinecap="round" />
    </Glyph>
  );
}

function Trash() {
  return (
    <Glyph>
      <path d="M4.5 6.5h11M8 6.5V4.8h4V6.5M6.2 6.5l.6 9h6.4l.6-9" strokeLinecap="round" strokeLinejoin="round" />
    </Glyph>
  );
}
