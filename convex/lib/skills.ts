import { v } from "convex/values";

export const skillIds = ["frontLever", "muscleUp", "flaga", "planche", "handstand"] as const;

export type SkillId = (typeof skillIds)[number];

export const skillValue = v.union(
  v.literal("frontLever"),
  v.literal("muscleUp"),
  v.literal("flaga"),
  v.literal("planche"),
  v.literal("handstand"),
);

const skillLabels: Record<SkillId, string> = {
  frontLever: "Front lever",
  muscleUp: "Muscle-up",
  flaga: "Flaga",
  planche: "Planche",
  handstand: "Stanie na rękach",
};

export const skillList = skillIds.map((id) => ({ id, label: skillLabels[id] }));

export function orderedSkills(values: readonly string[] | undefined): SkillId[] {
  if (!values) return [];
  const present = new Set(values);
  return skillIds.filter((id) => present.has(id));
}

export const skillProgression: Record<SkillId, readonly string[]> = {
  frontLever: [
    "hollow",
    "dragon-flag",
    "tuck-fl",
    "fl-raises",
    "hollow-rocks",
    "tuck-fl-pulls",
    "advanced-tuck-fl",
    "one-leg-fl",
    "straddle-fl",
    "fl-negatyw",
    "podciaganie-szerokie",
    "australijskie",
    "face-pulls",
    "kolana-zwis",
  ],
  muscleUp: [
    "podciaganie-nachwyt",
    "podciaganie-eksplozywne",
    "podciaganie-obciazenie",
    "australijskie",
    "wymyk",
    "dipy",
    "dipy-eksplozywne",
    "dipy-drazek",
    "false-grip",
    "kolana-drazek",
    "podciaganie-zatrzymanie",
    "unoszenie-nog",
    "muscle-up",
  ],
  flaga: [
    "pike-pushup",
    "shrugs-hs",
    "podciaganie-szerokie",
    "zwis-jedna",
    "pullup-boki",
    "windshield",
    "dragon-flag",
    "deska-bokiem",
    "hollow",
    "obroty-bioder",
    "flaga-skos",
    "flaga-negatyw",
    "flaga-tuck",
    "flaga-wejscie",
  ],
  planche: ["planche-wychylenie", "pseudo-planche", "planche-tuck", "planche-chodzenie"],
  handstand: [
    "pike-pushup",
    "hs-sciana",
    "pike-podwyzszenie",
    "pompka-handstand",
    "taps-hollow",
    "nadgarstki",
    "wspinaczka-sciana",
    "hs-wejscie",
    "shrugs-hs",
    "hs-negatyw",
    "hollow",
    "deska",
    "v-sit",
    "l-sit",
  ],
};
