'use client';

import {useSyncExternalStore} from 'react';
import {getDatabaseConnected, subscribeToDatabaseConnection} from '@/lib/firebase/connection';

function subscribe(callback: () => void) {
    window.addEventListener('online', callback);
    window.addEventListener('offline', callback);
    const unsubscribeDb = subscribeToDatabaseConnection(callback);

    return () => {
        window.removeEventListener('online', callback);
        window.removeEventListener('offline', callback);
        unsubscribeDb();
    };
}

/** Online only when the browser has a network AND the database connection
 * isn't known to be down. */
function getSnapshot() {
    return navigator.onLine && getDatabaseConnected() !== false;
}

function getServerSnapshot() {
    return true;
}

export function useOnlineStatus() {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
