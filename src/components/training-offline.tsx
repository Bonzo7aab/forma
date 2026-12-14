"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useConvexConnectionState, useMutation, useQuery } from "convex/react";
import type { Id } from "@convex/_generated/dataModel";
import type { PlanStep } from "@/lib/interval";
import { api } from "@convex/_generated/api";
import {
  appendOp,
  buildCopyIntoOp,
  buildCopyItemOp,
  emptyPersisted,
  localId,
  opMentionsSession,
  project,
  settleWrites,
  visibleDetail,
  type MuscleId,
  type PersistedTraining,
  type PushResult,
  type TrainingDetail,
  type TrainingOp,
  type TrainingSlot,
  type TrainingWeekday,
} from "@/lib/training-model";
import { currentTrainingState, loadTrainingState, queueTrainingState, updateTrainingState } from "@/lib/training-store";

const inflight = new Map<string, Promise<PersistedTraining>>();

type TrainingContextValue = {
  persisted: PersistedTraining;
  hydrated: boolean;
  browserOffline: boolean;
  canSync: boolean;
  needsSignIn: boolean;
  offerDetail: (detail: TrainingDetail) => void;
  actions: TrainingActions;
};

export type TrainingActions = {
  createSlot: (input: { weekday: TrainingWeekday; time: string; note: string }) => string;
  updateSlot: (input: { slotId: string; weekday: TrainingWeekday; time: string; note: string }) => void;
  removeSlot: (input: { slotId: string }) => void;
  createSession: (input: { slotId: string; trainedAt: number; note: string }) => string;
  createBlock: (input: { sessionId: string; format?: string }) => string;
  setBlockSets: (input: { blockId: string; sets: string }) => void;
  setBlockTiming: (input: {
    blockId: string;
    sets: string;
    format: string | null;
    workSec: number | null;
    restSec: number | null;
    prepareSec: number | null;
    plan?: PlanStep[] | null;
  }) => void;
  removeBlock: (input: { blockId: string }) => void;
  createItem: (input: { sessionId: string; blockId: string; name: string; muscle: MuscleId; sets: string; reps: string; note: string }) => string;
  updateItem: (input: { itemId: string; name: string; muscle: MuscleId; sets: string; reps: string; note: string }) => void;
  removeItem: (input: { itemId: string }) => void;
  reorderItem: (input: { itemId: string; toIndex: number }) => void;
  moveItem: (input: { itemId: string; toBlockId: string; toIndex: number }) => void;
  reorderBlock: (input: { blockId: string; toIndex: number }) => void;
  copyIntoSession: (input: { sourceSessionId: string; targetSessionId: string; replaceExisting?: boolean }) => void;
  copyItemIntoSession: (input: { itemId: string; targetSessionId: string }) => void;
};

const TrainingContext = createContext<TrainingContextValue | null>(null);

