"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { InfoTip } from "@/components/info-tip";
import { cn } from "@/lib/cn";
import { errorText } from "@/lib/format";
import {
  buildCustomProgram,
  buildProgram,
  buildTimerProgram,
  clockLabel,
  defaultPlan,
  defaultTiming,
  describePlan,
  describeSetup,
  effectiveTiming,
  formatCountdown,
  formatCountUp,
  formatDescription,
  phaseWord,
  planIssue,
  roundCaption,
  roundCount,
  sanitizePlan,
  setupFields,
  setupValueLabel,
  timerFormats,
  timerMode,
  timerSeconds,
  timerTitle,
  timingOverrides,
  type Phase,
  type PlanStep,
  type Program,
  type TimerMode,
} from "@/lib/interval";

const restChips = [30, 60, 90, 120];
const soundKey = "forma-timer-sound";
const freeKey = "forma-timer-free";
const formatChoices = [
  { id: "Timer", label: "Timer" },
  { id: "Własny", label: "Własny" },
  ...timerFormats,
];

type Status = "setup" | "ready" | "running" | "paused" | "done";
type Cue = "prepare" | "work" | "rest" | "tick" | "done";
type ToneName = "setup" | "prepare" | "work" | "rest" | "done" | "paused";

const tones: Record<ToneName, { background: string; color: string; ring: string; muted: string }> = {
  setup: { background: "#14352a", color: "#fffdf8", ring: "#e4c98a", muted: "rgba(255,253,248,0.72)" },
  prepare: { background: "#8d6b2f", color: "#fffdf8", ring: "#f4ead6", muted: "rgba(255,253,248,0.78)" },
  work: { background: "#1e4d3a", color: "#fffdf8", ring: "#e4c98a", muted: "rgba(255,253,248,0.78)" },
  rest: { background: "#b8432f", color: "#fffdf8", ring: "#f8ebe6", muted: "rgba(255,253,248,0.8)" },
  done: { background: "var(--paper)", color: "var(--ink)", ring: "var(--pine-text)", muted: "var(--muted)" },
  paused: { background: "#243044", color: "#fffdf8", ring: "#e4c98a", muted: "rgba(255,253,248,0.72)" },
};

type Run = {
  status: Status;
  phaseIndex: number;
  offsetMs: number;
  anchor: number;
  totalMs: number;
};

type View = {
  status: Status;
  phaseIndex: number;
  elapsed: number;
  totalMs: number;
};

type CueState = {
  phaseId: string;
  warned: Set<number>;
  done: boolean;
  lastFrame: number;
};

const idleView: View = { status: "setup", phaseIndex: 0, elapsed: 0, totalMs: 0 };

function clockNow() {
  return performance.now();
}

function phaseElapsed(run: Run, nowMs: number) {
  if (run.status === "running") return Math.max(0, run.offsetMs + (nowMs - run.anchor));
  if (run.status === "paused" || run.status === "ready") return Math.max(0, run.offsetMs);
  return 0;
}

function viewOf(run: Run, nowMs: number): View {
  return {
    status: run.status,
    phaseIndex: run.phaseIndex,
    elapsed: phaseElapsed(run, nowMs),
    totalMs: run.totalMs,
  };
}

function catchUp(run: Run, program: Program, nowMs: number) {
  let guard = 0;
  while (guard < 500) {
    guard += 1;
    const phase = program.phases[run.phaseIndex];
    if (!phase) {
      run.status = "done";
      return;
    }
    if (phase.open) return;
    const spent = run.offsetMs + (nowMs - run.anchor);
    if (spent < phase.durationMs) return;
    const overflow = spent - phase.durationMs;
    run.totalMs += phase.durationMs;
    if (run.phaseIndex + 1 >= program.phases.length) {
      run.status = "done";
      return;
    }
    run.phaseIndex += 1;
    run.offsetMs = 0;
    run.anchor = nowMs - overflow;
  }
}

function cueClock(run: Run, program: Program, nowMs: number, cues: CueState, beeper: Beeper | null) {
  if (run.status === "done") {
    if (!cues.done) {
      cues.done = true;
      beeper?.cue("done");
    }
    return;
  }
  const phase = program.phases[run.phaseIndex];
  if (!phase) return;
  if (cues.phaseId !== phase.id) {
    cues.phaseId = phase.id;
    cues.warned = new Set();
    beeper?.cue(phase.kind);
    return;
  }
  if (phase.open || phase.durationMs <= 0) return;
  const gap = nowMs - cues.lastFrame;
  if (gap <= 0 || gap > 400) return;
  const left = phase.durationMs - (run.offsetMs + (nowMs - run.anchor));
  const sec = Math.ceil(left / 1000);
  const durationSec = Math.ceil(phase.durationMs / 1000);
    if (sec >= 1 && sec <= 3 && sec < durationSec && !cues.warned.has(sec)) {
      cues.warned.add(sec);
      beeper?.cue("tick", sec);
    }
}

type SaveValue = {
  sets: string | null;
  format: string | null;
  workSec: number | null;
  restSec: number | null;
  prepareSec: number | null;
  plan: PlanStep[] | null;
};

type TimingDraft = {
  count: number;
  workSec: number;
  restSec: number;
  prepareSec: number;
  timerSec: number;
  plan: DraftStep[];
};

type DraftKind = "prepare" | "work" | "rest" | "timer" | "stopwatch" | "repeat";

type DraftStep = {
  id: string;
  kind: DraftKind;
  sec: number;
  count: number;
  steps: DraftStep[];
};

export function IntervalTimer({
  open,
  ...props
}: {
  open: boolean;
  standalone?: boolean;
  format?: string;
  sets: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  plan?: PlanStep[];
  exercises: string[];
  descriptions?: string[];
  onClose: () => void;
  onSave: (value: SaveValue) => Promise<void>;
}) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<TimerScreen {...props} />, document.body);
}

