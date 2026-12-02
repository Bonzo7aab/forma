"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { ExerciseLibrary } from "@/components/exercise-library";
import { Header } from "@/components/header";
import { TrainingOfflineProvider } from "@/components/training-offline";
import { TrainingsEditor } from "@/components/trainings-editor";
import { cn } from "@/lib/cn";

type Tab = "treningi" | "biblioteka";

const tabs = [
  ["treningi", "Treningi"],
  ["biblioteka", "Biblioteka"],
] as const;

export function TrainingStudio() {
  return (
    <TrainingOfflineProvider>
      <TrainingStudioBody />
    </TrainingOfflineProvider>
  );
}

function TrainingStudioBody() {
  const viewer = useQuery(api.currentUser.viewer);
  const [tab, setTab] = useState<Tab>("treningi");
  const [fadeTabs, setFadeTabs] = useState(false);
  const heading = tab === "treningi" ? "Treningi" : "Biblioteka ćwiczeń";

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <p className="text-xs uppercase tracking-[0.18em] text-gold">Administrator</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <h1 className="min-w-0 font-serif text-3xl tracking-tight sm:text-4xl">{heading}</h1>
              <div className="no-print flex shrink-0 gap-1 rounded-full border border-line bg-card p-1">
                {tabs.map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => {
                      if (value !== tab) setFadeTabs(true);
                      setTab(value);
                    }}
                    className={cn(
                      "h-9 rounded-full px-3 text-sm transition-colors duration-200 motion-reduce:transition-none",
                      tab === value ? "bg-pine text-paper" : "text-muted",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {tab === "biblioteka" ? (
              <p className="mt-2 text-sm text-muted">
                {viewer ? `Zalogowano jako ${viewer.username}. ` : "Sprawdzanie sesji… "}
                Biblioteka jest widoczna tylko w tym panelu.
              </p>
            ) : null}
          </div>
        </div>
        <div key={tab} className={fadeTabs ? "tab-fade" : undefined}>
          {tab === "treningi" ? <TrainingsEditor /> : <ExerciseLibrary />}
        </div>
      </main>
    </div>
  );
}
