import {onValue, ref} from 'firebase/database';
import {getDb} from './client';

/**
 * Whether the Realtime Database socket is actually connected, from the
 * special `.info/connected` path. navigator.onLine only says a network
 * interface is up — it stays true on Wi-Fi with no internet, which is exactly
 * when a sale write would otherwise sit unconfirmed forever.
 *
 * `null` means "not known yet": `.info/connected` reports false for the first
 * moment after load, before the first connection attempt has finished, and
 * treating that as offline would send every early sale to the offline queue.
 */
type Listener = () => void;

const CONNECT_GRACE_MS = 5_000;

let state: boolean | null = null;
let started = false;
const listeners = new Set<Listener>();

function emit(next: boolean | null) {
    if (next === state) return;
    state = next;
    listeners.forEach((l) => l());
}

function start() {
    if (started || typeof window === 'undefined') return;
    started = true;

    let everConnected = false;
    const grace = window.setTimeout(() => {
        if (!everConnected) emit(false);
    }, CONNECT_GRACE_MS);

    try {
        onValue(ref(getDb(), '.info/connected'), (snapshot) => {
            const connected = snapshot.val() === true;
            if (connected) {
                everConnected = true;
                window.clearTimeout(grace);
                emit(true);
            } else if (everConnected) {
                emit(false);
            }
        });
    } catch {
        // Firebase not configured (e.g. unit tests) — fall back to
        // navigator.onLine alone.
        window.clearTimeout(grace);
        emit(null);
    }
}

export function subscribeToDatabaseConnection(listener: Listener): () => void {
    start();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function getDatabaseConnected(): boolean | null {
    return state;
}
