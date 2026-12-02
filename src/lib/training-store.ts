import { emptyPersisted, type PersistedTraining } from "@/lib/training-model";

const dbName = "forma-trainings";
const storeName = "state";
const stateKey = "current";

let memory: PersistedTraining | null = null;
let chain: Promise<void> = Promise.resolve();

export function currentTrainingState() {
  return memory;
}

export async function loadTrainingState() {
  if (memory) return memory;
  const stored = await readState();
  if (memory) return memory;
  memory = stored ?? emptyPersisted();
  return memory;
}

export function updateTrainingState(recipe: (prev: PersistedTraining) => PersistedTraining) {
  const prev = memory ?? emptyPersisted();
  const next = recipe(prev);
  if (next === prev) return prev;
  memory = next;
  const writing = chain.then(() => writeState(memory ?? next));
  chain = writing.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

export function queueTrainingState(recipe: (prev: PersistedTraining) => PersistedTraining) {
  const run = chain.then(async () => {
    const prev = memory ?? (await readState()) ?? emptyPersisted();
    const next = recipe(prev);
    memory = next;
    await writeState(next);
    return next;
  });
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function writeState(state: PersistedTraining) {
  return withStore("readwrite", (store) => {
    store.put(state, stateKey);
  });
}

async function readState() {
  if (typeof indexedDB === "undefined") return null;
  try {
    const value = await withStore("readonly", (store) => store.get(stateKey));
    if (!value || typeof value !== "object") return null;
    const state = value as PersistedTraining;
    if (!state.snapshot || !Array.isArray(state.outbox)) return null;
    return state;
  } catch {
    return null;
  }
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T> | void) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(dbName, 1);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
    };
    open.onerror = () => reject(open.error ?? new Error("Nie udało się otworzyć zapisów telefonu."));
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = run(store);
      transaction.oncomplete = () => {
        db.close();
        resolve(request instanceof IDBRequest ? request.result : (undefined as T));
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error ?? new Error("Nie udało się zapisać treningów na telefonie."));
      };
    };
  });
}