function TimerScreen({
  standalone = false,
  format,
  sets,
  workSec: savedWork,
  restSec: savedRest,
  prepareSec: savedPrepare,
  plan: savedPlan,
  exercises,
  descriptions = [],
  onClose,
  onSave,
}: {
  standalone?: boolean;
  format?: string;
  sets: string;
  workSec?: number;
  restSec?: number;
  prepareSec?: number;
  plan?: PlanStep[];
  exercises: string[];
  descriptions?: string[];
  onClose: () => void;
  onSave: (value: SaveValue) => Promise<void>;
}) {
  const memory = standalone ? readFreeTimer() : null;
  const initial = effectiveTiming(format ?? memory?.format, {
    workSec: savedWork,
    restSec: savedRest,
    prepareSec: savedPrepare ?? (memory?.format === "Timer" ? memory.prepareSec : undefined),
  });
  const initialPlan = fromPlan(format === "Własny" ? (sanitizePlan(savedPlan) ?? defaultPlan()) : (memory?.plan ?? defaultPlan()));
  const initialTimer = format === "Timer" ? timerSeconds(savedWork) : (memory?.timerSec ?? timerSeconds(undefined));
  const [activeFormat, setActiveFormat] = useState(format ?? memory?.format);
  const mode = timerMode(activeFormat);
  const fields = setupFields(activeFormat);
  const [count, setCount] = useState(() => roundCount(sets, format));
  const [workSec, setWorkSec] = useState(initial.workSec);
  const [restSec, setRestSec] = useState(initial.restSec);
  const [prepareSec, setPrepareSec] = useState(initial.prepareSec);
  const [timerSec, setTimerSec] = useState(initialTimer);
  const [plan, setPlan] = useState(initialPlan);
  const [program, setProgram] = useState<Program | null>(null);
  const [view, setView] = useState<View>(idleView);
  const [laps, setLaps] = useState(0);
  const [splits, setSplits] = useState<number[]>([]);
  const [sound, setSound] = useState(readSound);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<Run>({ status: "setup", phaseIndex: 0, offsetMs: 0, anchor: 0, totalMs: 0 });
  const programRef = useRef<Program | null>(null);
  const beeperRef = useRef<Beeper | null>(null);
  const cues = useRef<CueState>({ phaseId: "", warned: new Set(), done: false, lastFrame: 0 });
  const dialogRef = useRef<HTMLDivElement>(null);
  const actions = useRef({ toggle: () => {}, skip: () => {} });
  const drafts = useRef<Record<string, TimingDraft>>({});
  const status = view.status;
  const elapsed = view.elapsed;
  const timing = { workSec, restSec, prepareSec };
  const phase = status === "done" ? undefined : program?.phases[view.phaseIndex];
  const remaining = phase && !phase.open ? Math.max(0, phase.durationMs - elapsed) : 0;
  const urgent = status === "running" && !!phase && !phase.open && remaining > 0 && remaining <= 3000;
  const ending = phase && !phase.open && remaining > 0 && remaining <= 3000 ? 1 - remaining / 3000 : 0;
  const toneName: ToneName =
    status === "setup" ? "setup" : status === "done" ? "done" : status === "paused" ? "paused" : (phase?.kind ?? "work");
  const tone = tones[toneName];
  const ringColor = mixColor(tone.ring, "#ff6a45", smoothStep(ending));
  const caption = phase ? roundCaption(activeFormat) : "";
  const spoken = status === "done" ? "Koniec" : phase?.label ? phase.label : phase ? phaseWord(activeFormat, phase.kind) : "";
  const customSteps = mode === "custom" ? toPlan(plan) : null;
  const customIssue = customSteps ? planIssue(customSteps) : null;
  const closeRef = useRef(onClose);
  closeRef.current = () => {
    if (standalone && (activeFormat === "Timer" || activeFormat === "Własny")) {
      writeFreeTimer({ format: activeFormat, timerSec, prepareSec, plan: toPlan(plan) });
    }
    onClose();
  };

  useEffect(() => {
    const href = window.location.href;
    let closedByHistory = false;
    let pushed = false;
    let removePop = () => {};

    const id = window.setTimeout(() => {
      const base = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      try {
        window.history.pushState({ ...base, formaStoper: true }, "");
      } catch {
        try {
          window.history.pushState({ formaStoper: true }, "");
        } catch {
          return;
        }
      }
      pushed = true;

      function onPop(event: PopStateEvent) {
        event.stopImmediatePropagation();
        if (window.location.href !== href) {
          const state = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
          window.history.pushState({ ...state, formaStoper: true }, "", href);
        }
        if (closedByHistory) return;
        closedByHistory = true;
        closeRef.current();
      }

      window.addEventListener("popstate", onPop, true);
      removePop = () => window.removeEventListener("popstate", onPop, true);
    }, 0);

    return () => {
      window.clearTimeout(id);
      removePop();
      if (!pushed || closedByHistory || window.location.href !== href) return;
      const swallow = (event: PopStateEvent) => {
        window.removeEventListener("popstate", swallow, true);
        event.stopImmediatePropagation();
        if (window.location.href !== href) {
          const state = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
          window.history.pushState(state, "", href);
        }
      };
      window.addEventListener("popstate", swallow, true);
      window.history.back();
    };
  }, []);
  const listedExercise = mode === "stopwatch" ? exercises[splits.length] : phase?.exerciseName;
  const listedDescription = listedExercise ? descriptionFor(listedExercise, exercises, descriptions) : "";
  const upcomingExercise = upcomingExerciseName(mode, exercises, program?.phases, view.phaseIndex, listedExercise, splits.length);
  const showSequence = (mode === "countdown" || mode === "sets" || mode === "timer") && exercises.length > 0 && status !== "done";

  function show(nowMs: number) {
    setView(viewOf(run.current, nowMs));
  }

  function toggle() {
    if (run.current.status === "setup") {
      void start();
      return;
    }
    const nowMs = clockNow();
    if (run.current.status === "running") {
      run.current.offsetMs += nowMs - run.current.anchor;
      run.current.status = "paused";
    } else if (run.current.status === "paused" || run.current.status === "ready") {
      run.current.anchor = nowMs;
      run.current.status = "running";
    }
    show(nowMs);
  }

  function skip() {
    const current = programRef.current;
    if (!current || (run.current.status !== "running" && run.current.status !== "paused" && run.current.status !== "ready")) return;
    const armed = run.current.status === "ready";
    const currentPhase = current.phases[run.current.phaseIndex];
    if (!currentPhase) return;
    const nowMs = clockNow();
    const spent = phaseElapsed(run.current, nowMs);
    run.current.totalMs += currentPhase.open ? spent : Math.min(spent, currentPhase.durationMs);
    if (run.current.phaseIndex + 1 >= current.phases.length) {
      run.current.status = "done";
      if (!armed) cueClock(run.current, current, nowMs, cues.current, beeperRef.current);
    } else {
      run.current.phaseIndex += 1;
      run.current.offsetMs = 0;
      run.current.anchor = nowMs;
      cues.current.phaseId = "";
      if (!armed) cueClock(run.current, current, nowMs, cues.current, beeperRef.current);
    }
    show(nowMs);
  }

  function chooseFormat(nextId: string) {
    const currentId = activeFormat && activeFormat !== "seria" ? activeFormat : "seria";
    if (nextId === currentId) return;
    drafts.current[currentId] = { count, workSec, restSec, prepareSec, timerSec, plan: cloneDraft(plan) };
    const chosen = nextId === "seria" ? undefined : nextId;
    setActiveFormat(chosen);
    const draft = drafts.current[nextId];
    if (draft) {
      setCount(draft.count);
      setWorkSec(draft.workSec);
      setRestSec(draft.restSec);
      setPrepareSec(draft.prepareSec);
      setTimerSec(draft.timerSec);
      setPlan(cloneDraft(draft.plan));
      return;
    }
    const savedId = format && format !== "seria" ? format : "seria";
    if (nextId === savedId) {
      setCount(roundCount(sets, format));
      setWorkSec(initial.workSec);
      setRestSec(initial.restSec);
      setPrepareSec(initial.prepareSec);
      setTimerSec(initialTimer);
      setPlan(cloneDraft(initialPlan));
      return;
    }
    const preset = defaultTiming(chosen);
    setCount(roundCount("", chosen));
    setWorkSec(preset.workSec);
    setRestSec(preset.restSec);
    setPrepareSec(preset.prepareSec);
    if (nextId === "Timer") setTimerSec(timerSeconds(undefined));
    if (nextId === "Własny") setPlan(fromPlan(defaultPlan()));
  }

  async function start() {
    if (saving) return;
    const steps = toPlan(plan);
    const built =
      activeFormat === "Timer"
        ? buildTimerProgram(timerSec, prepareSec)
        : activeFormat === "Własny"
          ? buildCustomProgram(steps, exercises)
          : buildProgram({ format: activeFormat, sets: String(count), timing, exercises });
    if (!built || built.phases.length === 0) {
      setError(activeFormat === "Własny" ? (planIssue(steps) ?? "Ułóż sekwencję jeszcze raz.") : null);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (activeFormat === "Timer") {
        await onSave({
          sets,
          format: "Timer",
          workSec: built.timing.workSec,
          restSec: null,
          prepareSec: timingOverrides("Timer", built.timing).prepareSec,
          plan: null,
        });
      } else if (activeFormat === "Własny") {
        await onSave({ sets, format: "Własny", workSec: null, restSec: null, prepareSec: null, plan: steps });
      } else {
        await onSave({
          sets: built.mode === "stopwatch" ? null : String(built.count),
          format: activeFormat && activeFormat !== "seria" ? activeFormat : null,
          ...timingOverrides(activeFormat, built.timing),
          plan: null,
        });
      }
    } catch (cause) {
      setError(errorText(cause));
      setSaving(false);
      return;
    }
    if (activeFormat !== "Timer" && activeFormat !== "Własny") {
      setWorkSec(built.timing.workSec);
      setRestSec(built.timing.restSec);
      setPrepareSec(built.timing.prepareSec);
    }
    if (standalone && (activeFormat === "Timer" || activeFormat === "Własny")) {
      writeFreeTimer({ format: activeFormat, timerSec, prepareSec, plan: steps });
    }
    setSaving(false);
    const nowMs = clockNow();
    programRef.current = built;
    run.current = { status: "ready", phaseIndex: 0, offsetMs: 0, anchor: nowMs, totalMs: 0 };
    cues.current = { phaseId: "", warned: new Set(), done: false, lastFrame: nowMs };
    setProgram(built);
    setLaps(0);
    setSplits([]);
    beeperRef.current?.setMuted(!sound);
    beeperRef.current?.unlock();
    show(nowMs);
  }

  function reset() {
    run.current = { status: "setup", phaseIndex: 0, offsetMs: 0, anchor: 0, totalMs: 0 };
    programRef.current = null;
    cues.current = { phaseId: "", warned: new Set(), done: false, lastFrame: 0 };
    setProgram(null);
    setLaps(0);
    setSplits([]);
    setView(idleView);
  }

  function restart() {
    const steps = toPlan(plan);
    const built =
      activeFormat === "Timer"
        ? buildTimerProgram(timerSec, prepareSec)
        : activeFormat === "Własny"
          ? buildCustomProgram(steps, exercises)
          : buildProgram({ format: activeFormat, sets: String(count), timing: { workSec, restSec, prepareSec }, exercises });
    if (!built || built.phases.length === 0) {
      reset();
      return;
    }
    const nowMs = clockNow();
    programRef.current = built;
    run.current = { status: "ready", phaseIndex: 0, offsetMs: 0, anchor: nowMs, totalMs: 0 };
    cues.current = { phaseId: "", warned: new Set(), done: false, lastFrame: nowMs };
    setProgram(built);
    setLaps(0);
    setSplits([]);
    beeperRef.current?.setMuted(!sound);
    beeperRef.current?.unlock();
    show(nowMs);
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    beeperRef.current?.setMuted(!next);
    try {
      window.localStorage.setItem(soundKey, next ? "on" : "off");
    } catch {
      /* The timer still runs when storage is blocked. */
    }
  }

  function recordSplit() {
    if (mode !== "stopwatch" || !phase || phase.kind !== "work") return;
    if (splits.length >= exercises.length) return;
    setSplits((current) => [...current, elapsed]);
  }

  useEffect(() => {
    actions.current = { toggle, skip };
  });

  useEffect(() => {
    const beeper = createBeeper();
    beeper.setMuted(!readSound());
    beeperRef.current = beeper;
    dialogRef.current?.focus();
    return () => {
      beeperRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "running") return;
    let frame = 0;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      const nowMs = clockNow();
      const current = programRef.current;
      if (current && run.current.status === "running") {
        catchUp(run.current, current, nowMs);
        cueClock(run.current, current, nowMs, cues.current, beeperRef.current);
        cues.current.lastFrame = nowMs;
        setView(viewOf(run.current, nowMs));
      }
      frame = window.requestAnimationFrame(loop);
    };
    frame = window.requestAnimationFrame(loop);
    return () => {
      alive = false;
      window.cancelAnimationFrame(frame);
    };
  }, [status]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key === " " && target?.tagName !== "BUTTON") {
        event.preventDefault();
        actions.current.toggle();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        actions.current.skip();
      }
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    if (status === "done") return;
    let released = false;
    let lock: WakeLockSentinel | null = null;
    const request = () => {
      if (released || !("wakeLock" in navigator)) return;
      navigator.wakeLock
        .request("screen")
        .then((next) => {
          if (released) void next.release();
          else lock = next;
        })
        .catch(() => {
          lock = null;
        });
    };
    request();
    function onVisible() {
      if (document.visibilityState === "visible") request();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [status]);

  const clock = clockFace(status, phase, remaining, elapsed, view.totalMs);
  const popKey = urgent ? `${phase?.id}-${Math.ceil(remaining / 1000)}` : "steady";

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="timer-title"
      tabIndex={-1}
      className="fixed inset-0 z-[70] outline-none transition-[background-color,color] duration-500 motion-reduce:transition-none"
      style={{ backgroundColor: tone.background, color: tone.color }}
    >
      <div className="mx-auto flex h-full min-h-dvh w-full max-w-lg flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: tone.muted }}>
              Stoper
            </p>
            <div className="flex min-w-0 items-center gap-1.5">
              <h2 id="timer-title" className="truncate text-3xl font-semibold tracking-tight">
                {timerTitle(activeFormat)}
              </h2>
              <InfoTip label={`Co to jest: ${timerTitle(activeFormat)}`} text={formatDescription(activeFormat)} />
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <IconButton label={sound ? "Wyłącz dźwięk" : "Włącz dźwięk"} pressed={!sound} muted={!sound} onClick={toggleSound}>
              <SoundIcon on={sound} />
            </IconButton>
            <IconButton label="Zamknij" onClick={() => closeRef.current()}>
              <CloseIcon />
            </IconButton>
          </div>
        </header>
        {status === "setup" ? <FormatBadges format={activeFormat} fade={tone.background} onFormat={chooseFormat} /> : null}
        <p className="sr-only" aria-live="assertive">
          {spoken}
        </p>

        {status === "setup" ? (
          mode === "custom" ? (
            <PlanEditor steps={plan} muted={tone.muted} error={error ?? customIssue} exercises={exercises} onChange={setPlan} />
          ) : mode === "timer" ? (
            <TimerSetup
              seconds={timerSec}
              prepareSec={prepareSec}
              muted={tone.muted}
              error={error}
              exercises={exercises}
              onChange={setTimerSec}
              onPrepare={setPrepareSec}
            />
          ) : (
            <Setup
              format={activeFormat}
              mode={mode}
              fields={fields}
              count={count}
              workSec={workSec}
              restSec={restSec}
              prepareSec={prepareSec}
              exercises={exercises}
              muted={tone.muted}
              error={error}
              onCount={setCount}
              onWork={(next) => {
                setWorkSec(next);
                if (mode === "window") setRestSec((current) => (current >= next ? Math.max(0, next - 1) : current));
              }}
              onRest={setRestSec}
              onPrepare={setPrepareSec}
            />
          )
        ) : (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex shrink-0 flex-col items-center pt-3">
              <p key={spoken} className="timer-phase text-sm font-semibold uppercase tracking-[0.22em]">
                {spoken}
              </p>
              <p className="mt-1 flex h-6 items-center justify-center" aria-hidden={status !== "paused"}>
                <span
                  className={cn(
                    "inline-flex items-center rounded-full bg-gold-bright px-2.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-pine-deep",
                    status === "paused" ? "timer-pause-label opacity-100" : "pointer-events-none opacity-0",
                  )}
                >
                  Pauza
                </span>
              </p>
              {status !== "done" ? (
                <button
                  type="button"
                  onClick={skip}
                  className="mt-3 h-11 rounded-full border border-current/40 px-6 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
                >
                  Dalej
                </button>
              ) : null}
            </div>
            <div className="grid min-h-0 w-full flex-1 place-items-center py-2 [container-type:size]">
              <div className="relative aspect-square w-[min(100cqw,100cqh,25rem)] [container-type:size]">
                <Ring
                  progress={
                    status === "done" ? 1 : phase && !phase.open && phase.durationMs > 0 ? 1 - remaining / phase.durationMs : 0
                  }
                  open={!!phase?.open}
                  urgent={urgent}
                  color={ringColor}
                />
                <div className="absolute inset-0 grid place-items-center">
                  <p
                    key={popKey}
                    aria-hidden
                    className={cn("font-semibold tabular-nums leading-none tracking-tight", urgent && "timer-pop")}
                    style={{ fontSize: clock.tenths ? "clamp(2.4rem, 21cqw, 7rem)" : "clamp(2.75rem, 24cqw, 8rem)" }}
                  >
                    {clock.text}
                    {clock.tenths ? <span className="ml-1 text-[0.42em] opacity-80">.{clock.tenths}</span> : null}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex w-full shrink-0 flex-col items-center">
              {mode === "custom" && phase && phase.totalRounds > 1 ? (
                <p className="mt-3 text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: tone.muted }}>
                  Runda {phase.round} / {phase.totalRounds}
                </p>
              ) : caption && phase ? (
                <p className="mt-3 text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: tone.muted }}>
                  {caption} {phase.round} / {phase.totalRounds}
                </p>
              ) : null}
              {mode === "custom" && phase?.groupTotal && phase.groupTotal > 1 ? (
                <p className="mt-1 text-sm font-semibold uppercase tracking-[0.16em]" style={{ color: tone.muted }}>
                  Obieg {phase.groupRound} / {phase.groupTotal}
                </p>
              ) : null}
              {listedExercise ? (
                <div key={listedExercise} className="timer-phase mt-2 flex max-w-full flex-col items-center px-4">
                  <div className="flex max-w-full items-center justify-center gap-1.5">
                    <p className="truncate text-2xl font-semibold">{listedExercise}</p>
                    <InfoTip label={`Co to jest: ${listedExercise}`} text={listedDescription} />
                  </div>
                  {upcomingExercise ? (
                    <p className="mt-1 max-w-full truncate text-sm" style={{ color: tone.muted }}>
                      Następne: {upcomingExercise}
                    </p>
                  ) : null}
                </div>
              ) : upcomingExercise ? (
                <p className="timer-phase mt-2 max-w-full truncate px-4 text-sm" style={{ color: tone.muted }}>
                  Następne: {upcomingExercise}
                </p>
              ) : null}
              {status === "done" ? (
                <p className="mt-3 text-sm" style={{ color: tone.muted }}>
                  Czas całkowity {formatCountUp(view.totalMs)}
                  {mode === "countdown" && laps > 0 ? ` · ${roundsLabel(laps)}` : ""}
                </p>
              ) : null}
              {mode === "countdown" && phase?.kind === "work" ? (
                <div className="mt-6 flex items-center gap-4">
                  <div className="text-center">
                    <p className="text-5xl font-semibold tabular-nums leading-none">{laps}</p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: tone.muted }}>
                      Rundy
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Dodaj rundę"
                    onClick={() => setLaps((current) => current + 1)}
                    className="grid h-16 w-16 place-items-center rounded-full bg-white/15 text-4xl outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    +
                  </button>
                </div>
              ) : null}
              {showSequence ? <ExerciseNames exercises={exercises} muted={tone.muted} /> : null}
              {mode === "stopwatch" && exercises.length > 0 ? (
                <SplitList
                  exercises={exercises}
                  splits={splits}
                  enabled={phase?.kind === "work"}
                  muted={tone.muted}
                  onSplit={recordSplit}
                />
              ) : null}
            </div>
          </div>
        )}

        <footer className="mt-4 shrink-0">
          {status === "setup" ? (
            <button
              type="button"
              disabled={saving || !!customIssue}
              onClick={() => void start()}
              className="h-14 w-full rounded-full bg-gold-bright text-lg font-semibold text-pine-deep outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright disabled:opacity-60"
            >
              {saving ? "Zapisywanie…" : "Start"}
            </button>
          ) : status === "done" ? (
            <button
              type="button"
              onClick={restart}
              className="h-14 w-full rounded-full bg-pine text-lg font-semibold text-foam outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
            >
              Od nowa
            </button>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <TransportButton mode={status === "ready" ? "start" : status === "paused" ? "resume" : "pause"} onClick={toggle} />
              <button
                type="button"
                onClick={restart}
                className="h-11 rounded-full px-4 text-sm font-semibold opacity-80 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
              >
                Od nowa
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}

function Setup({
  format,
  mode,
  fields,
  count,
  workSec,
  restSec,
  prepareSec,
  exercises,
  muted,
  error,
  onCount,
  onWork,
  onRest,
  onPrepare,
}: {
  format?: string;
  mode: TimerMode;
  fields: ReturnType<typeof setupFields>;
  count: number;
  workSec: number;
  restSec: number;
  prepareSec: number;
  exercises: string[];
  muted: string;
  error: string | null;
  onCount: (value: number) => void;
  onWork: (value: number) => void;
  onRest: (value: number) => void;
  onPrepare: (value: number) => void;
}) {
  const workMin = mode === "intervals" || mode === "window" ? 1 : 0;
  const restMax = mode === "window" ? Math.max(0, workSec - 1) : 3599;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4">
      <p className="text-sm" style={{ color: muted }}>
        {describeSetup(format, { workSec, restSec, prepareSec }, count)}
      </p>
      <ExerciseNames exercises={exercises} muted={muted} />
      <div className="mt-4 flex flex-col gap-2">
        {fields.countLabel ? (
          <Stepper label={fields.countLabel} value={count} min={1} max={99} step={1} display={String(count)} onChange={onCount} />
        ) : null}
        {fields.workLabel ? (
          <Stepper
            label={fields.workLabel}
            value={workSec}
            min={workMin}
            max={3599}
            step={5}
            precise
            display={setupValueLabel("work", workSec, format)}
            onChange={onWork}
          />
        ) : null}
        {fields.restLabel ? (
          <Stepper
            label={fields.restLabel}
            value={restSec}
            min={0}
            max={restMax}
            step={5}
            precise
            display={setupValueLabel("rest", restSec, format)}
            onChange={onRest}
          />
        ) : null}
        <Stepper
          label="Przygotowanie"
          value={prepareSec}
          min={0}
          max={120}
          step={1}
          precise
          display={setupValueLabel("prepare", prepareSec, format)}
          onChange={onPrepare}
        />
      </div>
      {fields.restChips ? (
        <div className="mt-3 flex gap-2">
          {restChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => onRest(chip)}
              className={cn(
                "h-9 flex-1 rounded-full border text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright",
                restSec === chip ? "border-transparent bg-gold-bright text-pine-deep" : "border-white/25 bg-white/5",
              )}
            >
              {chip}s
            </button>
          ))}
        </div>
      ) : null}
      {mode === "sets" ? (
        <p className="mt-3 text-sm" style={{ color: muted }}>
          Bez limitu pracy liczy w górę. Dalej zaczyna przerwę.
        </p>
      ) : null}
      {error ? <p className="mt-3 text-sm text-gold-bright">{error}</p> : null}
    </div>
  );
}

