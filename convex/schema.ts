import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { muscleValue } from "./lib/muscles";
import { skillValue } from "./lib/skills";
import { weekdayValue } from "./lib/weekdays";
import { timerPlanValue } from "./validators";

const quarter = v.union(
  v.literal(1),
  v.literal(2),
  v.literal(3),
  v.literal(4),
);

export default defineSchema({
  users: defineTable({
    role: v.literal("admin"),
    passwordHash: v.optional(v.string()),
  }),
  athletes: defineTable({
    name: v.string(),
    group: v.string(),
    active: v.boolean(),
    sample: v.boolean(),
  })
    .index("by_active", ["active"])
    .index("by_sample", ["sample"]),
  exercises: defineTable({
    name: v.string(),
    unit: v.string(),
    description: v.optional(v.string()),
    higherIsBetter: v.boolean(),
    sortOrder: v.number(),
    active: v.boolean(),
  })
    .index("by_order", ["sortOrder"])
    .index("by_active_and_order", ["active", "sortOrder"]),
  sessions: defineTable({
    year: v.number(),
    quarter,
    testedAt: v.number(),
    note: v.string(),
    sample: v.boolean(),
    athleteId: v.optional(v.id("athletes")),
  })
    .index("by_year_and_quarter", ["year", "quarter"])
    .index("by_testedAt", ["testedAt"])
    .index("by_sample", ["sample"])
    .index("by_athleteId", ["athleteId"]),
  results: defineTable({
    athleteId: v.id("athletes"),
    exerciseId: v.id("exercises"),
    sessionId: v.id("sessions"),
    value: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_athlete", ["athleteId"])
    .index("by_exercise", ["exerciseId"])
    .index("by_session_and_athlete", ["sessionId", "athleteId"])
    .index("by_athlete_and_exercise", ["athleteId", "exerciseId"]),
  groups: defineTable({
    name: v.string(),
    passwordHash: v.string(),
  }).index("by_name", ["name"]),
  groupImages: defineTable({
    groupId: v.id("groups"),
    imageId: v.id("_storage"),
    takenAt: v.optional(v.number()),
    sortOrder: v.optional(v.number()),
    shareCode: v.optional(v.string()),
  })
    .index("by_group", ["groupId"])
    .index("by_shareCode", ["shareCode"]),
  groupSessions: defineTable({
    groupId: v.id("groups"),
    tokenHash: v.string(),
    expiresAt: v.number(),
  })
    .index("by_tokenHash", ["tokenHash"])
    .index("by_group", ["groupId"]),
  trainingSlots: defineTable({
    weekday: weekdayValue,
    time: v.string(),
    note: v.string(),
  }).index("by_weekday_and_time", ["weekday", "time"]),
  trainingSessions: defineTable({
    slotId: v.id("trainingSlots"),
    trainedAt: v.number(),
    note: v.string(),
    sets: v.optional(v.string()),
  }).index("by_slot_and_date", ["slotId", "trainedAt"]),
  trainingBlocks: defineTable({
    sessionId: v.id("trainingSessions"),
    sets: v.string(),
    format: v.optional(v.string()),
    workSec: v.optional(v.number()),
    restSec: v.optional(v.number()),
    prepareSec: v.optional(v.number()),
    plan: v.optional(timerPlanValue),
    sortOrder: v.number(),
  }).index("by_session", ["sessionId"]),
  trainingItems: defineTable({
    sessionId: v.id("trainingSessions"),
    blockId: v.optional(v.id("trainingBlocks")),
    name: v.string(),
    muscle: muscleValue,
    sets: v.string(),
    reps: v.string(),
    note: v.string(),
    sortOrder: v.number(),
    exampleExerciseId: v.optional(v.id("exampleExercises")),
  })
    .index("by_session", ["sessionId"])
    .index("by_block", ["blockId"]),
  exampleExercises: defineTable({
    name: v.string(),
    muscle: muscleValue,
    description: v.string(),
    sortOrder: v.number(),
    equipment: v.optional(v.union(v.literal("cialo"), v.literal("kettlebell"))),
    catalogKey: v.optional(v.string()),
    skills: v.optional(v.array(skillValue)),
  }).index("by_muscle_and_order", ["muscle", "sortOrder"]),
  exampleTrainings: defineTable({
    catalogKey: v.string(),
    title: v.string(),
    note: v.string(),
    sortOrder: v.number(),
    blocks: v.array(
      v.object({
        title: v.string(),
        sets: v.string(),
        format: v.optional(v.string()),
        workSec: v.optional(v.number()),
        restSec: v.optional(v.number()),
        prepareSec: v.optional(v.number()),
        items: v.array(
          v.object({
            name: v.string(),
            muscle: muscleValue,
            reps: v.string(),
            note: v.string(),
            catalogKey: v.optional(v.string()),
          }),
        ),
      }),
    ),
  })
    .index("by_catalogKey", ["catalogKey"])
    .index("by_order", ["sortOrder"]),
});
