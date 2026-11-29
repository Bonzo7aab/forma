import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin } from "./lib/guard";
import { muscleList, muscleOrder, muscleValue, type MuscleId } from "./lib/muscles";
import { optionalText, requiredText } from "./lib/text";
import { exampleExerciseView, muscleOption } from "./validators";

const starterExamples: Array<{ muscle: MuscleId; name: string; description: string }> = [
  {
    muscle: "klatka",
    name: "Pompki klasyczne",
    description: "Dłonie pod barkami, ciało w jednej linii. Schodź klatką do podłogi i wypchnij się bez zapadania lędźwi.",
  },
  {
    muscle: "klatka",
    name: "Pompki szerokie",
    description: "Dłonie szerzej niż barki. Schodź do rozciągnięcia klatki i wypchnij się, nie tracąc napięcia brzucha.",
  },
  {
    muscle: "klatka",
    name: "Pompki z nogami na podwyższeniu",
    description: "Stopy na stopniu, dłonie na podłodze. Schodź klatką między dłońmi. Im wyższe nogi, tym trudniej.",
  },
  {
    muscle: "plecy",
    name: "Podciąganie nachwytem",
    description: "Nachwyt na szerokość barków. Ciągnij klatkę do drążka, a łopatki w dół i do tyłu.",
  },
  {
    muscle: "plecy",
    name: "Australijskie podciąganie",
    description: "Ciało w linii pod niskim drążkiem. Przyciągnij mostek do drążka, bez unoszenia bioder.",
  },
  {
    muscle: "plecy",
    name: "Wiosłowanie na kółkach",
    description: "Trzymaj kółka pod barkami i cofnij tułów. Ciągnij łokcie za siebie, aż dłonie dojdą do żeber.",
  },
  {
    muscle: "barki",
    name: "Pike push-up",
    description: "Biodra wysoko, ciało w literze V. Schodź głową między dłońmi i wypchnij się w górę.",
  },
  {
    muscle: "barki",
    name: "Pompka w staniu na rękach",
    description: "Brzuch do ściany, ramiona wyprostowane. Schodź głową do podłogi w zakresie, który utrzymasz.",
  },
  {
    muscle: "barki",
    name: "Unoszenie ręki w podporze",
    description: "Podpór przodem. Unoś jedną rękę w bok na wysokość barku, bez rotacji bioder.",
  },
  {
    muscle: "biceps",
    name: "Podciąganie podchwytem",
    description: "Podchwyt na szerokość barków. Ciągnij drążek do górnej części klatki, łokcie blisko tułowia.",
  },
  {
    muscle: "biceps",
    name: "Australijskie podciąganie podchwytem",
    description: "Niski drążek i podchwyt. Przyciągnij mostek do drążka i zatrzymaj napięcie bicepsa u góry.",
  },
  {
    muscle: "biceps",
    name: "Uginanie ramion na kółkach",
    description: "Stań w wykroku, kółka przy biodrach. Zegnij łokcie i przyciągnij dłonie w stronę ramion.",
  },
  {
    muscle: "triceps",
    name: "Dipy na poręczach",
    description: "Tułów prawie pionowo. Schodź do kąta prostego w łokciach i wypchnij się bez odbicia.",
  },
  {
    muscle: "triceps",
    name: "Prostowanie ramion w podporze tyłem",
    description: "Dłonie na podwyższeniu za biodrami. Zegnij łokcie do tyłu, potem wyprostuj ramiona.",
  },
  {
    muscle: "triceps",
    name: "Pompki wąskie",
    description: "Dłonie blisko siebie pod mostkiem. Prowadź łokcie wzdłuż żeber i kończ ruch pracą tricepsa.",
  },
  {
    muscle: "przedramiona",
    name: "Zwis na drążku",
    description: "Nachwyt, ramiona wyprostowane. Trzymaj łopatki aktywnie i nie bujaj ciałem.",
  },
  {
    muscle: "przedramiona",
    name: "Zwis na ręczniku",
    description: "Ręcznik przerzucony przez drążek. Ściskaj oba końce i utrzymaj zwis bez zsuwania dłoni.",
  },
  {
    muscle: "przedramiona",
    name: "Zwis na jednej ręce",
    description: "Zacznij z pomocą drugiej dłoni. Stopniowo zdejmuj pomoc, a bark zostaw nisko.",
  },
  {
    muscle: "brzuch",
    name: "Hollow body",
    description: "Dolne plecy wciśnięte w podłogę, ramiona i nogi uniesione. Oddychaj bez rozluźniania brzucha.",
  },
  {
    muscle: "brzuch",
    name: "Unoszenie nóg w zwisie",
    description: "Zwis na drążku. Unoś proste nogi bez zamachu i delikatnie podwiń miednicę u góry.",
  },
  {
    muscle: "brzuch",
    name: "Deska",
    description: "Przedramiona pod barkami, ciało w jednej linii. Nie opuszczaj bioder i nie zadzieraj głowy.",
  },
  {
    muscle: "posladki",
    name: "Mostek biodrowy",
    description: "Stopy na podłodze, kolana zgięte. Wypchnij biodra do góry i ściśnij pośladki, żebra w dół.",
  },
  {
    muscle: "posladki",
    name: "Mostek jednonóż",
    description: "Jedna stopa na podłodze, druga uniesiona. Wypchnij biodra równo, bez rotacji miednicy.",
  },
  {
    muscle: "posladki",
    name: "Hip thrust jednonóż",
    description: "Łopatki na podwyższeniu, jedna stopa na podłodze. Wypchnij biodra, kolano nad piętą.",
  },
  {
    muscle: "czworoglowe",
    name: "Przysiad",
    description: "Stopy na szerokość bioder. Siadaj w dół, kolana w linii stóp, tułów możliwie pionowo.",
  },
  {
    muscle: "czworoglowe",
    name: "Przysiad bułgarski",
    description: "Tylna stopa na podwyższeniu. Schodź pionowo, a kolano przedniej nogi prowadź nad stopą.",
  },
  {
    muscle: "czworoglowe",
    name: "Pistol squat",
    description: "Jedna noga wyprostowana z przodu. Schodź w kontroli, pięta pracującej nogi zostaje na podłodze.",
  },
  {
    muscle: "dwuglowe",
    name: "Nordic curl",
    description: "Pięty zablokowane, ciało w linii od kolan do głowy. Opuszczaj się powoli w przód, hamując tyłem uda.",
  },
  {
    muscle: "dwuglowe",
    name: "Przyciąganie pięt",
    description: "Leżąc na plecach, pięty na śliskiej powierzchni. Przyciągnij pięty do pośladków, biodra lekko uniesione.",
  },
  {
    muscle: "dwuglowe",
    name: "Good morning jednonóż",
    description: "Stań na jednej nodze i zrób zawias w biodrze. Plecy proste, druga noga idzie w tył razem z tułowiem.",
  },
  {
    muscle: "lydki",
    name: "Wspięcia obunóż",
    description: "Stojąc, unoś pięty jak najwyżej. Zatrzymaj ruch u góry i powoli opuść pięty.",
  },
  {
    muscle: "lydki",
    name: "Wspięcia jednonóż",
    description: "Jedna noga, dłoń przy ścianie dla równowagi. Pełny zakres, bez odbijania się od podłogi.",
  },
  {
    muscle: "lydki",
    name: "Wspięcia na podwyższeniu",
    description: "Przód stopy na stopniu. Schodź piętą poniżej poziomu stopnia i wypchnij się w górę.",
  },
  {
    muscle: "caleCialo",
    name: "Burpee",
    description: "Z podporu wskocz stopami do przysiadu i wyskocz w górę. Ląduj miękko i od razu wróć do podporu.",
  },
  {
    muscle: "caleCialo",
    name: "Muscle-up",
    description: "Z podciągnięcia przejdź nad drążek do podporu. Najpierw z lekkim zamachem, potem bez zamachu.",
  },
  {
    muscle: "caleCialo",
    name: "Bear crawl",
    description: "Kolana tuż nad podłogą. Idź krótkim krokiem: przeciwna ręka i noga, biodra na jednej wysokości.",
  },
];

