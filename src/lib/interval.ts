export type TimerMode = "sets" | "intervals" | "window" | "countdown" | "stopwatch";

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
  round: number;
  totalRounds: number;
  exerciseName?: string;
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
