"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ExampleTrainings } from "@/components/example-trainings";
import { ExerciseLibrary } from "@/components/exercise-library";
import { Header } from "@/components/header";
import { TrainingOfflineProvider } from "@/components/training-offline";
import { TrainingsEditor } from "@/components/trainings-editor";
import { Loader } from "@/components/ui";

type View = "treningi" | "biblioteka" | "przyklady";

function viewFromParam(value: string | null): View {
  if (value === "biblioteka" || value === "przyklady") return value;
  return "treningi";
}

export function TrainingStudio() {
  return (
    <TrainingOfflineProvider>
      <Suspense fallback={<div className="min-h-screen"><Header /><main className="mx-auto max-w-7xl px-4 py-6"><Loader label="Ładowanie treningów" /></main></div>}>
        <TrainingStudioBody />
      </Suspense>
    </TrainingOfflineProvider>
  );
}

function TrainingStudioBody() {
  const searchParams = useSearchParams();
  const view = viewFromParam(searchParams.get("widok"));

  return (
    <div className="min-h-screen">
      <Header />
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {view === "treningi" ? <TrainingsEditor /> : view === "biblioteka" ? <ExerciseLibrary /> : <ExampleTrainings />}
      </main>
    </div>
  );
}
