export type TimerMode = "sets" | "intervals" | "window" | "countdown" | "stopwatch" | "timer" | "custom";

export type Timing = {
  workSec: number;
  restSec: number;
  prepareSec: number;
};

export type PhaseKind = "prepare" | "work" | "rest";

export type Phase = {
  id: string;
  kind: PhaseKind;
  durationMs: number;
  open: boolean;
  countUp?: boolean;
  round: number;
  totalRounds: number;
  groupRound?: number;
  groupTotal?: number;
  label?: string;
  exerciseName?: string;
};

export type TimedStep = {
  kind: "prepare" | "work" | "rest" | "timer" | "stopwatch";
  sec: number;
};

export type NestedRepeat = {
  kind: "repeat";
  count: number;
  steps: TimedStep[];
};

export type PlanStep =
  | TimedStep
  | {
      kind: "repeat";
      count: number;
      steps: Array<TimedStep | NestedRepeat>;
    };

export type Program = {
  phases: Phase[];
  mode: TimerMode;
  count: number;
  timing: Timing;
};

const maxRounds = 99;

export function timerMode(format?: string): TimerMode {
  switch (format) {
    case "Tabata":
    case "Obwód":
      return "intervals";
    case "EMOM":
    case "E2MOM":
      return "window";
    case "AMRAP":
      return "countdown";
    case "Timer":
      return "timer";
    case "Własny":
      return "custom";
    case "For Time":
    case "Chipper":
      return "stopwatch";
    default:
      return "sets";
  }
}

export function defaultTiming(format?: string): Timing {
  switch (format) {
    case "Tabata":
      return { workSec: 20, restSec: 10, prepareSec: 10 };
    case "Obwód":
      return { workSec: 40, restSec: 20, prepareSec: 10 };
    case "EMOM":
      return { workSec: 60, restSec: 0, prepareSec: 10 };
    case "E2MOM":
      return { workSec: 120, restSec: 0, prepareSec: 10 };
    case "AMRAP":
    case "For Time":
    case "Chipper":
      return { workSec: 0, restSec: 0, prepareSec: 10 };
    case "Timer":
      return { workSec: 300, restSec: 0, prepareSec: 5 };
    default:
      return { workSec: 0, restSec: 90, prepareSec: 5 };
  }
}

export function effectiveTiming(format: string | undefined, saved?: Partial<Timing> | null): Timing {
  const defaults = defaultTiming(format);
  return {
    workSec: finiteSec(saved?.workSec, defaults.workSec, 3599),
    restSec: finiteSec(saved?.restSec, defaults.restSec, 3599),
    prepareSec: finiteSec(saved?.prepareSec, defaults.prepareSec, 120),
  };
}

export function timingOverrides(format: string | undefined, timing: Timing) {
  const defaults = defaultTiming(format);
  return {
    workSec: timing.workSec === defaults.workSec ? null : timing.workSec,
    restSec: timing.restSec === defaults.restSec ? null : timing.restSec,
    prepareSec: timing.prepareSec === defaults.prepareSec ? null : timing.prepareSec,
  };
}

export function roundCount(sets: string, format?: string) {
  const trimmed = sets.trim();
  const count = Number(trimmed);
  if (Number.isInteger(count) && count >= 1 && count <= maxRounds && String(count) === trimmed) return count;
  if (format === "Tabata") return 8;
  if (format === "Obwód") return 3;
  if (format === "EMOM" || format === "E2MOM" || format === "AMRAP") return 10;
  if (timerMode(format) === "stopwatch") return 1;
  return 4;
}

export function setupFields(format?: string) {
  const mode = timerMode(format);
  if (mode === "sets") return { countLabel: "Rundy", workLabel: "Praca", restLabel: "Przerwa", restChips: true };
  if (mode === "intervals") return { countLabel: "Rundy", workLabel: "Praca", restLabel: "Przerwa", restChips: false };
  if (mode === "window") return { countLabel: "Minuty", workLabel: "Okno", restLabel: "Przerwa na końcu", restChips: false };
  if (mode === "countdown") return { countLabel: "Minuty", workLabel: null, restLabel: null, restChips: false };
  if (mode === "timer") return { countLabel: null, workLabel: "Czas", restLabel: null, restChips: false };
  if (mode === "custom") return { countLabel: null, workLabel: null, restLabel: null, restChips: false };
  return { countLabel: null, workLabel: "Limit", restLabel: null, restChips: false };
}