function present(exercise: {
  _id: import("./_generated/dataModel").Id<"exampleExercises">;
  name: string;
  muscle: MuscleId;
  description: string;
  sortOrder: number;
}) {
  return {
    id: exercise._id,
    name: exercise.name,
    muscle: exercise.muscle,
    description: exercise.description,
    sortOrder: exercise.sortOrder,
  };
}

export const muscles = query({
  args: {},
  returns: v.array(muscleOption),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return muscleList;
  },
});

export const list = query({
  args: {},
  returns: v.array(exampleExerciseView),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const exercises = await ctx.db.query("exampleExercises").take(300);
    return exercises
      .map(present)
      .sort(
        (a, b) => muscleOrder(a.muscle) - muscleOrder(b.muscle) || a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "pl"),
      );
  },
});

export const create = mutation({
  args: { name: v.string(), muscle: muscleValue, description: v.string() },
  returns: v.id("exampleExercises"),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const muscle = args.muscle;
    const existing = await ctx.db
      .query("exampleExercises")
      .withIndex("by_muscle_and_order", (q) => q.eq("muscle", muscle))
      .take(100);
    const sortOrder = existing.reduce((max, exercise) => Math.max(max, exercise.sortOrder), -1) + 1;
    return await ctx.db.insert("exampleExercises", {
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle,
      description: optionalText(args.description, 280, "Opis"),
      sortOrder,
    });
  },
});