export function TrainingOfflineProvider({ children }: { children: ReactNode }) {
  const viewer = useQuery(api.currentUser.viewer);
  const connection = useConvexConnectionState();
  const boardQuery = useQuery(api.trainings.board, viewer ? {} : "skip");
  const musclesQuery = useQuery(api.exampleExercises.muscles, viewer ? {} : "skip");
  const libraryQuery = useQuery(api.exampleExercises.list, viewer ? {} : "skip");
  const ensureBlocks = useMutation(api.trainings.ensureBlocks);
  const pushOffline = useMutation(api.trainings.pushOffline);
  const [persisted, setPersisted] = useState<PersistedTraining>(emptyPersisted);
  const [hydrated, setHydrated] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(false);

  useEffect(() => {
    const update = () => setBrowserOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadTrainingState().then((state) => {
      if (cancelled) return;
      setPersisted(() => currentTrainingState() ?? state);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    updateTrainingState((prev) => mergeServer(prev, boardQuery, musclesQuery, libraryQuery));
    const timer = window.setTimeout(() => {
      setPersisted(() => currentTrainingState() ?? emptyPersisted());
    }, 0);
    return () => window.clearTimeout(timer);
  }, [hydrated, boardQuery, musclesQuery, libraryQuery]);

  useEffect(() => {
    if (!viewer || !connection.isWebSocketConnected) return;
    void ensureBlocks({}).catch(() => undefined);
  }, [viewer, connection.isWebSocketConnected, connection.connectionCount, ensureBlocks]);

  useEffect(() => {
    if (!hydrated || !viewer || !connection.isWebSocketConnected) return;
    const ops = (currentTrainingState()?.outbox ?? persisted.outbox).slice(0, 100);
    if (ops.length === 0) return;
    const key = ops.map((op) => op.clientId).join("\n");
    let cancelled = false;
    const existing = inflight.get(key);
    const job =
      existing ??
      (async () => {
        const result = (await pushOffline({ ops })) as PushResult;
        return queueTrainingState((prev) => settleWrites(prev, ops, result));
      })();
    if (!existing) {
      inflight.set(key, job);
      void job.finally(() => {
        if (inflight.get(key) === job) inflight.delete(key);
      });
    }
    void job
      .then(() => {
        if (!cancelled) setPersisted(() => currentTrainingState() ?? emptyPersisted());
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hydrated, viewer, connection.isWebSocketConnected, connection.connectionCount, persisted.outbox, pushOffline]);

  const offerDetail = useCallback((detail: TrainingDetail) => {
    updateTrainingState((prev) => {
      if (prev.outbox.some((op) => opMentionsSession(op, detail))) return prev;
      const cloned = cloneData(detail);
      if (JSON.stringify(prev.snapshot.details[cloned.id]) === JSON.stringify(cloned)) return prev;
      return {
        ...prev,
        snapshot: { ...prev.snapshot, details: { ...prev.snapshot.details, [cloned.id]: cloned } },
      };
    });
    setPersisted(() => currentTrainingState() ?? emptyPersisted());
  }, []);

  const actions = useMemo<TrainingActions>(() => {
    function commit(op: TrainingOp) {
      updateTrainingState((prev) => appendOp(prev, op));
      setPersisted(() => currentTrainingState() ?? emptyPersisted());
    }
    return {
      createSlot(input) {
        const op: TrainingOp = { kind: "createSlot", clientId: localId(), weekday: input.weekday, time: input.time, note: input.note };
        commit(op);
        return op.clientId;
      },
      updateSlot(input) {
        commit({ kind: "updateSlot", clientId: localId(), ...input });
      },
      removeSlot(input) {
        commit({ kind: "removeSlot", clientId: localId(), slotId: input.slotId });
      },
      createSession(input) {
        const op: TrainingOp = { kind: "createSession", clientId: localId(), blockClientId: localId(), ...input };
        commit(op);
        return op.clientId;
      },
      createBlock(input) {
        const op: TrainingOp = {
          kind: "createBlock",
          clientId: localId(),
          sessionId: input.sessionId,
          ...(input.format ? { format: input.format } : {}),
        };
        commit(op);
        return op.clientId;
      },
      setBlockSets(input) {
        commit({ kind: "setBlockSets", clientId: localId(), ...input });
      },
      setBlockTiming(input) {
        commit({ kind: "setBlockTiming", clientId: localId(), ...input });
      },
      removeBlock(input) {
        commit({ kind: "removeBlock", clientId: localId(), blockId: input.blockId });
      },
      createItem(input) {
        const op: TrainingOp = { kind: "createItem", clientId: localId(), ...input };
        commit(op);
        return op.clientId;
      },
      updateItem(input) {
        commit({ kind: "updateItem", clientId: localId(), ...input });
      },
      removeItem(input) {
        commit({ kind: "removeItem", clientId: localId(), itemId: input.itemId });
      },
      reorderItem(input) {
        commit({ kind: "reorderItem", clientId: localId(), ...input });
      },
      moveItem(input) {
        commit({ kind: "moveItem", clientId: localId(), ...input });
      },
      reorderBlock(input) {
        commit({ kind: "reorderBlock", clientId: localId(), ...input });
      },
      copyIntoSession(input) {
        const current = currentTrainingState() ?? emptyPersisted();
        commit(buildCopyIntoOp(project(current), input.sourceSessionId, input.targetSessionId, Boolean(input.replaceExisting)));
      },
      copyItemIntoSession(input) {
        const current = currentTrainingState() ?? emptyPersisted();
        commit(buildCopyItemOp(project(current), input.itemId, input.targetSessionId));
      },
    };
  }, []);

  const value = useMemo<TrainingContextValue>(
    () => ({
      persisted,
      hydrated,
      browserOffline,
      canSync: Boolean(viewer) && connection.isWebSocketConnected,
      needsSignIn: connection.isWebSocketConnected && viewer === null && persisted.outbox.length > 0,
      offerDetail,
      actions,
    }),
    [persisted, hydrated, browserOffline, viewer, connection.isWebSocketConnected, offerDetail, actions],
  );

  return <TrainingContext.Provider value={value}>{children}</TrainingContext.Provider>;
}

export function useTrainingOffline() {
  const value = useContext(TrainingContext);
  if (!value) throw new Error("Treningi offline są dostępne tylko na ekranie treningu.");
  return value;
}

export function useTrainingBoard() {
  const { persisted, hydrated, browserOffline } = useTrainingOffline();
  const visible = project(persisted);
  return {
    board: visible.board,
    muscles: visible.muscles,
    library: visible.library,
    ready: hydrated && visible.board !== null,
    offlineEmpty: hydrated && visible.board === null && browserOffline,
  };
}

export function useTrainingActions() {
  return useTrainingOffline().actions;
}

export function useSessionDetail(sessionId: string) {
  const { persisted, offerDetail } = useTrainingOffline();
  const viewer = useQuery(api.currentUser.viewer);
  const remote = useQuery(
    api.trainings.sessionDetail,
    viewer && !sessionId.startsWith("local:") ? { sessionId: sessionId as Id<"trainingSessions"> } : "skip",
  );
  useEffect(() => {
    if (!remote) return;
    offerDetail(remote as TrainingDetail);
  }, [remote, offerDetail]);
  return visibleDetail(persisted, sessionId);
}

export function TrainingSyncStatus() {
  const { persisted, needsSignIn } = useTrainingOffline();
  if (needsSignIn) return <p className="px-4 text-sm text-clay sm:px-0">Zaloguj się, żeby wysłać zmiany.</p>;
  if (persisted.syncError) return <p className="px-4 text-sm text-clay sm:px-0">{persisted.syncError}</p>;
  if (persisted.outbox.length > 0) {
    return <p className="px-4 text-sm text-muted sm:px-0">Na telefonie, do wysłania: {persisted.outbox.length}</p>;
  }
  return null;
}

function mergeServer(
  prev: PersistedTraining,
  boardQuery: TrainingSlot[] | undefined,
  musclesQuery: PersistedTraining["snapshot"]["muscles"] | undefined,
  libraryQuery: PersistedTraining["snapshot"]["library"] | undefined,
) {
  let snapshot = prev.snapshot;
  if (musclesQuery) {
    const muscles = cloneData(musclesQuery);
    if (JSON.stringify(muscles) !== JSON.stringify(snapshot.muscles)) snapshot = { ...snapshot, muscles };
  }
  if (libraryQuery) {
    const library = cloneData(libraryQuery);
    if (JSON.stringify(library) !== JSON.stringify(snapshot.library)) snapshot = { ...snapshot, library };
  }
  if (boardQuery && prev.outbox.length === 0) {
    const board = cloneData(boardQuery);
    const ids = new Set(board.flatMap((slot) => slot.sessions.map((session) => session.id)));
    const details: PersistedTraining["snapshot"]["details"] = {};
    for (const [id, detail] of Object.entries(snapshot.details)) {
      if (ids.has(id)) details[id] = detail;
    }
    if (JSON.stringify(board) !== JSON.stringify(snapshot.board) || JSON.stringify(details) !== JSON.stringify(snapshot.details)) {
      snapshot = { ...snapshot, board, details };
    }
  }
  if (snapshot === prev.snapshot) return prev;
  return { ...prev, snapshot };
}

function cloneData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