export function setupValueLabel(kind: "work" | "rest" | "prepare", seconds: number, format?: string) {
  if (seconds <= 0) {
    if (kind === "work" && timerMode(format) === "sets") return "bez limitu";
    return "brak";
  }
  return clockLabel(seconds);
}

export function clockLabel(seconds: number) {
  const safe = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function describeSetup(format: string | undefined, timing: Timing, count: number) {
  const prepare = timing.prepareSec > 0 ? `${timing.prepareSec}s gotowi` : "";
  const body = describeBody(format, timing, count);
  return prepare ? `${body} · ${prepare}` : body;
}

export function timingDetail(format: string | undefined, saved: Partial<Timing> | undefined, presetDetail: string) {
  if (format === "Timer") {
    const prepare = finiteSec(saved?.prepareSec, defaultTiming("Timer").prepareSec, 120);
    const clock = clockLabel(timerSeconds(saved?.workSec));
    return prepare > 0 ? `${clock} · ${prepare}s gotowi` : clock;
  }
  const defaults = defaultTiming(format);
  const timing = effectiveTiming(format, saved);
  const custom = timing.workSec !== defaults.workSec || timing.restSec !== defaults.restSec;
  if (!custom) return format && format !== "seria" ? presetDetail : "";
  return describeBody(format, timing);
}

export function phaseWord(format: string | undefined, kind: PhaseKind | "done") {
  if (kind === "done") return "Koniec";
  if (kind === "prepare") return "Gotowi";
  if (kind === "rest") return "Przerwa";
  const mode = timerMode(format);
  if (mode === "sets") return "Seria";
  if (mode === "countdown") return "AMRAP";
  if (mode === "timer") return "Timer";
  if (mode === "stopwatch") return format === "Chipper" ? "Chipper" : "Czas";
  return "Praca";
}

export function roundCaption(format?: string) {
  const mode = timerMode(format);
  if (mode === "window") return "Minuta";
  if (mode === "sets") return "Seria";
  if (mode === "intervals") return "Runda";
  return "";
}

export const timerFormats = [
  { id: "seria", label: "Seria" },
  { id: "EMOM", label: "EMOM" },
  { id: "AMRAP", label: "AMRAP" },
  { id: "Tabata", label: "Tabata" },
  { id: "For Time", label: "For Time" },
  { id: "Obwód", label: "Obwód" },
  { id: "E2MOM", label: "E2MOM" },
  { id: "Chipper", label: "Chipper" },
] as const;

export function timerTitle(format?: string) {
  if (!format || format === "seria") return "Seria";
  return format;
}

export function formatDescription(format?: string) {
  switch (format) {
    case "EMOM":
      return "Co minutę od nowa. Zaczynasz zadanie na początku minuty, a reszta minuty to odpoczynek.";
    case "E2MOM":
      return "Co dwie minuty od nowa. Masz całe okno na ćwiczenie i odpoczynek przed następnym startem.";
    case "AMRAP":
      return "Jak najwięcej rund w zadanym czasie. Licznik pokazuje, ile czasu zostało.";
    case "Tabata":
      return "Krótkie interwały: 20 sekund pracy i 10 sekund przerwy, zwykle osiem rund.";
    case "Obwód":
      return "Ćwiczenia jedno po drugim. Po każdej stacji krótka praca, krótka przerwa i następne ćwiczenie.";
    case "For Time":
      return "Ukończ ćwiczenia jak najszybciej. Stoper liczy czas od startu do końca.";
    case "Chipper":
      return "Jedna runda od góry listy. Kończysz ćwiczenie i przechodzisz do następnego.";
    case "Timer":
      return "Proste odliczanie. Najpierw krótkie przygotowanie, potem licznik schodzi do zera.";
    case "Własny":
      return "Ułóż własną sekwencję: praca, przerwa, stoper, minutnik i powtórzenia, także jedno w drugim.";
    default:
      return "Kilka podejść tego samego bloku. Po pracy jest przerwa, potem kolejna seria.";
  }
}

export function buildProgram(input: {
  format?: string;
  sets: string;
  timing?: Partial<Timing> | null;
  exercises: string[];
}): Program {
  const mode = timerMode(input.format);
  const requested = effectiveTiming(input.format, input.timing);
  const count = mode === "stopwatch" ? 1 : roundCount(input.sets, input.format);
  const names = input.exercises.map((name) => name.trim()).filter(Boolean);
  const phases: Phase[] = [];
  const timing = normalizeTiming(mode, requested);

  const stations = mode === "countdown" || mode === "stopwatch" ? [] : stationPlan(input.format, mode, count, names);
  const firstExercise = stations.find((station) => station.exerciseName)?.exerciseName;

  if (timing.prepareSec > 0) {
    phases.push({
      id: "prepare",
      kind: "prepare",
      durationMs: timing.prepareSec * 1000,
      open: false,
      round: 1,
      totalRounds: count,
      ...(firstExercise ? { exerciseName: firstExercise } : {}),
    });
  }

  if (mode === "countdown") {
    phases.push({
      id: "amrap",
      kind: "work",
      durationMs: count * 60 * 1000,
      open: false,
      round: 1,
      totalRounds: 1,
    });
    return { phases, mode, count, timing };
  }

  if (mode === "stopwatch") {
    const cap = timing.workSec;
    phases.push({
      id: "go",
      kind: "work",
      durationMs: cap > 0 ? cap * 1000 : 0,
      open: cap <= 0,
      round: 1,
      totalRounds: 1,
    });
    return { phases, mode, count, timing };
  }

  stations.forEach((station, index) => {
    const next = stations[index + 1];
    if (mode === "window") {
      const rest = timing.restSec;
      const work = Math.max(1, timing.workSec - rest);
      phases.push(workPhase(`w-${station.round}`, station, count, work * 1000, false));
      if (rest > 0) {
        phases.push(restPhase(`r-${station.round}`, station.round, count, rest * 1000, next?.exerciseName ?? station.exerciseName));
      }
      return;
    }
    if (mode === "intervals") {
      phases.push(workPhase(`w-${station.round}-${index}`, station, count, timing.workSec * 1000, false));
      if (next && timing.restSec > 0) {
        phases.push(restPhase(`r-${station.round}-${index}`, next.round, count, timing.restSec * 1000, next.exerciseName));
      }
      return;
    }
    const open = timing.workSec <= 0;
    phases.push(workPhase(`set-${station.round}`, station, count, open ? 0 : timing.workSec * 1000, open));
    if (next && timing.restSec > 0) {
      phases.push(restPhase(`rest-${station.round}`, next.round, count, timing.restSec * 1000));
    }
  });

  return { phases, mode, count, timing };
}

export function formatCountUp(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatCountdown(ms: number) {
  const safe = Math.max(0, ms);
  const showTenths = safe > 0 && safe <= 10_000;
  const whole = showTenths ? Math.floor(safe / 1000) : Math.ceil(safe / 1000);
  const minutes = Math.floor(whole / 60);
  const seconds = whole % 60;
  return {
    text: `${minutes}:${String(seconds).padStart(2, "0")}`,
    tenths: showTenths ? String(Math.floor((safe % 1000) / 100)) : null,
    second: Math.ceil(safe / 1000),
  };
}

function normalizeTiming(mode: TimerMode, timing: Timing): Timing {
  if (mode === "window") {
    const workSec = Math.max(1, timing.workSec);
    const restSec = timing.restSec >= workSec ? workSec - 1 : timing.restSec;
    return { ...timing, workSec, restSec };
  }
  if (mode === "intervals") {
    return { ...timing, workSec: Math.max(1, timing.workSec) };
  }
  return timing;
}

function stationPlan(format: string | undefined, mode: TimerMode, count: number, names: string[]) {
  if (mode === "sets" || mode === "window" || format === "Tabata") {
    return Array.from({ length: count }, (_, index) => ({
      round: index + 1,
      exerciseName: mode === "sets" ? undefined : names[index % Math.max(names.length, 1)] || undefined,
    }));
  }
  const list = names.length > 0 ? names : [undefined];
  const stations: { round: number; exerciseName?: string }[] = [];
  for (let round = 1; round <= count; round += 1) {
    for (const exerciseName of list) stations.push({ round, exerciseName });
  }
  return stations;
}

function workPhase(
  id: string,
  station: { round: number; exerciseName?: string },
  totalRounds: number,
  durationMs: number,
  open: boolean,
): Phase {
  return {
    id,
    kind: "work",
    durationMs,
    open,
    round: station.round,
    totalRounds,
    ...(station.exerciseName ? { exerciseName: station.exerciseName } : {}),
  };
}

function restPhase(id: string, round: number, totalRounds: number, durationMs: number, exerciseName?: string): Phase {
  return {
    id,
    kind: "rest",
    durationMs,
    open: false,
    round,
    totalRounds,
    ...(exerciseName ? { exerciseName } : {}),
  };
}

function describeBody(format: string | undefined, timing: Timing, count?: number) {
  const mode = timerMode(format);
  if (mode === "countdown") return count ? `${count} min` : "min";
  if (mode === "stopwatch") return timing.workSec > 0 ? `limit ${clockLabel(timing.workSec)}` : "bez limitu";
  if (mode === "window") {
    const windowSec = Math.max(1, timing.workSec);
    const rest = timing.restSec >= windowSec ? windowSec - 1 : timing.restSec;
    if (rest <= 0) return `co ${spanPhrase(windowSec)}`;
    return `${windowSec - rest}s praca, ${rest}s przerwa`;
  }
  if (timing.workSec > 0 && timing.restSec > 0) return `${timing.workSec}s praca, ${timing.restSec}s przerwa`;
  if (timing.workSec > 0) return `${timing.workSec}s praca`;
  if (timing.restSec > 0) return `${timing.restSec}s przerwa`;
  return "bez limitu";
}

function spanPhrase(seconds: number) {
  if (seconds % 60 === 0) {
    const minutes = seconds / 60;
    return minutes === 1 ? "1 min" : `${minutes} min`;
  }
  return clockLabel(seconds);
}

function finiteSec(value: number | undefined, fallback: number, max: number) {
  if (value === undefined || !Number.isInteger(value) || value < 0 || value > max) return fallback;
  return value;
}

const maxPhases = 500;
const maxSteps = 24;
const timedKinds = new Set<TimedStep["kind"]>(["prepare", "work", "rest", "timer", "stopwatch"]);

export function defaultPlan(): PlanStep[] {
  return [{ kind: "stopwatch", sec: 0 }];
}

export function timerSeconds(value: number | undefined) {
  return Math.max(1, finiteSec(value, 300, 3599));
}

export function planIssue(steps: PlanStep[]): string | null {
  if (!Array.isArray(steps) || steps.length === 0) return "Dodaj choć jeden krok.";
  try {
    measure(steps, 0);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Ułóż sekwencję jeszcze raz.";
  }
}

export function sanitizePlan(value: unknown): PlanStep[] | null {
  const steps = normalizeList(value, 0);
  if (!steps) return null;
  return planIssue(steps) ? null : steps;
}

export function describePlan(steps: PlanStep[]) {
  return steps.map(describeStep).filter(Boolean).join(" · ");
}

export function buildTimerProgram(seconds: number, prepareSec = 0): Program {
  const duration = timerSeconds(seconds);
  const prepare = finiteSec(prepareSec, 0, 120);
  const phases: Phase[] = [];
  if (prepare > 0) {
    phases.push({
      id: "prepare",
      kind: "prepare",
      durationMs: prepare * 1000,
      open: false,
      round: 1,
      totalRounds: 1,
    });
  }
  phases.push({
    id: "timer",
    kind: "work",
    durationMs: duration * 1000,
    open: false,
    round: 1,
    totalRounds: 1,
    label: "Timer",
  });
  return {
    phases,
    mode: "timer",
    count: 1,
    timing: { workSec: duration, restSec: 0, prepareSec: prepare },
  };
}

export function buildCustomProgram(steps: PlanStep[], exercises: string[]): Program | null {
  if (planIssue(steps)) return null;
  const phases = flattenPlan(steps, exercises);
  if (phases.length === 0) return null;
  return {
    phases,
    mode: "custom",
    count: 1,
    timing: { workSec: 0, restSec: 0, prepareSec: 0 },
  };
}

export function flattenPlan(steps: PlanStep[], exercises: string[]): Phase[] {
  if (planIssue(steps)) return [];
  const names = exercises.map((name) => name.trim()).filter(Boolean);
  let nameIndex = 0;
  let sequence = 0;
  const phases: Phase[] = [];

  const nextName = (kind: TimedStep["kind"]) => {
    if (kind === "prepare" || kind === "rest" || names.length === 0) return undefined;
    const name = names[nameIndex % names.length];
    nameIndex += 1;
    return name;
  };

  const pushTimed = (step: TimedStep, frame: Frame) => {
    const exerciseName = nextName(step.kind);
    const group = frame.groupTotal && frame.groupTotal > 1 ? { groupRound: frame.groupRound, groupTotal: frame.groupTotal } : {};
    const countUp = step.kind === "stopwatch" || (step.kind === "work" && step.sec <= 0);
    const open = countUp && step.sec <= 0;
    phases.push({
      id: `c-${sequence}`,
      kind: step.kind === "prepare" ? "prepare" : step.kind === "rest" ? "rest" : "work",
      durationMs: open ? 0 : step.sec * 1000,
      open,
      ...(countUp ? { countUp: true } : {}),
      round: frame.round,
      totalRounds: frame.totalRounds,
      ...group,
      label: stepLabel(step.kind),
      ...(exerciseName ? { exerciseName } : {}),
    });
    sequence += 1;
  };

  const walk = (list: ReadonlyArray<PlanStep | NestedRepeat>, frame: Frame) => {
    for (const step of list) {
      if (step.kind === "repeat") {
        for (let round = 1; round <= step.count; round += 1) {
          const next: Frame =
            frame.depth === 0
              ? { round, totalRounds: step.count, depth: 1 }
              : { round, totalRounds: step.count, groupRound: frame.round, groupTotal: frame.totalRounds, depth: 2 };
          walk(step.steps, next);
        }
        continue;
      }
      pushTimed(step, frame);
    }
  };

  walk(steps, { round: 1, totalRounds: 1, depth: 0 });
  return phases;
}

type Frame = {
  round: number;
  totalRounds: number;
  groupRound?: number;
  groupTotal?: number;
  depth: number;
};

type LooseStep = {
  kind?: unknown;
  sec?: unknown;
  count?: unknown;
  steps?: unknown;
};

function measure(list: ReadonlyArray<PlanStep | NestedRepeat | LooseStep> | undefined, depth: number) {
  if (!list || list.length === 0) throw new Error("Uzupełnij puste powtórzenia.");
  if (list.length > maxSteps) throw new Error("Za dużo kroków.");
  let total = 0;
  for (const step of list) {
    if (step.kind === "repeat") {
      if (depth >= 2) throw new Error("Powtórzenie może mieć tylko jeden poziom wewnątrz.");
      if (typeof step.count !== "number" || !Number.isInteger(step.count) || step.count < 1 || step.count > maxRounds) {
        throw new Error("Liczba powtórzeń musi być od 1 do 99.");
      }
      const children = "steps" in step ? step.steps : undefined;
      total += measure(children as LooseStep[] | undefined, depth + 1) * step.count;
    } else if (step.kind === "prepare" || step.kind === "work" || step.kind === "rest" || step.kind === "timer" || step.kind === "stopwatch") {
      if (!validSec(step.kind, step.sec)) throw new Error("Czas kroku jest poza zakresem.");
      total += 1;
    } else {
      throw new Error("Nieznany krok.");
    }
    if (total > maxPhases) throw new Error("Za dużo faz w tej sekwencji.");
  }
  return total;
}

function validSec(kind: unknown, sec: unknown): sec is number {
  if (typeof sec !== "number" || !Number.isInteger(sec) || sec > 3599) return false;
  if (kind === "work" || kind === "stopwatch") return sec >= 0;
  return sec >= 1;
}

function normalizeList(value: unknown, depth: number): PlanStep[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > maxSteps) return null;
  const steps: PlanStep[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const step = item as LooseStep;
    if (step.kind === "repeat") {
      if (depth >= 2) return null;
      if (typeof step.count !== "number" || !Number.isInteger(step.count) || step.count < 1 || step.count > maxRounds) return null;
      const inner = normalizeList(step.steps, depth + 1);
      if (!inner) return null;
      steps.push({ kind: "repeat", count: step.count, steps: inner as Array<TimedStep | NestedRepeat> });
      continue;
    }
    if (typeof step.kind !== "string" || !timedKinds.has(step.kind as TimedStep["kind"]) || !validSec(step.kind, step.sec)) return null;
    steps.push({ kind: step.kind as TimedStep["kind"], sec: step.sec });
  }
  return steps;
}

function describeStep(step: PlanStep | NestedRepeat | TimedStep): string {
  if (step.kind === "repeat") {
    const inner = step.steps.map(describeStep).filter(Boolean).join(", ");
    return inner ? `${step.count}× (${inner})` : "";
  }
  if (step.kind === "stopwatch") return step.sec > 0 ? `stoper ${clockLabel(step.sec)}` : "stoper";
  if (step.kind === "timer") return `minutnik ${clockLabel(step.sec)}`;
  if (step.kind === "prepare") return `${step.sec}s gotowi`;
  if (step.kind === "work") return step.sec > 0 ? `${step.sec}s praca` : "praca bez limitu";
  return `${step.sec}s przerwa`;
}

function stepLabel(kind: TimedStep["kind"]) {
  if (kind === "prepare") return "Gotowi";
  if (kind === "rest") return "Przerwa";
  if (kind === "timer") return "Minutnik";
  if (kind === "stopwatch") return "Stoper";
  return "Praca";
}
