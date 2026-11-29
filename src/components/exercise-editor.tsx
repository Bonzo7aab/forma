"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { Button, Field, Panel, TextArea, TextField } from "@/components/ui";
import { directionCopy, errorText } from "@/lib/format";

export function ExerciseEditor() {
  const exercises = useQuery(api.exercises.listManage);
  const createExercise = useMutation(api.exercises.create);
  const updateExercise = useMutation(api.exercises.update);
  const setActive = useMutation(api.exercises.setActive);
  const moveExercise = useMutation(api.exercises.move);
  const removeExercise = useMutation(api.exercises.remove);
  const [error, setError] = useState<string | null>(null);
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
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <Panel>
        <h2 className="font-serif text-2xl">Nowe ćwiczenie</h2>
        <form onSubmit={onCreate} className="mt-4 flex flex-col gap-4">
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
      </Panel>
      <Panel>
        {exercises === undefined ? (
          <div className="h-40 animate-pulse rounded-2xl bg-paper" />
        ) : (
          <ul className="flex flex-col gap-3">
            {exercises.map((exercise, index) => (
              <li key={exercise.id} className="rounded-2xl border border-line px-4 py-3">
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
                    <TextField name="name" defaultValue={exercise.name} required />
                    <TextField name="unit" defaultValue={exercise.unit} required />
                    <TextArea name="description" defaultValue={exercise.description} maxLength={280} placeholder="Opis pomiaru" />
                    <label className="flex items-center gap-2 text-sm">
                      <input name="higherIsBetter" type="checkbox" defaultChecked={exercise.higherIsBetter} className="size-4 accent-pine" />
                      Wyższy wynik jest lepszy
                    </label>
                    <Button type="submit">Zapisz</Button>
                  </form>
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium">
                        {exercise.name}
                        {!exercise.active ? <span className="ml-2 text-xs text-muted">ukryte</span> : null}
                      </p>
                      <p className="text-sm text-muted">
                        {exercise.unit} · {directionCopy(exercise.higherIsBetter)}
                      </p>
                      {exercise.description ? <p className="mt-1 text-sm leading-6 text-muted">{exercise.description}</p> : null}
                    </div>
                    <div className="flex flex-wrap gap-1 rounded-lg bg-paper px-1.5 py-1 ring-1 ring-line">
                      <Button variant="ghost" disabled={index === 0} onClick={() => moveExercise({ exerciseId: exercise.id as Id<"exercises">, direction: "up" })}>
                        Wyżej
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={index === exercises.length - 1}
                        onClick={() => moveExercise({ exerciseId: exercise.id as Id<"exercises">, direction: "down" })}
                      >
                        Niżej
                      </Button>
                      <Button variant="ghost" onClick={() => setEditing(exercise.id)}>Edytuj</Button>
                      <Button variant="ghost" onClick={() => setActive({ exerciseId: exercise.id as Id<"exercises">, active: !exercise.active })}>
                        {exercise.active ? "Ukryj" : "Przywróć"}
                      </Button>
                      {confirmId === exercise.id ? (
                        <Button
                          variant="danger"
                          onClick={async () => {
                            await removeExercise({ exerciseId: exercise.id as Id<"exercises"> });
                            setConfirmId(null);
                          }}
                        >
                          Potwierdź
                        </Button>
                      ) : (
                        <Button variant="danger" onClick={() => setConfirmId(exercise.id)}>Usuń</Button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
