"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import { api } from "@convex/_generated/api";
import { orderedSkills, skillList, skillProgression, type SkillId } from "@convex/lib/skills";
import type { ExampleExercise, MuscleOption } from "@/lib/training-model";
import { useTrainingBoard, useTrainingOffline } from "@/components/training-offline";
import { Button, Drawer, Field, Loader, Panel, SelectField, TextArea, TextField } from "@/components/ui";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/format";

type Muscle = MuscleOption;
type Example = ExampleExercise;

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

function exerciseSkills(exercise: Example): SkillId[] {
  return Array.isArray(exercise.skills) ? exercise.skills : [];
}

function skillsFromForm(data: FormData) {
  return orderedSkills(data.getAll("skills").map(String));
}

function skillLabel(id: SkillId) {
  return skillList.find((skill) => skill.id === id)?.label ?? id;
}

function equipmentFromInput(value: string): Example["equipment"] {
  if (value === "kettlebell" || value === "cialo") return value;
  throw new Error("Wybierz sprzęt.");
}

export function ExerciseLibrary() {
  const liveMuscles = useQuery(api.exampleExercises.muscles);
  const liveExercises = useQuery(api.exampleExercises.list);
  const { muscles: cachedMuscles, library: cachedExercises } = useTrainingBoard();
  const { canSync, hydrated } = useTrainingOffline();
  const muscles = liveMuscles ?? (hydrated ? cachedMuscles : undefined);
  const exercises = liveExercises ?? (hydrated ? cachedExercises : undefined);
  const loadExamples = useMutation(api.exampleExercises.loadExamples);
  const ensureCatalog = useMutation(api.exampleExercises.ensureCatalog);
  const [muscleFilter, setMuscleFilter] = useState<string>("all");
  const [skillFilter, setSkillFilter] = useState<SkillId | "all">("all");
  const [gearFilter, setGearFilter] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loadingExamples, setLoadingExamples] = useState(false);
  const ensured = useRef(false);

  useEffect(() => {
    if (!canSync || exercises === undefined || ensured.current) return;
    ensured.current = true;
    void ensureCatalog({}).catch((cause) => setError(errorText(cause)));
  }, [canSync, exercises, ensureCatalog]);

  async function onLoad() {
    if (!canSync) {
      setError("Potrzebne połączenie.");
      return;
    }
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

  const kettlebellCount = exercises?.filter((exercise) => exercise.equipment === "kettlebell").length ?? 0;
  const visible =
    exercises?.filter((exercise) => {
      if (muscleFilter !== "all" && exercise.muscle !== muscleFilter) return false;
      if (skillFilter !== "all" && !exerciseSkills(exercise).includes(skillFilter)) return false;
      if (gearFilter && exercise.equipment !== "kettlebell") return false;
      return true;
    }) ?? [];
  if (skillFilter !== "all") {
    const order = skillProgression[skillFilter];
    const rank = (key: string | null) => {
      if (!key) return order.length;
      const index = order.indexOf(key);
      return index === -1 ? order.length : index;
    };
    visible.sort((a, b) => rank(a.catalogKey) - rank(b.catalogKey) || a.name.localeCompare(b.name, "pl"));
  }
  const heading =
    skillFilter !== "all"
      ? skillLabel(skillFilter)
      : muscleFilter === "all"
        ? "Wszystkie partie"
        : muscleLabel(muscles ?? [], muscleFilter as Muscle["id"]);

  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl">{heading}</h2>
          <p className="mt-2 text-sm leading-6 text-muted">
            Biblioteka jest tylko w panelu. Usunięcie przykładu nie kasuje ćwiczeń już wpisanych do treningu.
          </p>
        </div>
        <NewExerciseButton muscles={muscles ?? []} canSync={canSync} onCreated={() => setStatus("Dodano ćwiczenie.")} />
      </div>
      {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
      {status ? <p className="mt-3 text-sm text-muted">{status}</p> : null}
        {muscles === undefined || exercises === undefined ? (
          <Loader label="Ładowanie biblioteki" />
        ) : exercises.length === 0 ? (
          <div className="mt-4 flex flex-col items-start gap-3">
            <p className="text-sm text-muted">Biblioteka jest pusta. Wczytaj przykłady dla wszystkich partii albo dodaj własne ćwiczenie.</p>
            <Button type="button" disabled={loadingExamples} onClick={onLoad}>
              {loadingExamples ? "Wczytywanie…" : "Wczytaj przykłady"}
            </Button>
          </div>
        ) : (
          <>
            <div className="mt-4">
              <p className="mb-2 text-xs uppercase tracking-[0.18em] text-muted">Partie</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <FilterChip active={muscleFilter === "all"} onClick={() => setMuscleFilter("all")}>
                  Wszystkie
                </FilterChip>
                <FilterChip active={gearFilter} tone="gold" onClick={() => setGearFilter((on) => !on)}>
                  {`Kettlebell ${kettlebellCount}`}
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
            </div>
            <div className="mt-3">
              <p className="mb-2 text-xs uppercase tracking-[0.18em] text-muted">Figury</p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                <FilterChip active={skillFilter === "all"} onClick={() => setSkillFilter("all")}>
                  Wszystkie
                </FilterChip>
                {skillList.map((skill) => (
                  <FilterChip key={skill.id} active={skillFilter === skill.id} onClick={() => setSkillFilter(skill.id)}>
                    {skill.label}
                  </FilterChip>
                ))}
              </div>
            </div>
            {visible.length === 0 ? (
              <p className="mt-4 text-sm text-muted">
                {gearFilter
                  ? skillFilter !== "all"
                    ? "Brak ćwiczeń kettlebell dla tej figury."
                    : "Brak ćwiczeń kettlebell dla tego wyboru."
                  : skillFilter !== "all"
                    ? "Brak ćwiczeń dla tej figury."
                    : "Brak ćwiczeń dla tej partii."}
              </p>
            ) : (
              <ul className="mt-4 flex flex-col gap-3">
                {visible.map((exercise) => (
                  <LibraryRow key={exercise.id} exercise={exercise} muscles={muscles} canSync={canSync} />
                ))}
              </ul>
            )}
          </>
        )}
    </Panel>
  );
}

