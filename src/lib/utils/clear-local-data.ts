const APP_LOCAL_KEYS_PREFIX = 'store-console:';

/** Kept on sign-out. The offline queue holds sales that exist nowhere else
 * yet (deleting it loses real money), held sales are parked customer carts,
 * and the rest are per-device settings rather than business data. */
const KEYS_KEPT_ON_SIGN_OUT = new Set([
    'store-console:offline-sale-queue',
    'store-console:held-sales',
    'store-console:currency',
    'store-console:low-stock-threshold',
    'store-console:scanner-engine',
    'store-console:often-sold',
]);

function allStorageKeys(storage: Storage): string[] {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key !== null) keys.push(key);
    }
    return keys;
}

/** Clears this app's cached business data from localStorage — call on
 * sign-out so a shared device doesn't keep the product/sales cache after a
 * staff member logs out. Unsynced offline sales and device settings stay. */
export function clearLocalAppData() {
    allStorageKeys(window.localStorage)
        .filter((key) => key.startsWith(APP_LOCAL_KEYS_PREFIX) && !KEYS_KEPT_ON_SIGN_OUT.has(key))
        .forEach((key) => window.localStorage.removeItem(key));
}

/** Also drops the service worker's app-shell cache (Cache Storage API) on
 * sign-out — localStorage alone isn't the only thing that persists on a
 * shared device; the cached shell HTML/JS otherwise survives a sign-out
 * indefinitely. Safe no-op if the Cache Storage API or this cache isn't
 * present (e.g. no service worker registered yet, or already cleared). */
export async function clearAppShellCache(): Promise<void> {
    if (typeof caches === 'undefined') return;
    try {
        const keys = await caches.keys();
        await Promise.all(
            keys.filter((key) => key.startsWith('store-console-shell')).map((key) => caches.delete(key))
        );
    } catch {
        // Cache Storage unsupported/unavailable — nothing to clean up.
    }
}
