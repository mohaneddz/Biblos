import type { SavedModel } from "../../types/model3d";

export const MODELS_CHANGED = "biblos-models-changed";

const DETAILS = "details";
const FILES = "files";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open("biblosModels", 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore(DETAILS, { keyPath: "id" }).createIndex("speciesId", "speciesId");
      opening.result.createObjectStore(FILES);
    };
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => resolve(opening.result);
  });
}

/** Runs one transaction over both stores, so details never point at a missing file. */
async function transact<T>(mode: IDBTransactionMode, act: (transaction: IDBTransaction) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction([DETAILS, FILES], mode);
      const request = act(transaction);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

const announce = () => window.dispatchEvent(new Event(MODELS_CHANGED));

/** Newest first. */
export async function modelsOf(speciesId: string): Promise<SavedModel[]> {
  const models = await transact("readonly", (t) => t.objectStore(DETAILS).index("speciesId").getAll(speciesId) as IDBRequest<SavedModel[]>);
  return models.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export const modelFile = (id: string) => transact("readonly", (t) => t.objectStore(FILES).get(id) as IDBRequest<Blob | undefined>);

export async function saveModel(model: Omit<SavedModel, "bytes" | "savedAt">, file: Blob): Promise<SavedModel> {
  const saved: SavedModel = { ...model, bytes: file.size, savedAt: new Date().toISOString() };
  // Without this the browser may clear saved models when the disk runs low.
  void navigator.storage?.persist?.();
  await transact("readwrite", (t) => {
    t.objectStore(FILES).put(file, saved.id);
    return t.objectStore(DETAILS).put(saved);
  });
  announce();
  return saved;
}

export async function removeModel(id: string) {
  await transact("readwrite", (t) => {
    t.objectStore(FILES).delete(id);
    return t.objectStore(DETAILS).delete(id);
  });
  announce();
}

export const savedModelId = (speciesId: string, origin: SavedModel["origin"], uid: string) => `${speciesId}/${origin}/${uid}`;
