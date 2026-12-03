"use client";

import { useState } from "react";
import { ExampleTrainings } from "@/components/example-trainings";
import { ExerciseLibrary } from "@/components/exercise-library";
import { Header } from "@/components/header";
import { TrainingOfflineProvider } from "@/components/training-offline";
import { TrainingsEditor } from "@/components/trainings-editor";
import { cn } from "@/lib/cn";

type Tab = "treningi" | "biblioteka" | "przyklady";

const tabs = [
  ["treningi", "Treningi"],
  ["biblioteka", "Biblioteka"],
  ["przyklady", "Przykłady"],
] as const;

export function TrainingStudio() {
  return (
    <TrainingOfflineProvider>
      <TrainingStudioBody />
    </TrainingOfflineProvider>
  );
}

function TrainingStudioBody() {
  const [tab, setTab] = useState<Tab>("treningi");
  const [fadeTabs, setFadeTabs] = useState(false);

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <nav
          aria-label="Sekcje treningu"
          className="no-print grid grid-cols-3 gap-1 rounded-2xl border border-line bg-card p-1"
        >
          {tabs.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => {
                if (value !== tab) setFadeTabs(true);
                setTab(value);
              }}
              className={cn(
                "h-11 rounded-xl text-sm font-medium transition-colors duration-200 motion-reduce:transition-none",
                tab === value ? "bg-pine text-paper shadow-sm" : "text-muted hover:bg-paper hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </nav>
        <div key={tab} className={fadeTabs ? "tab-fade" : undefined}>
          {tab === "treningi" ? <TrainingsEditor /> : tab === "biblioteka" ? <ExerciseLibrary /> : <ExampleTrainings />}
        </div>
      </main>
    </div>
  );
}
