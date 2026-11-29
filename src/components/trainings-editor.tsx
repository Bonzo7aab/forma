"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@convex/_generated/api";
import {
  WorkoutPlan,
  planSession,
  useAddTraining,
  useTrainingBoard,
  weekdayFromInput,
  weekdayLabel,
  weekdays,
} from "@/components/training-session";
import { Button, Field, Panel, SelectField, TextField } from "@/components/ui";
import { errorText } from "@/lib/format";

export function TrainingsEditor() {
  const { board, muscles, library, ready } = useTrainingBoard();

  if (!ready || board === undefined) {
    return <div className="h-80 animate-pulse rounded-3xl bg-card" />;
  }
  if (board.length === 0) {
    return (
      <Panel>
        <p className="text-sm text-muted">Nie ma jeszcze dni treningów.</p>
      </Panel>
    );
  }

  return (
    <div className="-mx-4 flex flex-col gap-8 sm:mx-0 sm:gap-4">
      {board.map((slot) => (
        <SlotSection key={slot.id} slot={slot} muscles={muscles} library={library} />
      ))}
    </div>
  );
}

function SlotSection({
  slot,
  muscles,
  library,
}: {
  slot: NonNullable<ReturnType<typeof useTrainingBoard>["board"]>[number];
  muscles: ReturnType<typeof useTrainingBoard>["muscles"];
  library: ReturnType<typeof useTrainingBoard>["library"];
}) {
  const updateSlot = useMutation(api.trainings.updateSlot);
  const removeSlot = useMutation(api.trainings.removeSlot);
  const createBlock = useMutation(api.trainings.createBlock);
  const { add, pending: adding, error: addError } = useAddTraining(slot);
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const heading = `${weekdayLabel(slot.weekday)} ${slot.time}`;
  const plan = planSession(slot);

  async function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setPending(true);
    setError(null);
    try {
      await updateSlot({
        slotId: slot.id,
        weekday: weekdayFromInput(String(data.get("weekday") ?? "")),
        time: String(data.get("time") ?? ""),
        note: slot.note,
      });
      setEditing(false);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setPending(false);
    }
  }

  async function onCreateSession() {
    setComposing(true);
    if (!plan) {
      await add();
      return;
    }
    const hasEmpty = plan.blocks.some((block) => block.items.length === 0);
    if (hasEmpty) return;
    try {
      await createBlock({ sessionId: plan.id });
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <section className="sm:rounded-3xl sm:border sm:border-line sm:bg-card/90 sm:p-5 sm:shadow-[0_1px_0_rgba(28,25,21,0.03)]">
      {editing ? (
        <form onSubmit={onSave} className="grid gap-3 px-4 sm:grid-cols-2 sm:px-0">
          <Field label="Dzień">
            <SelectField name="weekday" required defaultValue={String(slot.weekday)} className="h-12 text-base">
              {weekdays.map((day) => (
                <option key={day.value} value={day.value}>
                  {day.label}
                </option>
              ))}
            </SelectField>
          </Field>
          <Field label="Godzina">
            <TextField name="time" type="time" required step={60} defaultValue={slot.time} className="h-12 text-base" />
          </Field>
          <div className="grid grid-cols-2 gap-2 sm:col-span-2">
            <Button type="submit" className="h-12 w-full" disabled={pending}>
              {pending ? "Zapisywanie…" : "Zapisz"}
            </Button>
            <Button type="button" variant="ghost" className="h-12 w-full" onClick={() => setEditing(false)}>
              Anuluj
            </Button>
          </div>
        </form>
      ) : (
        <div className="px-4 sm:px-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="min-w-0 font-serif text-2xl tracking-tight sm:text-3xl">{heading}</h2>
            <div className="flex items-center gap-1">
              <Button type="button" size="sm" className="flex-1 sm:flex-none" onClick={onCreateSession} disabled={adding}>
                {adding ? "Zapisywanie…" : "Dodaj trening"}
              </Button>
              <SlotMenu
                pending={pending}
                onEdit={() => setEditing(true)}
                onDelete={async () => {
                  setPending(true);
                  setError(null);
                  try {
                    await removeSlot({ slotId: slot.id });
                  } catch (cause) {
                    setError(errorText(cause));
                  } finally {
                    setPending(false);
                  }
                }}
              />
            </div>
          </div>
          {slot.note ? <p className="mt-1 text-sm text-muted">{slot.note}</p> : null}
        </div>
      )}
      {error ? <p className="mt-3 px-4 text-sm text-clay sm:px-0">{error}</p> : null}
      {addError ? <p className="mt-3 px-4 text-sm text-clay sm:px-0">{addError}</p> : null}

      {plan ? (
        <div className="mt-4 sm:mt-6">
          <WorkoutPlan sessionId={plan.id} muscles={muscles} library={library} composing={composing} />
        </div>
      ) : (
        <p className="mt-4 px-4 text-sm text-muted sm:px-0">Brak ćwiczeń. Dodaj trening, żeby ułożyć plan na ten dzień.</p>
      )}
    </section>
  );
}

function SlotMenu({
  pending,
  onEdit,
  onDelete,
}: {
  pending: boolean;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setConfirm(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        setConfirm(false);
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-label="Więcej"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => {
          setConfirm(false);
          setOpen((value) => !value);
        }}
        className="grid h-8 w-8 place-items-center rounded-full text-muted outline-none hover:bg-paper hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor" aria-hidden>
          <circle cx="10" cy="4.5" r="1.4" />
          <circle cx="10" cy="10" r="1.4" />
          <circle cx="10" cy="15.5" r="1.4" />
        </svg>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-52 rounded-2xl border border-line bg-card p-1.5 shadow-lg">
          {confirm ? (
            <div className="px-2 py-1.5">
              <p className="text-sm text-clay">Usunie tę godzinę i jej ćwiczenia.</p>
              <div className="mt-2 flex gap-1">
                <Button
                  variant="danger"
                  size="sm"
                  disabled={pending}
                  onClick={() => {
                    void onDelete();
                  }}
                >
                  Potwierdź
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setConfirm(false);
                    setOpen(false);
                  }}
                >
                  Anuluj
                </Button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-paper"
                onClick={() => {
                  setOpen(false);
                  onEdit();
                }}
              >
                Edytuj
              </button>
              <button
                type="button"
                role="menuitem"
                className="block w-full rounded-xl px-3 py-2 text-left text-sm text-clay hover:bg-clay-soft"
                onClick={() => setConfirm(true)}
              >
                Usuń
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