function TimerSetup({
  seconds,
  prepareSec,
  muted,
  error,
  exercises,
  onChange,
  onPrepare,
}: {
  seconds: number;
  prepareSec: number;
  muted: string;
  error: string | null;
  exercises: string[];
  onChange: (value: number) => void;
  onPrepare: (value: number) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4">
      <p className="text-sm" style={{ color: muted }}>
        Odliczanie {clockLabel(seconds)}
        {prepareSec > 0 ? ` · ${prepareSec}s gotowi` : ""}
      </p>
      <ExerciseNames exercises={exercises} muted={muted} />
      <div className="mt-4 flex flex-col gap-2">
        <Stepper label="Czas" value={seconds} min={1} max={3599} step={5} precise display={clockLabel(seconds)} onChange={onChange} />
        <Stepper
          label="Przygotowanie"
          value={prepareSec}
          min={0}
          max={120}
          step={1}
          precise
          display={setupValueLabel("prepare", prepareSec)}
          onChange={onPrepare}
        />
      </div>
      {error ? <p className="mt-3 text-sm text-gold-bright">{error}</p> : null}
    </div>
  );
}

function PlanEditor({
  steps,
  muted,
  error,
  exercises,
  onChange,
}: {
  steps: DraftStep[];
  muted: string;
  error: string | null;
  exercises: string[];
  onChange: (steps: DraftStep[]) => void;
}) {
  const summary = describePlan(toPlan(steps));
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <p className="text-sm" style={{ color: muted }}>
        {summary || "Ułóż sekwencję warunków."}
      </p>
      <ExerciseNames exercises={exercises} muted={muted} />
      <div className="mt-4">
        <StepList steps={steps} depth={0} onChange={onChange} />
      </div>
      {error ? <p className="mt-3 text-sm text-gold-bright">{error}</p> : null}
    </div>
  );
}