export const update = mutation({
  args: {
    exampleExerciseId: v.id("exampleExercises"),
    name: v.string(),
    muscle: muscleValue,
    description: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const exercise = await ctx.db.get("exampleExercises", args.exampleExerciseId);
    if (exercise === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w bibliotece.");
    }
    const muscle = args.muscle;
    let sortOrder = exercise.sortOrder;
    if (muscle !== exercise.muscle) {
      const existing = await ctx.db
        .query("exampleExercises")
        .withIndex("by_muscle_and_order", (q) => q.eq("muscle", muscle))
        .take(100);
      sortOrder = existing.reduce((max, row) => Math.max(max, row.sortOrder), -1) + 1;
    }
    await ctx.db.patch("exampleExercises", exercise._id, {
      name: requiredText(args.name, 2, 80, "Nazwa ćwiczenia"),
      muscle,
      description: optionalText(args.description, 280, "Opis"),
      sortOrder,
    });
    return null;
  },
});

export const remove = mutation({
  args: { exampleExerciseId: v.id("exampleExercises") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const exercise = await ctx.db.get("exampleExercises", args.exampleExerciseId);
    if (exercise === null) {
      throw new ConvexError("Nie znaleziono ćwiczenia w bibliotece.");
    }
    await ctx.db.delete("exampleExercises", exercise._id);
    return null;
  },
});

export const loadExamples = mutation({
  args: {},
  returns: v.object({ loaded: v.boolean(), count: v.number() }),
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const existing = await ctx.db.query("exampleExercises").take(1);
    if (existing.length > 0) {
      return { loaded: false, count: 0 };
    }
    const counts = new Map<MuscleId, number>();
    for (const example of starterExamples) {
      const sortOrder = counts.get(example.muscle) ?? 0;
      counts.set(example.muscle, sortOrder + 1);
      await ctx.db.insert("exampleExercises", {
        name: example.name,
        muscle: example.muscle,
        description: example.description,
        sortOrder,
      });
    }
    return { loaded: true, count: starterExamples.length };
  },
});
