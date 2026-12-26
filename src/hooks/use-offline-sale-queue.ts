'use client';

import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {
    dequeueSale,
    getQueuedSales,
    markSaleFailed,
    OFFLINE_QUEUE_CHANGED_EVENT,
    OFFLINE_QUEUE_STORAGE_KEY,
    type QueuedSale,
    retryFailedSale,
} from '@/lib/offline/sale-queue';
import * as salesApi from '@/lib/firebase/sales';
import {useOnlineStatus} from './use-online-status';
import {CUSTOMERS_KEY} from './query-keys';
import {toast} from 'sonner';

export type SyncStatus = 'idle' | 'syncing';

/** Cross-tab mutex name for the offline-queue flush. Two tabs on the same
 * device both reacting to the browser's 'online' event at once is a normal
 * occurrence, not an edge case — without this, both would read the same
 * pending queue before either had dequeued anything and could both submit
 * the same queued sale. */
const SYNC_LOCK_NAME = 'store-console:offline-sale-sync';

/** While sales are waiting, retry this often even if no 'online' event
 * fires — navigator.onLine can stay true through a dead connection, so the
 * event is not a reliable "connection is back" signal on its own. */
const AUTO_SYNC_INTERVAL_MS = 30_000;

const EMPTY: QueuedSale[] = [];
let cachedRaw: string | null | undefined;
let cachedQueue: QueuedSale[] = EMPTY;

function readQueue(): QueuedSale[] {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (raw !== cachedRaw) {
        cachedRaw = raw;
        cachedQueue = getQueuedSales();
    }
    return cachedQueue;
}

function subscribe(callback: () => void) {
    window.addEventListener(OFFLINE_QUEUE_CHANGED_EVENT, callback);
    window.addEventListener('storage', callback);

    return () => {
        window.removeEventListener(OFFLINE_QUEUE_CHANGED_EVENT, callback);
        window.removeEventListener('storage', callback);
    };
}

/** A failure with a Firebase error code (e.g. PERMISSION_DENIED) means the
 * server refused this particular sale — retrying it as-is will fail the same
 * way. Anything else is treated as "couldn't reach the server". */
function isServerRejection(error: unknown): error is Error & { code: string } {
    return Boolean((error as { code?: string })?.code);
}

interface Options {
    /** Sync on mount, whenever the database connection comes back, and on a
     * timer while sales are waiting. Mount this once per page (AppShell's
     * OfflineBanner does), not in every component that reads the queue. */
    autoSync?: boolean;
}

export function useOfflineSaleQueue({autoSync = false}: Options = {}) {
    const isOnline = useOnlineStatus();
    const queryClient = useQueryClient();
    const [status, setStatus] = useState<SyncStatus>('idle');
    const syncingRef = useRef(false);

    const queue = useSyncExternalStore(subscribe, readQueue, () => EMPTY);
    const pending = queue.filter((q) => !q.failed);
    const failed = queue.filter((q) => q.failed);

    const sync = useCallback(async () => {
        // Per-tab guard: prevents this hook instance from starting a second
        // flush while one is already running (e.g. rapid repeated 'online'
        // events firing in quick succession within the same tab).
        if (syncingRef.current) return;

        if (!getQueuedSales().some((q) => !q.failed)) return;

        syncingRef.current = true;
        setStatus('syncing');

        const runSync = async () => {
            // Re-read here, not from the check above: time may have passed
            // while waiting for the cross-tab lock, and another tab could
            // have already drained some (or all) of the queue in the
            // meantime.
            const items = getQueuedSales().filter((q) => !q.failed);
            let syncedCount = 0;
            let rejectedCount = 0;

            for (const item of items) {
                try {
                    await salesApi.createSale(
                        item.sale,
                        item.stockDeltas ?? [],
                        item.saleId ? {saleId: item.saleId, skipIfExists: true} : {}
                    );
                    dequeueSale(item.localId);
                    syncedCount++;
                } catch (error) {
                    if (isServerRejection(error)) {
                        // Set it aside instead of stopping here, so one bad
                        // sale can't hold back every sale queued after it.
                        markSaleFailed(item.localId, {
                            message: error.message,
                            code: error.code,
                            at: new Date().toISOString(),
                        });
                        rejectedCount++;
                        continue;
                    }
                    // Connectivity problem — the rest would fail too.
                    break;
                }
            }

            if (syncedCount > 0) {
                queryClient.invalidateQueries({queryKey: ['sales']});
                queryClient.invalidateQueries({queryKey: ['products']});
                queryClient.invalidateQueries({queryKey: CUSTOMERS_KEY});
                toast.success(`Synced ${syncedCount} offline sale${syncedCount === 1 ? '' : 's'}`);
            }
            if (rejectedCount > 0) {
                toast.error(
                    `${rejectedCount} offline sale${rejectedCount === 1 ? ' was' : 's were'} refused by the server`,
                    {description: 'Open the banner at the top of the page to review, retry or discard.'}
                );
            }
        };

        try {
            if (typeof navigator !== 'undefined' && 'locks' in navigator) {
                // Cross-tab guard. {ifAvailable: true} makes this resolve
                // immediately with lock === null if another tab already
                // holds it, instead of queuing behind it — we just skip this
                // run rather than duplicate-submit whatever the other tab is
                // already mid-way through sending.
                await navigator.locks.request(SYNC_LOCK_NAME, {ifAvailable: true}, async (lock) => {
                    if (!lock) return;
                    await runSync();
                });
            } else {
                await runSync();
            }
        } finally {
            setStatus('idle');
            syncingRef.current = false;
        }
    }, [queryClient]);

    const retry = useCallback(
        async (localId: string) => {
            retryFailedSale(localId);
            await sync();
        },
        [sync]
    );

    const discard = useCallback((localId: string) => {
        dequeueSale(localId);
    }, []);

    // Sync whenever the browser reports connectivity coming back.
    useEffect(() => {
        if (!autoSync) return;

        const handleOnline = () => {
            void sync();
        };

        window.addEventListener('online', handleOnline);

        return () => {
            window.removeEventListener('online', handleOnline);
        };
    }, [autoSync, sync]);

    // Sync on load and whenever the database connection comes back — not only
    // on the browser's 'online' event, which never fires for sales queued
    // before a reload, or when Wi-Fi stayed up but the internet didn't.
    const pendingCount = pending.length;
    useEffect(() => {
        if (!autoSync || !isOnline || pendingCount === 0) return;

        // Started from a timer, not the effect body, so the status update in
        // sync() doesn't render synchronously inside the effect.
        const first = window.setTimeout(() => void sync(), 0);
        const timer = window.setInterval(() => void sync(), AUTO_SYNC_INTERVAL_MS);
        return () => {
            window.clearTimeout(first);
            window.clearInterval(timer);
        };
    }, [autoSync, isOnline, pendingCount, sync]);

    return {
        queue,
        pending,
        failed,
        pendingCount,
        failedCount: failed.length,
        status,
        isOnline,
        sync,
        retry,
        discard,
    };
}
