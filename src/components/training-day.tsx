"use client";

import Link from "next/link";
import { Header } from "@/components/header";
import { WorkoutPlan, planSession, useTrainingBoard, weekdayLabel } from "@/components/training-session";
import { Panel } from "@/components/ui";

export function TrainingDay({ slotId }: { slotId: string }) {
  const { board, muscles, library, ready } = useTrainingBoard();

  if (!ready || board === undefined) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="h-80 animate-pulse rounded-3xl bg-card" />
        </main>
      </div>
    );
  }

  const slot = board.find((item) => item.id === slotId);
  if (!slot) {
    return (
      <div className="min-h-screen">
        <Header />
        <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:px-8">
          <BackLink />
          <Panel>
            <p className="text-sm text-muted">Nie znaleziono tej godziny treningu.</p>
          </Panel>
        </main>
      </div>
    );
  }

  return <DaySessions slot={slot} muscles={muscles} library={library} />;
}

function DaySessions({
  slot,
  muscles,
  library,
}: {
  slot: NonNullable<ReturnType<typeof useTrainingBoard>["board"]>[number];
  muscles: ReturnType<typeof useTrainingBoard>["muscles"];
  library: ReturnType<typeof useTrainingBoard>["library"];
}) {
  const plan = planSession(slot);
  const heading = `${weekdayLabel(slot.weekday)} ${slot.time}`;

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8">
        <div>
          <BackLink />
          <h1 className="mt-4 font-serif text-4xl tracking-tight">{heading}</h1>
          {slot.note ? <p className="mt-2 text-sm text-muted">{slot.note}</p> : null}
        </div>
        {plan ? (
          <WorkoutPlan sessionId={plan.id} muscles={muscles} library={library} composing={false} />
        ) : (
          <Panel>
            <p className="text-sm text-muted">Brak ćwiczeń na ten dzień.</p>
          </Panel>
        )}
      </main>
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/admin/trening" className="inline-flex min-h-11 items-center text-sm text-muted hover:text-ink">
      ← Treningi
    </Link>
  );
}