function StepList({ steps, depth, onChange }: { steps: DraftStep[]; depth: number; onChange: (steps: DraftStep[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      {steps.map((step, index) => (
        <StepRow
          key={step.id}
          step={step}
          depth={depth}
          index={index}
          canUp={index > 0}
          canDown={index < steps.length - 1}
          onChange={(next) => onChange(steps.map((item, itemIndex) => (itemIndex === index ? next : item)))}
          onRemove={() => onChange(steps.filter((_, itemIndex) => itemIndex !== index))}
          onMove={(direction) => onChange(moveDraft(steps, index, direction))}
        />
      ))}
      <AddCondition depth={depth} onAdd={(kind) => onChange([...steps, newDraft(kind)])} />
    </div>
  );
}

function StepRow({
  step,
  depth,
  index,
  canUp,
  canDown,
  onChange,
  onRemove,
  onMove,
}: {
  step: DraftStep;
  depth: number;
  index: number;
  canUp: boolean;
  canDown: boolean;
  onChange: (step: DraftStep) => void;
  onRemove: () => void;
  onMove: (direction: -1 | 1) => void;
}) {
  const min = step.kind === "work" || step.kind === "stopwatch" ? 0 : 1;
  const value = step.kind === "repeat" ? step.count : step.sec;
  const max = step.kind === "repeat" ? 99 : 3599;
  const label = draftLabel(step.kind);
  return (
    <article className={cn("rounded-2xl px-3 py-2.5", depth > 0 ? "bg-black/15" : "bg-white/10")}>
      <div className="flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10">
          <ConditionIcon kind={step.kind} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{label}</p>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-white/55">{index + 1}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <ConditionTool label={`Wyżej: ${label}`} disabled={!canUp} onClick={() => onMove(-1)}>
            <path d="M6 11.5 10 7.5l4 4" strokeLinecap="round" strokeLinejoin="round" />
          </ConditionTool>
          <ConditionTool label={`Niżej: ${label}`} disabled={!canDown} onClick={() => onMove(1)}>
            <path d="M6 8.5 10 12.5l4-4" strokeLinecap="round" strokeLinejoin="round" />
          </ConditionTool>
          <ConditionTool label={`Usuń: ${label}`} disabled={false} onClick={onRemove}>
            <path d="M6.5 6.5l7 7M13.5 6.5l-7 7" strokeLinecap="round" />
          </ConditionTool>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-2 pl-10">
        <StepButton
          label={`Mniej: ${label}`}
          disabled={value <= min}
          onClick={() => onChange(step.kind === "repeat" ? { ...step, count: clamp(value - 1, min, max) } : { ...step, sec: clamp(value - 5, min, max) })}
        >
          −
        </StepButton>
        {step.kind === "repeat" ? (
          <span className="w-[5.75rem] text-center text-lg font-semibold tabular-nums">{draftDisplay(step)}</span>
        ) : (
          <DurationReadout
            label={label}
            seconds={step.sec}
            min={min}
            max={max}
            display={draftDisplay(step)}
            className="w-[5.75rem] text-lg"
            onChange={(next) => onChange({ ...step, sec: next })}
          />
        )}
        <StepButton
          label={`Więcej: ${label}`}
          disabled={value >= max}
          onClick={() => onChange(step.kind === "repeat" ? { ...step, count: clamp(value + 1, min, max) } : { ...step, sec: clamp(value + 5, min, max) })}
        >
          +
        </StepButton>
      </div>
      {step.kind === "repeat" ? (
        <div className="mt-3 border-t border-white/10 pt-3">
          <StepList steps={step.steps} depth={depth + 1} onChange={(next) => onChange({ ...step, steps: next })} />
        </div>
      ) : null}
    </article>
  );
}

function ConditionTool({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-full text-white/80 outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright disabled:opacity-30"
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

function AddCondition({ depth, onAdd }: { depth: number; onAdd: (kind: DraftKind) => void }) {
  const [open, setOpen] = useState(false);
  const options: { kind: DraftKind; label: string }[] = [
    { kind: "prepare", label: "Przygotowanie" },
    { kind: "work", label: "Praca" },
    { kind: "rest", label: "Przerwa" },
    { kind: "stopwatch", label: "Stoper" },
    { kind: "timer", label: "Minutnik" },
    ...(depth < 2 ? [{ kind: "repeat" as const, label: "Powtórz" }] : []),
  ];
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-white/30 text-sm font-medium outline-none hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright"
      >
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" />
        </svg>
        Dodaj warunek
      </button>
    );
  }
  return (
    <div className="rounded-2xl border border-white/15 bg-white/5 p-2">
      <div className="grid grid-cols-2 gap-1.5">
        {options.map((option) => (
          <button
            key={option.kind}
            type="button"
            onClick={() => {
              onAdd(option.kind);
              setOpen(false);
            }}
            className="flex items-center gap-2 rounded-xl px-2.5 py-2.5 text-left text-sm font-medium outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright"
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10">
              <ConditionIcon kind={option.kind} />
            </span>
            {option.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="mt-1 h-9 w-full rounded-xl text-sm font-medium text-white/70 outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright"
      >
        Anuluj
      </button>
    </div>
  );
}

function ConditionIcon({ kind }: { kind: DraftKind }) {
  const stroke = {
    viewBox: "0 0 20 20",
    className: "h-3.5 w-3.5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    "aria-hidden": true,
  } as const;
  if (kind === "prepare") {
    return (
      <svg {...stroke}>
        <path d="M5.5 16.2V4.2h8.2l-1.6 2.6 1.6 2.6H5.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "work") {
    return (
      <svg {...stroke}>
        <path d="M7.2 5.2v9.6L14.6 10 7.2 5.2Z" strokeLinejoin="round" />
      </svg>
    );
  }
  if (kind === "rest") {
    return (
      <svg {...stroke}>
        <path d="M7 5.2v9.6M13 5.2v9.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "stopwatch") {
    return (
      <svg {...stroke}>
        <circle cx="10" cy="11.2" r="5" />
        <path d="M10 11.2V8.4M8.5 3.8h3" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === "timer") {
    return (
      <svg {...stroke}>
        <circle cx="10" cy="10" r="6" />
        <path d="M10 10V6.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...stroke}>
      <path d="M14.4 7.4A4.6 4.6 0 1 0 14.8 12" strokeLinecap="round" />
      <path d="M14.4 4.8v2.8h-2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FormatBadges({ format, fade, onFormat }: { format?: string; fade: string; onFormat: (id: string) => void }) {
  const selectedId = format && format !== "seria" ? format : "seria";
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    function measure() {
      const node = scroller.current;
      if (!node) return;
      const max = node.scrollWidth - node.clientWidth;
      setEdges({ start: node.scrollLeft > 8, end: max - node.scrollLeft > 8 });
    }
    const selected = el.querySelector<HTMLElement>("[aria-pressed=true]");
    if (selected) {
      const left = selected.offsetLeft - (el.clientWidth - selected.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left) });
    }
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => {
      el.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [selectedId]);

  function scrollToEdge(side: "start" | "end") {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({ left: side === "end" ? el.scrollWidth : 0, behavior: "smooth" });
  }

  return (
    <div className="relative mt-4">
      <div
        ref={scroller}
        role="group"
        aria-label="Rodzaj"
        className="flex gap-2.5 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {formatChoices.map((kind) => {
          const selected = selectedId === kind.id;
          return (
            <button
              key={kind.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onFormat(kind.id)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright",
                selected ? "border-transparent bg-gold-bright text-pine-deep" : "border-white/25 bg-white/5",
              )}
            >
              <FormatIcon id={kind.id} />
              {kind.label}
            </button>
          );
        })}
      </div>
      {edges.start ? <ScrollEdge side="start" fade={fade} onClick={() => scrollToEdge("start")} /> : null}
      {edges.end ? <ScrollEdge side="end" fade={fade} onClick={() => scrollToEdge("end")} /> : null}
    </div>
  );
}

function ScrollEdge({ side, fade, onClick }: { side: "start" | "end"; fade: string; onClick: () => void }) {
  const end = side === "end";
  return (
    <>
      <div
        aria-hidden
        className={cn("pointer-events-none absolute inset-y-0 w-12", end ? "right-0" : "left-0")}
        style={{ background: `linear-gradient(to ${end ? "left" : "right"}, ${fade} 30%, transparent)` }}
      />
      <button
        type="button"
        aria-label={end ? "Przewiń na koniec" : "Przewiń na początek"}
        onClick={onClick}
        className={cn(
          "absolute top-1/2 z-10 grid size-6 -translate-y-1/2 place-items-center rounded-full bg-white/15 outline-none hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright",
          end ? "right-0" : "left-0",
        )}
      >
        <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d={end ? "M8 5.5 12.5 10 8 14.5" : "M12 5.5 7.5 10 12 14.5"} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </>
  );
}

function FormatIcon({ id }: { id: string }) {
  const stroke = {
    viewBox: "0 0 20 20",
    className: "h-3.5 w-3.5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    "aria-hidden": true,
  } as const;
  if (id === "EMOM" || id === "E2MOM") {
    return (
      <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" aria-hidden>
        <circle cx="10" cy="10" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <text x="10" y="13.5" textAnchor="middle" fill="currentColor" stroke="none" fontSize="9" fontWeight="700">
          {id === "EMOM" ? "1" : "2"}
        </text>
      </svg>
    );
  }
  if (id === "Timer") {
    return (
      <svg {...stroke}>
        <circle cx="10" cy="10.5" r="5.6" />
        <path d="M10 10.5V7.4M8.2 3.4h3.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "Własny") {
    return (
      <svg {...stroke}>
        <path d="M4 6.5h12M4 10h12M4 13.5h12" strokeLinecap="round" />
        <circle cx="8" cy="6.5" r="1.35" fill="currentColor" stroke="none" />
        <circle cx="13" cy="10" r="1.35" fill="currentColor" stroke="none" />
        <circle cx="7" cy="13.5" r="1.35" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === "seria") {
    return (
      <svg {...stroke}>
        <rect x="4.5" y="4" width="11" height="3" rx="1" />
        <rect x="4.5" y="8.5" width="11" height="3" rx="1" />
        <rect x="4.5" y="13" width="11" height="3" rx="1" />
      </svg>
    );
  }
  if (id === "AMRAP") {
    return (
      <svg {...stroke}>
        <path d="M14.6 7.2A5 5 0 1 0 15 12" strokeLinecap="round" />
        <path d="M14.6 4.4v3.2h-3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === "Tabata") {
    return (
      <svg {...stroke}>
        <rect x="3.2" y="6" width="8.2" height="8" rx="1.4" />
        <rect x="13" y="6" width="3.8" height="8" rx="1.2" />
      </svg>
    );
  }
  if (id === "For Time") {
    return (
      <svg {...stroke}>
        <circle cx="10" cy="11.2" r="5.2" />
        <path d="M10 11.2V8.2M8.4 3.6h3.2M10 3.6v2" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === "Obwód") {
    return (
      <svg {...stroke}>
        <path d="M7.4 6.4h5.2a3.4 3.4 0 0 1 0 6.8H7.4a3.4 3.4 0 0 1 0-6.8Z" />
        <path d="M8.6 8.2 6.4 9.8l2.2 1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg {...stroke}>
      <path d="M4 5.5h8.5M4 9h8.5M4 12.5h5" strokeLinecap="round" />
      <path d="M14.2 8.2v6.2M11.8 12.2 14.2 14.6 16.6 12.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  step,
  display,
  precise = false,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  precise?: boolean;
  onChange: (value: number) => void;
}) {
  const width = display.length > 5 ? "w-[5.25rem] text-sm" : "w-14 text-base";
  return (
    <div className="flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/10">
        <SetupGlyph label={label} />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{label}</span>
      <div className="flex shrink-0 items-center gap-1">
        <StepButton compact label={`Mniej: ${label}`} disabled={value <= min} onClick={() => onChange(clamp(value - step, min, max))}>
          −
        </StepButton>
        {precise ? (
          <DurationReadout label={label} seconds={value} min={min} max={max} display={display} className={width} onChange={onChange} />
        ) : (
          <span className={cn("text-center font-semibold tabular-nums", width)}>{display}</span>
        )}
        <StepButton compact label={`Więcej: ${label}`} disabled={value >= max} onClick={() => onChange(clamp(value + step, min, max))}>
          +
        </StepButton>
      </div>
    </div>
  );
}

function DurationReadout({
  label,
  seconds,
  min,
  max,
  display,
  className,
  onChange,
}: {
  label: string;
  seconds: number;
  min: number;
  max: number;
  display: string;
  className?: string;
  onChange: (value: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onDoubleClick={() => setOpen(true)}
        aria-label={`${label}: ${display}. Kliknij dwukrotnie, żeby wpisać czas.`}
        className={cn(
          "rounded-lg text-center font-semibold tabular-nums outline-none select-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright",
          className,
        )}
      >
        {display}
      </button>
      {open ? (
        <DurationPicker
          label={label}
          seconds={seconds}
          min={min}
          max={max}
          onClose={() => setOpen(false)}
          onCommit={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function DurationPicker({
  label,
  seconds,
  min,
  max,
  onClose,
  onCommit,
}: {
  label: string;
  seconds: number;
  min: number;
  max: number;
  onClose: () => void;
  onCommit: (value: number) => void;
}) {
  const [minutes, setMinutes] = useState(String(Math.floor(seconds / 60)));
  const [secs, setSecs] = useState(String(seconds % 60));
  const [invalid, setInvalid] = useState(false);
  const minuteRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    minuteRef.current?.focus();
    minuteRef.current?.select();
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== " ") return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.tagName === "BUTTON" || target?.tagName === "INPUT") return;
      event.preventDefault();
      event.stopPropagation();
    }
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  function commit() {
    const minuteValue = readDigits(minutes);
    const secondValue = readDigits(secs);
    if (minuteValue === null || secondValue === null) {
      setInvalid(true);
      return;
    }
    onCommit(clamp(minuteValue * 60 + secondValue, min, max));
  }

  const preview = readDigits(minutes);
  const previewSeconds = readDigits(secs);
  const previewTotal = preview !== null && previewSeconds !== null ? clamp(preview * 60 + previewSeconds, min, max) : null;

  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/45 px-5" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label={`Ustaw czas: ${label}`}
        className="w-full max-w-xs rounded-3xl bg-[#fffdf8] p-4 text-[#1c1915] shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          commit();
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          onClose();
        }}
      >
        <p className="text-sm font-semibold">{label}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6f675c]">Minuty</span>
            <input
              ref={minuteRef}
              inputMode="numeric"
              value={minutes}
              onChange={(event) => {
                setMinutes(event.target.value);
                setInvalid(false);
              }}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1 h-14 w-full rounded-2xl border border-[#e4dccf] bg-white text-center text-3xl font-semibold tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e4d3a]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#6f675c]">Sekundy</span>
            <input
              inputMode="numeric"
              value={secs}
              onChange={(event) => {
                setSecs(event.target.value);
                setInvalid(false);
              }}
              onFocus={(event) => event.currentTarget.select()}
              className="mt-1 h-14 w-full rounded-2xl border border-[#e4dccf] bg-white text-center text-3xl font-semibold tabular-nums outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e4d3a]"
            />
          </label>
        </div>
        <p className="mt-2 h-5 text-center text-sm text-[#6f675c]">
          {invalid ? "Wpisz liczby." : previewTotal !== null ? clockLabel(previewTotal) : ""}
        </p>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 flex-1 rounded-full text-sm font-semibold text-[#1c1915] outline-none hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e4d3a]"
          >
            Anuluj
          </button>
          <button
            type="submit"
            className="h-11 flex-1 rounded-full bg-[#e4c98a] text-sm font-semibold text-[#14352a] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1e4d3a]"
          >
            Ustaw
          </button>
        </div>
      </form>
    </div>
  );
}

function readDigits(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  if (!/^\d{1,4}$/.test(trimmed)) return null;
  return Number(trimmed);
}

function SetupGlyph({ label }: { label: string }) {
  const stroke = {
    viewBox: "0 0 20 20",
    className: "h-3.5 w-3.5",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    "aria-hidden": true,
  } as const;
  if (label.startsWith("Przerwa")) {
    return (
      <svg {...stroke}>
        <path d="M7 5.2v9.6M13 5.2v9.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (label === "Rundy") {
    return (
      <svg {...stroke}>
        <rect x="4.5" y="4" width="11" height="3" rx="1" />
        <rect x="4.5" y="8.5" width="11" height="3" rx="1" />
        <rect x="4.5" y="13" width="11" height="3" rx="1" />
      </svg>
    );
  }
  if (label === "Minuty" || label === "Czas") {
    return (
      <svg {...stroke}>
        <circle cx="10" cy="10" r="6" />
        <path d="M10 10V6.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (label === "Okno") {
    return (
      <svg {...stroke}>
        <rect x="4" y="4" width="12" height="12" rx="2" />
        <path d="M4 9h12" />
      </svg>
    );
  }
  if (label === "Przygotowanie") {
    return (
      <svg {...stroke}>
        <path d="M5.5 16.2V4.2h8.2l-1.6 2.6 1.6 2.6H5.5" strokeLinejoin="round" />
      </svg>
    );
  }
  if (label === "Praca") {
    return (
      <svg {...stroke}>
        <path d="M7.2 5.2v9.6L14.6 10 7.2 5.2Z" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg {...stroke}>
      <circle cx="10" cy="11.2" r="5" />
      <path d="M10 11.2V8.4M8.5 3.8h3" strokeLinecap="round" />
    </svg>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  compact = false,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  compact?: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid place-items-center rounded-full bg-white/15 leading-none outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright disabled:opacity-35",
        compact ? "size-9 text-xl" : "h-11 w-11 text-2xl",
      )}
    >
      {children}
    </button>
  );
}

function Ring({ progress, open, urgent, color }: { progress: number; open: boolean; urgent: boolean; color: string }) {
  const radius = 46;
  const weight = 5.5;
  const circumference = 2 * Math.PI * radius;
  const shown = Math.min(1, Math.max(0, progress));
  const offset = circumference * (1 - shown);
  return (
    <div className="relative h-full w-full">
      <svg viewBox="0 0 120 120" className="h-full w-full" aria-hidden>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="currentColor" strokeWidth={weight} className="opacity-[0.16]" />
        {open || shown <= 0 ? null : (
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={weight}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            transform="rotate(-90 60 60)"
            className={cn(urgent && "timer-ring-pulse")}
          />
        )}
      </svg>
      {open ? (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full motion-safe:animate-spin" style={{ animationDuration: "3.6s" }}>
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={weight}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.16} ${circumference}`}
          />
        </svg>
      ) : null}
    </div>
  );
}

function SplitList({
  exercises,
  splits,
  enabled,
  muted,
  onSplit,
}: {
  exercises: string[];
  splits: number[];
  enabled: boolean;
  muted: string;
  onSplit: () => void;
}) {
  return (
    <ul className="mt-6 w-full max-w-sm">
      {exercises.map((name, index) => {
        const split = splits[index];
        const next = enabled && split === undefined && splits.length === index;
        const following = enabled && split === undefined && splits.length + 1 === index;
        return (
          <li key={`${name}-${index}`} className="border-t border-white/15 first:border-t-0">
            <button
              type="button"
              disabled={!next}
              onClick={onSplit}
              className={cn(
                "flex w-full items-baseline gap-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                next ? "font-semibold" : "disabled:opacity-80",
              )}
            >
              <span className="w-5 shrink-0 tabular-nums" style={{ color: muted }}>
                {index + 1}
              </span>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="shrink-0 tabular-nums" style={{ color: muted }}>
                {split !== undefined ? formatCountUp(split) : next ? "Teraz" : following ? "Następne" : ""}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ExerciseNames({ exercises, muted }: { exercises: string[]; muted: string }) {
  if (exercises.length === 0) return null;
  return (
    <ol className="mt-4 max-h-40 w-full max-w-sm overflow-y-auto">
      {exercises.map((name, index) => (
        <li key={`${name}-${index}`} className="flex items-baseline gap-3 border-t border-white/15 py-1.5 text-sm first:border-t-0">
          <span className="w-5 shrink-0 tabular-nums" style={{ color: muted }}>
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 truncate">{name}</span>
        </li>
      ))}
    </ol>
  );
}

function upcomingExerciseName(
  mode: TimerMode,
  exercises: string[],
  phases: Phase[] | undefined,
  phaseIndex: number,
  current: string | undefined,
  splitCount: number,
) {
  if (mode === "stopwatch") return exercises[splitCount + 1];
  if (mode === "countdown" || mode === "sets" || mode === "timer" || !phases) return undefined;
  for (let index = phaseIndex + 1; index < phases.length; index += 1) {
    const name = phases[index]?.exerciseName;
    if (name && name !== current) return name;
  }
  return undefined;
}

function TransportButton({ mode, onClick }: { mode: "start" | "resume" | "pause"; onClick: () => void }) {
  const waiting = mode !== "pause";
  const label = mode === "start" ? "Start" : mode === "resume" ? "Wznów" : "Pauza";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={mode === "pause"}
      aria-label={label}
      className={cn(
        "timer-transport relative grid h-36 w-36 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-current active:scale-[0.97]",
        waiting && "timer-resume-pulse",
      )}
      style={
        waiting
          ? { background: "#e4c98a", color: "#14352a", boxShadow: "0 12px 28px rgba(20, 53, 42, 0.18), inset 0 1px 0 rgba(255, 253, 248, 0.55)" }
          : { background: "#c44832", color: "#fffdf8", boxShadow: "0 12px 28px rgba(20, 53, 42, 0.24), inset 0 1px 0 rgba(255, 253, 248, 0.28)" }
      }
    >
      <span className="pointer-events-none absolute inset-[7px] rounded-full border border-current/25" />
      <span key={mode} className="timer-transport-mark flex flex-col items-center gap-1.5">
        {waiting ? <PlayIcon /> : <PauseIcon />}
        <span className="text-[0.95rem] font-semibold tracking-[0.06em]">{label}</span>
      </span>
    </button>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
      <rect x="6" y="4.5" width="3.6" height="15" rx="1.2" />
      <rect x="14.4" y="4.5" width="3.6" height="15" rx="1.2" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7 translate-x-0.5" fill="currentColor" aria-hidden>
      <path d="M8.2 4.8v14.4L19 12 8.2 4.8Z" />
    </svg>
  );
}

function IconButton({
  label,
  pressed,
  muted = false,
  onClick,
  children,
}: {
  label: string;
  pressed?: boolean;
  muted?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "grid h-11 w-11 place-items-center rounded-full outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-bright",
        muted ? "bg-clay text-paper" : "bg-white/10",
      )}
    >
      {children}
    </button>
  );
}

function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M3.5 8h2.2L9 5.2v9.6L5.7 12H3.5V8Z" />
      {on ? <path d="M12 7.5a3.2 3.2 0 0 1 0 5" /> : <path d="M12 8.5 16 12.5M16 8.5 12 12.5" />}
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      <path d="M5 5l10 10M15 5 5 15" />
    </svg>
  );
}

function clockFace(status: Status, phase: Phase | undefined, remaining: number, elapsed: number, totalMs: number) {
  if (status === "done") return { text: formatCountUp(totalMs), tenths: null as string | null, second: 0 };
  if (!phase || phase.open || phase.countUp) return { text: formatCountUp(elapsed), tenths: null, second: Math.floor(elapsed / 1000) };
  const face = formatCountdown(remaining);
  if (status === "ready") return { text: face.text, tenths: null, second: face.second };
  return face;
}

function roundsLabel(count: number) {
  if (count === 1) return "1 runda";
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} rundy`;
  return `${count} rund`;
}

function descriptionFor(name: string, exercises: string[], descriptions: string[]) {
  const index = exercises.indexOf(name);
  return index >= 0 ? (descriptions[index] ?? "").trim() : "";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function smoothStep(value: number) {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
}

function mixColor(from: string, to: string, amount: number) {
  const blend = Math.min(1, Math.max(0, amount));
  const start = hexRgb(resolveColor(from));
  const end = hexRgb(resolveColor(to));
  const channel = (index: number) => Math.round(start[index] + (end[index] - start[index]) * blend);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

function resolveColor(color: string) {
  if (!color.startsWith("var(") || typeof window === "undefined") return color;
  const name = color.slice(4, -1).trim();
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || color;
}

function hexRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
}

function readSound() {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(soundKey) !== "off";
  } catch {
    return true;
  }
}

function readFreeTimer(): { format: "Timer" | "Własny"; timerSec: number; prepareSec?: number; plan: PlanStep[] } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(freeKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { format?: unknown; timerSec?: unknown; prepareSec?: unknown; plan?: unknown };
    if (parsed.format !== "Timer" && parsed.format !== "Własny") return null;
    const plan = sanitizePlan(parsed.plan) ?? defaultPlan();
    const prepareSec = typeof parsed.prepareSec === "number" ? parsed.prepareSec : undefined;
    return {
      format: parsed.format,
      timerSec: timerSeconds(typeof parsed.timerSec === "number" ? parsed.timerSec : undefined),
      ...(prepareSec !== undefined ? { prepareSec } : {}),
      plan,
    };
  } catch {
    return null;
  }
}

function writeFreeTimer(value: { format: "Timer" | "Własny"; timerSec: number; prepareSec: number; plan: PlanStep[] }) {
  try {
    window.localStorage.setItem(freeKey, JSON.stringify(value));
  } catch {
    /* The timer still runs when storage is blocked. */
  }
}

const draftLabels: Record<DraftKind, string> = {
  prepare: "Przygotowanie",
  work: "Praca",
  rest: "Przerwa",
  stopwatch: "Stoper",
  timer: "Minutnik",
  repeat: "Powtórz",
};

function draftLabel(kind: DraftKind) {
  return draftLabels[kind];
}

function draftDisplay(step: DraftStep) {
  if (step.kind === "repeat") return `${step.count}×`;
  if ((step.kind === "work" || step.kind === "stopwatch") && step.sec <= 0) return "bez limitu";
  return clockLabel(step.sec);
}

function newDraft(kind: DraftKind): DraftStep {
  const sec = kind === "prepare" ? 10 : kind === "work" ? 40 : kind === "rest" ? 20 : kind === "timer" ? 60 : 0;
  return { id: draftId(), kind, sec, count: kind === "repeat" ? 3 : 1, steps: [] };
}

function draftId() {
  return `d-${Math.random().toString(36).slice(2, 10)}`;
}

function fromPlan(steps: PlanStep[]): DraftStep[] {
  return steps.map((step) => {
    if (step.kind === "repeat") {
      return { id: draftId(), kind: "repeat", sec: 0, count: step.count, steps: fromPlan(step.steps as PlanStep[]) };
    }
    return { id: draftId(), kind: step.kind, sec: step.sec, count: 1, steps: [] };
  });
}

function toPlan(steps: DraftStep[]): PlanStep[] {
  return steps.map((step) => {
    if (step.kind !== "repeat") return { kind: step.kind, sec: clampStepSec(step) };
    return {
      kind: "repeat",
      count: clamp(step.count, 1, 99),
      steps: step.steps.map((child) => {
        if (child.kind !== "repeat") return { kind: child.kind, sec: clampStepSec(child) };
        return {
          kind: "repeat" as const,
          count: clamp(child.count, 1, 99),
          steps: child.steps.filter((nested) => nested.kind !== "repeat").map((nested) => ({ kind: nested.kind as Exclude<DraftKind, "repeat">, sec: clampStepSec(nested) })),
        };
      }),
    };
  });
}

function clampStepSec(step: DraftStep) {
  const min = step.kind === "work" || step.kind === "stopwatch" ? 0 : 1;
  return clamp(step.sec, min, 3599);
}

function cloneDraft(steps: DraftStep[]): DraftStep[] {
  return steps.map((step) => ({ ...step, steps: cloneDraft(step.steps) }));
}

function moveDraft(steps: DraftStep[], index: number, direction: -1 | 1) {
  const next = index + direction;
  if (next < 0 || next >= steps.length) return steps;
  const copy = steps.slice();
  const [item] = copy.splice(index, 1);
  if (!item) return steps;
  copy.splice(next, 0, item);
  return copy;
}

type Beeper = {
  setMuted: (muted: boolean) => void;
  unlock: () => void;
  cue: (kind: Cue, step?: number) => void;
};

function createBeeper(): Beeper {
  let ctx: AudioContext | null = null;
  let muted = false;
  return {
    setMuted(value) {
      muted = value;
    },
    unlock() {
      try {
        if (!ctx) ctx = new AudioContext();
        if (ctx.state === "suspended") void ctx.resume();
      } catch {
        ctx = null;
      }
    },
    cue(kind, step) {
      if (muted || !ctx) return;
      const audio = ctx;
      const start = audio.currentTime;
      const voice = (freq: number, at: number, duration: number, gain: number, type: OscillatorType) => {
        const osc = audio.createOscillator();
        const amp = audio.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start + at);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.985), start + at + duration);
        amp.gain.setValueAtTime(0.0001, start + at);
        amp.gain.exponentialRampToValueAtTime(gain, start + at + 0.012);
        amp.gain.exponentialRampToValueAtTime(0.0001, start + at + duration);
        osc.connect(amp);
        amp.connect(audio.destination);
        osc.start(start + at);
        osc.stop(start + at + duration + 0.03);
      };
      const bell = (freq: number, at: number, duration: number, gain: number) => {
        voice(freq, at, duration, gain, "sine");
        voice(freq * 2.003, at, duration * 0.72, gain * 0.28, "triangle");
        voice(freq * 2.99, at, duration * 0.4, gain * 0.08, "sine");
      };
      try {
        if (kind === "tick" && step === 3) bell(392, 0, 0.16, 0.035);
        if (kind === "tick" && step === 2) {
          bell(494, 0, 0.14, 0.045);
          bell(587, 0.09, 0.18, 0.05);
        }
        if (kind === "tick" && (step === 1 || step === undefined)) {
          bell(659, 0, 0.1, 0.05);
          bell(784, 0.08, 0.12, 0.06);
          bell(988, 0.16, 0.22, 0.07);
        }
        if (kind === "prepare") bell(440, 0, 0.18, 0.045);
        if (kind === "work") {
          bell(494, 0, 0.14, 0.05);
          bell(740, 0.2, 0.22, 0.06);
        }
        if (kind === "rest") {
          bell(587, 0, 0.14, 0.05);
          bell(440, 0.2, 0.22, 0.05);
        }
        if (kind === "done") {
          bell(523, 0, 0.18, 0.055);
          bell(1047, 0.22, 0.4, 0.065);
        }
      } catch {
        /* A missing audio device should not stop the clock. */
      }
    },
  };
}
