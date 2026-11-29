import { v } from "convex/values";

export const muscleIds = [
  "klatka",
  "plecy",
  "barki",
  "biceps",
  "triceps",
  "przedramiona",
  "brzuch",
  "posladki",
  "czworoglowe",
  "dwuglowe",
  "lydki",
  "caleCialo",
] as const;

export type MuscleId = (typeof muscleIds)[number];

export const muscleValue = v.union(
  v.literal("klatka"),
  v.literal("plecy"),
  v.literal("barki"),
  v.literal("biceps"),
  v.literal("triceps"),
  v.literal("przedramiona"),
  v.literal("brzuch"),
  v.literal("posladki"),
  v.literal("czworoglowe"),
  v.literal("dwuglowe"),
  v.literal("lydki"),
  v.literal("caleCialo"),
);

const muscleLabels: Record<MuscleId, string> = {
  klatka: "Klatka piersiowa",
  plecy: "Plecy",
  barki: "Barki",
  biceps: "Biceps",
  triceps: "Triceps",
  przedramiona: "Przedramiona",
  brzuch: "Brzuch",
  posladki: "Pośladki",
  czworoglowe: "Czworogłowe",
  dwuglowe: "Dwugłowe uda",
  lydki: "Łydki",
  caleCialo: "Całe ciało",
};

export const muscleList = muscleIds.map((id) => ({ id, label: muscleLabels[id] }));

export function muscleOrder(id: MuscleId) {
  return muscleIds.indexOf(id);
}
