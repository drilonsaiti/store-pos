'use client';

import {useState} from 'react';
import {AlertTriangle, RefreshCw, WifiOff} from 'lucide-react';
import {useOfflineSaleQueue} from '@/hooks/use-offline-sale-queue';
import {FailedSalesDialog} from './failed-sales-dialog';

/** Sits above the page content in AppShell — silent when online with nothing
 * pending. This is also the one place that drives automatic syncing. */
export function OfflineBanner() {
    const {pendingCount, failed, failedCount, status, isOnline, sync, retry, discard} = useOfflineSaleQueue({
        autoSync: true,
    });
    const [reviewOpen, setReviewOpen] = useState(false);

    if (isOnline && pendingCount === 0 && failedCount === 0) return null;

    return (
        <>
            {(!isOnline || pendingCount > 0) && (
                <div
                    className={`flex flex-wrap items-center justify-center gap-2 px-4 py-2 text-sm font-medium ${
                        !isOnline ? 'bg-warning/10 text-warning' : 'bg-accent text-accent-foreground'
                    }`}
                    role="status"
                    aria-live="polite"
                >
                    {!isOnline ? (
                        <>
                            <WifiOff className="h-4 w-4" aria-hidden="true"/>
                            Offline — sales will be saved locally and synced automatically
                            {pendingCount > 0 && ` (${pendingCount} pending)`}
                        </>
                    ) : status === 'syncing' ? (
                        <>
                            <RefreshCw className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true"/>
                            Syncing {pendingCount} offline sale{pendingCount === 1 ? '' : 's'}…
                        </>
                    ) : (
                        <>
                            {pendingCount} sale{pendingCount === 1 ? '' : 's'} waiting to sync
                            <button
                                type="button"
                                onClick={() => void sync()}
                                className="rounded-sm underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                Sync Now
                            </button>
                        </>
                    )}
                </div>
            )}

            {failedCount > 0 && (
                <div
                    className="flex flex-wrap items-center justify-center gap-2 bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive"
                    role="alert"
                >
                    <AlertTriangle className="h-4 w-4" aria-hidden="true"/>
                    {failedCount} offline sale{failedCount === 1 ? '' : 's'} could not be saved
                    <button
                        type="button"
                        onClick={() => setReviewOpen(true)}
                        className="rounded-sm underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                        Review
                    </button>
                </div>
            )}

            <FailedSalesDialog
                open={reviewOpen}
                onOpenChange={setReviewOpen}
                failed={failed}
                onRetry={(id) => void retry(id)}
                onDiscard={discard}
            />
        </>
    );
}
