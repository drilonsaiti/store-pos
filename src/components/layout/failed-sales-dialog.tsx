'use client';

import {useState} from 'react';
import {RotateCw, Trash2} from 'lucide-react';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {useFormatCurrency} from '@/hooks/use-currency';
import {formatDateTime} from '@/lib/utils/dates';
import type {QueuedSale} from '@/lib/offline/sale-queue';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    failed: QueuedSale[];
    onRetry: (localId: string) => void;
    onDiscard: (localId: string) => void;
}

/** Offline sales the server refused. They are kept on this device until the
 * cashier retries or discards them, and never block other queued sales. */
export function FailedSalesDialog({open, onOpenChange, failed, onRetry, onDiscard}: Props) {
    const fmt = useFormatCurrency();
    const [pendingDiscard, setPendingDiscard] = useState<QueuedSale | null>(null);

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Sales That Could Not Be Saved</DialogTitle>
                        <DialogDescription>
                            The server refused these offline sales. Fix the cause (for example a product that was
                            deleted on another device), then retry. They stay on this device until you do.
                        </DialogDescription>
                    </DialogHeader>

                    {failed.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Nothing left to review.</p>
                    ) : (
                        <ul className="divide-y text-sm">
                            {failed.map((item) => (
                                <li key={item.localId} className="flex items-start justify-between gap-3 py-3">
                                    <div className="min-w-0">
                                        <p className="font-medium">
                                            <span className="tabular">{fmt(item.sale.totalPrice)}</span>
                                            {' · '}
                                            {item.sale.products.length} item{item.sale.products.length === 1 ? '' : 's'}
                                        </p>
                                        <p className="text-muted-foreground">{formatDateTime(item.sale.date)}</p>
                                        {item.failed && (
                                            <p className="break-words text-destructive">{item.failed.message}</p>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 gap-1">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Retry this sale"
                                            onClick={() => onRetry(item.localId)}
                                        >
                                            <RotateCw className="h-4 w-4" aria-hidden="true"/>
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label="Discard this sale"
                                            onClick={() => setPendingDiscard(item)}
                                        >
                                            <Trash2 className="h-4 w-4" aria-hidden="true"/>
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </DialogContent>
            </Dialog>

            <ConfirmDialog
                open={Boolean(pendingDiscard)}
                onOpenChange={(next) => !next && setPendingDiscard(null)}
                title="Discard this sale?"
                description="It was never saved to the database. Discarding removes it from this device for good and its stock change is not applied."
                confirmLabel="Discard Sale"
                onConfirm={() => pendingDiscard && onDiscard(pendingDiscard.localId)}
            />
        </>
    );
}
