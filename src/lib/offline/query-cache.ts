import type {PersistedClient, Persister} from '@tanstack/react-query-persist-client';

/**
 * Keeps the product list on the device, so the register still knows its prices
 * and stock after a reload without a connection.
 *
 * It lives in IndexedDB rather than localStorage: localStorage stops at about
 * 5 MB for the whole site, and a large catalog there left no room for offline
 * sales to be saved.
 */
const DB_NAME = 'store-console';
const STORE = 'cache';
const KEY = 'queries';
const WRITE_DELAY_MS = 1_000;
/** Queries wait for the restore, so never let a stuck database hold them up. */
const RESTORE_TIMEOUT_MS = 2_000;

/** Where earlier versions kept the cache. */
export const LEGACY_CACHE_KEY = 'store-console:query-cache';

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('IndexedDB is blocked'));
    });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await openDb();
    try {
        return await new Promise<T>((resolve, reject) => {
            const transaction = db.transaction(STORE, mode);
            const request = action(transaction.objectStore(STORE));
            transaction.oncomplete = () => resolve(request.result);
            transaction.onerror = () => reject(transaction.error);
            transaction.onabort = () => reject(transaction.error);
        });
    } finally {
        db.close();
    }
}

let pending: PersistedClient | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastWritten = '';

/** The cache changes on every render-level event, but the data in it rarely
 * does. Used to skip writes that would store the same thing again. */
function versionOf(client: PersistedClient): string {
    return client.clientState.queries.map((q) => `${q.queryHash}@${q.state.dataUpdatedAt}`).join('|');
}

async function flush(): Promise<void> {
    timer = undefined;
    const client = pending;
    pending = null;
    if (!client) return;
    const version = versionOf(client);
    if (version === lastWritten) return;
    try {
        await run('readwrite', (store) => store.put(client, KEY));
        lastWritten = version;
    } catch {
        // Private mode or no space left: the app works, just without this cache.
    }
}

export function createQueryCachePersister(): Persister {
    return {
        persistClient: (client) => {
            pending = client;
            timer ??= setTimeout(() => void flush(), WRITE_DELAY_MS);
        },
        restoreClient: async () => {
            window.localStorage.removeItem(LEGACY_CACHE_KEY);
            try {
                return await Promise.race([
                    run<PersistedClient | undefined>('readonly', (store) => store.get(KEY)),
                    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), RESTORE_TIMEOUT_MS)),
                ]);
            } catch {
                return undefined;
            }
        },
        removeClient: clearQueryCache,
    };
}

export async function clearQueryCache(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    pending = null;
    lastWritten = '';
    try {
        await run('readwrite', (store) => store.delete(KEY));
    } catch {
        // Nothing stored, or IndexedDB unavailable.
    }
}
