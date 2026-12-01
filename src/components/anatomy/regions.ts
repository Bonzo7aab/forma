import type { MuscleId } from "@convex/lib/muscles";

export type BodyMuscle = Exclude<MuscleId, "caleCialo">

export const regionCopy: Record<BodyMuscle, { label: string; note: string }> = {
  klatka: {
    label: "Klatka piersiowa",
    note: "Mięsień piersiowy większy. Wypychanie i przywodzenie ramienia.",
  },
  plecy: {
    label: "Plecy",
    note: "Najszerszy, czworoboczny i prostowniki. Przyciąganie i stabilizacja tułowia.",
  },
  barki: {
    label: "Barki",
    note: "Mięsień naramienny. Unoszenie ramienia we wszystkich kierunkach.",
  },
  biceps: {
    label: "Biceps",
    note: "Mięsień dwugłowy ramienia. Zginanie łokcia i odwracanie przedramienia.",
  },
  triceps: {
    label: "Triceps",
    note: "Mięsień trójgłowy ramienia. Prostowanie łokcia.",
  },
  przedramiona: {
    label: "Przedramiona",
    note: "Zginacze i prostowniki nadgarstka. Chwyt i stabilizacja dłoni.",
  },
  brzuch: {
    label: "Brzuch",
    note: "Prosty brzucha i skośne. Zgięcie tułowia i stabilizacja.",
  },
  posladki: {
    label: "Pośladki",
    note: "Mięsień pośladkowy wielki. Wyprost biodra i wstanie z przysiadu.",
  },
  czworoglowe: {
    label: "Czworogłowe",
    note: "Mięsień czworogłowy uda. Prostowanie kolana.",
  },
  dwuglowe: {
    label: "Dwugłowe uda",
    note: "Mięśnie dwugłowe uda. Zginanie kolana i wyprost biodra.",
  },
  lydki: {
    label: "Łydki",
    note: "Brzuchaty i płaszczkowaty. Wspięcie na palce.",
  },
};

export function isBodyMuscle(id: string | null | undefined): id is BodyMuscle {
  return id != null && Object.prototype.hasOwnProperty.call(regionCopy, id);
}