function NewExerciseButton({ muscles, canSync, onCreated }: { muscles: Muscle[]; canSync: boolean; onCreated: () => void }) {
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
    if (!canSync) {
      setError("Potrzebne połączenie.");
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setError(null);
    try {
      await createExercise({
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        description: String(data.get("description") ?? ""),
        equipment: equipmentFromInput(String(data.get("equipment") ?? "")),
        skills: skillsFromForm(data),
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

  function exerciseForm() {
    return (
    <>
      <p className="text-sm leading-6 text-muted">Przykład do planu treningu. To nie jest pomiar z testów kwartalnych.</p>
      <form onSubmit={onCreate} className="mt-4 flex flex-col gap-4">
        <Field label="Nazwa">
          <TextField name="name" required minLength={2} maxLength={80} placeholder="Pompki klasyczne" />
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
        <Field label="Sprzęt">
          <SelectField name="equipment" required defaultValue="cialo">
            <option value="cialo">Masa ciała</option>
            <option value="kettlebell">Kettlebell</option>
          </SelectField>
        </Field>
        <SkillFields />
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
    </>
    );
  }

  return (
    <div className="relative shrink-0">
      <Button type="button" onClick={() => setOpen((current) => !current)} aria-expanded={open}>
        Nowe ćwiczenie
      </Button>
      <div className="sm:hidden">
        <Drawer open={open} title="Nowe ćwiczenie" onClose={() => setOpen(false)}>
          {exerciseForm()}
        </Drawer>
      </div>
      {open ? (
        <>
          <button type="button" className="fixed inset-0 z-30 hidden cursor-default sm:block" aria-label="Zamknij" onClick={() => setOpen(false)} />
          <div className="absolute top-full right-0 z-40 mt-2 hidden w-80 max-w-[calc(100vw-2.5rem)] rounded-3xl border border-line bg-card p-4 shadow-[0_16px_40px_rgba(28,25,21,0.12)] sm:block">
            <h3 className="font-serif text-2xl">Nowe ćwiczenie</h3>
            <div className="mt-2">{exerciseForm()}</div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function SkillFields({ selected }: { selected?: readonly SkillId[] }) {
  const chosen = new Set(selected ?? []);
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <span className="font-medium">Figury</span>
      <div className="flex flex-wrap gap-2">
        {skillList.map((skill) => (
          <label key={skill.id} className="inline-flex h-9 items-center gap-2 rounded-full border border-line px-3">
            <input
              type="checkbox"
              name="skills"
              value={skill.id}
              defaultChecked={chosen.has(skill.id)}
              className="accent-pine"
            />
            {skill.label}
          </label>
        ))}
      </div>
      <span className="text-xs leading-5 text-muted">Opcjonalnie. Jedno ćwiczenie może należeć do kilku figur.</span>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
  tone = "default",
}: {
  active: boolean;
  onClick: () => void;
  children: string;
  tone?: "default" | "gold";
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "h-9 shrink-0 rounded-full px-3 text-sm transition-colors",
        active
          ? "bg-pine text-paper"
          : tone === "gold"
            ? "border border-gold bg-gold-soft text-gold"
            : "border border-line text-muted hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function LibraryRow({ exercise, muscles, canSync }: { exercise: Example; muscles: Muscle[]; canSync: boolean }) {
  const updateExercise = useMutation(api.exampleExercises.update);
  const removeExercise = useMutation(api.exampleExercises.remove);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSync) {
      setError("Potrzebne połączenie.");
      return;
    }
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateExercise({
        exampleExerciseId: exercise.id as Id<"exampleExercises">,
        name: String(data.get("name") ?? ""),
        muscle: muscleFromInput(muscles, String(data.get("muscle") ?? "")),
        description: String(data.get("description") ?? ""),
        equipment: equipmentFromInput(String(data.get("equipment") ?? "")),
        skills: skillsFromForm(data),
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
          <SelectField name="equipment" required defaultValue={exercise.equipment} aria-label="Sprzęt">
            <option value="cialo">Masa ciała</option>
            <option value="kettlebell">Kettlebell</option>
          </SelectField>
          <TextArea name="description" maxLength={280} defaultValue={exercise.description} aria-label="Opis" />
          <SkillFields selected={exerciseSkills(exercise)} />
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
          <div className="min-w-0">
            <p className="font-medium">{exercise.name}</p>
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <span>{muscleLabel(muscles, exercise.muscle)}</span>
              {exerciseSkills(exercise).map((id) => (
                <span key={id} className="rounded-full bg-moss px-2 py-0.5 text-xs font-medium text-ink">
                  {skillLabel(id)}
                </span>
              ))}
              {exercise.equipment === "kettlebell" ? (
                <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-medium text-gold">Kettlebell</span>
              ) : null}
            </p>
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
                  if (!canSync) {
                    setError("Potrzebne połączenie.");
                    setConfirm(false);
                    return;
                  }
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
