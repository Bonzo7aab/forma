import { v } from "convex/values";
import { muscleValue } from "./lib/muscles";
import { skillValue } from "./lib/skills";
import { weekdayValue } from "./lib/weekdays";

const timedStep = v.object({
  kind: v.union(v.literal("prepare"), v.literal("work"), v.literal("rest"), v.literal("timer"), v.literal("stopwatch")),
  sec: v.number(),
});

const nestedRepeat = v.object({
  kind: v.literal("repeat"),
  count: v.number(),
  steps: v.array(timedStep),
});

export const timerPlanValue = v.array(
  v.union(
    timedStep,
    v.object({
      kind: v.literal("repeat"),
      count: v.number(),
      steps: v.array(v.union(timedStep, nestedRepeat)),
    }),
  ),
);

export const quarterValue = v.union(
  v.literal(1),
  v.literal(2),
  v.literal(3),
  v.literal(4),
);

export const athleteView = v.object({
  id: v.id("athletes"),
  name: v.string(),
  group: v.string(),
  active: v.boolean(),
  sample: v.boolean(),
});

export const exerciseView = v.object({
  id: v.id("exercises"),
  name: v.string(),
  unit: v.string(),
  description: v.string(),
  higherIsBetter: v.boolean(),
  sortOrder: v.number(),
  active: v.boolean(),
});

export const sessionView = v.object({
  id: v.id("sessions"),
  year: v.number(),
  quarter: quarterValue,
  testedAt: v.number(),
  note: v.string(),
  sample: v.boolean(),
});

export const personalSessionView = v.object({
  ...sessionView.fields,
  athleteId: v.id("athletes"),
});

export const resultView = v.object({
  id: v.id("results"),
  athleteId: v.id("athletes"),
  exerciseId: v.id("exercises"),
  sessionId: v.id("sessions"),
  value: v.number(),
});

export const muscleOption = v.object({
  id: muscleValue,
  label: v.string(),
});

export const trainingLineSummary = v.object({
  id: v.id("trainingItems"),
  name: v.string(),
  muscle: muscleValue,
  sets: v.string(),
  reps: v.string(),
});

export const trainingBlockSummary = v.object({
  id: v.id("trainingBlocks"),
  sets: v.string(),
  format: v.optional(v.string()),
  workSec: v.optional(v.number()),
  restSec: v.optional(v.number()),
  prepareSec: v.optional(v.number()),
  plan: v.optional(timerPlanValue),
  items: v.array(trainingLineSummary),
});

export const trainingSessionSummary = v.object({
  id: v.id("trainingSessions"),
  trainedAt: v.number(),
  note: v.string(),
  blocks: v.array(trainingBlockSummary),
  items: v.array(trainingLineSummary),
});

export const trainingSlotView = v.object({
  id: v.id("trainingSlots"),
  weekday: weekdayValue,
  time: v.string(),
  note: v.string(),
  sessions: v.array(trainingSessionSummary),
});

export const trainingItemView = v.object({
  id: v.id("trainingItems"),
  name: v.string(),
  muscle: muscleValue,
  sets: v.string(),
  reps: v.string(),
  note: v.string(),
  sortOrder: v.number(),
  exampleExerciseId: v.optional(v.id("exampleExercises")),
});

export const trainingBlockDetail = v.object({
  id: v.id("trainingBlocks"),
  sets: v.string(),
  format: v.optional(v.string()),
  workSec: v.optional(v.number()),
  restSec: v.optional(v.number()),
  prepareSec: v.optional(v.number()),
  plan: v.optional(timerPlanValue),
  sortOrder: v.number(),
  items: v.array(trainingItemView),
});

export const trainingDetailView = v.object({
  id: v.id("trainingSessions"),
  slotId: v.id("trainingSlots"),
  weekday: weekdayValue,
  time: v.string(),
  slotNote: v.string(),
  trainedAt: v.number(),
  note: v.string(),
  blocks: v.array(trainingBlockDetail),
});

export const equipmentValue = v.union(v.literal("cialo"), v.literal("kettlebell"));

export const exampleExerciseView = v.object({
  id: v.id("exampleExercises"),
  name: v.string(),
  muscle: muscleValue,
  description: v.string(),
  sortOrder: v.number(),
  equipment: equipmentValue,
  catalogKey: v.union(v.string(), v.null()),
  skills: v.array(skillValue),
});

export const exampleTrainingItemView = v.object({
  name: v.string(),
  muscle: muscleValue,
  reps: v.string(),
  note: v.string(),
  catalogKey: v.union(v.string(), v.null()),
});

export const exampleTrainingBlockView = v.object({
  title: v.string(),
  sets: v.string(),
  format: v.optional(v.string()),
  workSec: v.optional(v.number()),
  restSec: v.optional(v.number()),
  prepareSec: v.optional(v.number()),
  items: v.array(exampleTrainingItemView),
});

export const exampleTrainingView = v.object({
  id: v.id("exampleTrainings"),
  catalogKey: v.string(),
  title: v.string(),
  note: v.string(),
  sortOrder: v.number(),
  blocks: v.array(exampleTrainingBlockView),
});
