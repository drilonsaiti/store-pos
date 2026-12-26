'use client';

import {useMemo, useState} from 'react';
import {Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Badge} from '@/components/ui/badge';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useProducts} from '@/hooks/use-products';
import {useRefundSale} from '@/hooks/use-sales';
import {getRefundAmount, getRefundedQuantity} from '@/lib/utils/refund';
import {computeStockDeltas} from '@/lib/utils/stock';
import {useOnlineStatus} from '@/hooks/use-online-status';
import type {Sale} from '@/types/sale';

interface Props {
    sale: Sale;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

function lineKey(idProduct: string, mode: string | undefined) {
    return `${idProduct}::${mode ?? 'piece'}`;
}

export function RefundDialog({sale, open, onOpenChange}: Props) {
    const fmt = useFormatCurrency();
    const {data: products = []} = useProducts();
    const refundSale = useRefundSale();
    const isOnline = useOnlineStatus();
    const [qtyByLine, setQtyByLine] = useState<Record<string, string>>({});
    const [reason, setReason] = useState('');

    const lines = useMemo(
        () =>
            sale.products.map((line) => {
                const key = lineKey(line.idProduct, line.mode);
                const alreadyRefunded = getRefundedQuantity(sale, line.idProduct, line.mode);
                const max = Math.max(0, line.quantity - alreadyRefunded);
                return {line, key, max};
            }),
        [sale]
    );

    const requested = lines.map(({line, key, max}) => {
        const quantity = Number(qtyByLine[key] ?? 0) || 0;
        return {line, quantity, valid: quantity >= 0 && quantity <= max + 1e-9};
    });
    const chosen = requested.filter((r) => r.valid && r.quantity > 0);
    // One bad quantity blocks the refund. Skipping just that line would give
    // back money for goods that aren't on the refund.
    const hasInvalid = requested.some((r) => !r.valid);

    const refundAmount = getRefundAmount(
        sale,
        chosen.map(({line, quantity}) => ({
            idProduct: line.idProduct,
            ...(line.mode ? {mode: line.mode} : {}),
            price: line.price,
            quantity,
        }))
    );

    const hasAnyRefund = chosen.length > 0 && !hasInvalid;

    const reset = () => {
        setQtyByLine({});
        setReason('');
    };

    const handleConfirm = async () => {
        const refundLines = chosen.map(({line, quantity}) => ({
            idProduct: line.idProduct,
            name: line.name,
            quantity,
            price: line.price,
            ...(line.mode ? {mode: line.mode} : {}),
            ...(line.unitLabel ? {unitLabel: line.unitLabel} : {}),
            ...(line.piecesPerPackage ? {piecesPerPackage: line.piecesPerPackage} : {}),
        }));

        // Lines referencing a since-deleted product are skipped inside
        // computeStockDeltas — the refund itself is still recorded, it just
        // can't restock a product that no longer exists.
        const stockDeltas = computeStockDeltas(refundLines, products, 1);

        try {
            await refundSale.mutateAsync({
                saleId: sale.id,
                refund: {
                    date: new Date().toISOString(),
                    lines: refundLines,
                    amount: refundAmount,
                    ...(reason.trim() ? {reason: reason.trim()} : {}),
                },
                stockDeltas,
            });
        } catch {
            return; // The hook already told the user; keep the dialog open.
        }
        reset();
        onOpenChange(false);
    };

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) reset();
                onOpenChange(next);
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Refund sale #{sale.id.slice(-6).toUpperCase()}</DialogTitle>
                </DialogHeader>

                <div className="flex flex-col gap-3">
                    {lines.map(({line, key, max}) => (
                        <div key={key} className="flex items-center gap-3">
                            <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-medium">{line.name}</p>
                                <p className="tabular text-sm text-muted-foreground">
                                    Sold {line.quantity}
                                    {line.unitLabel ? ` ${line.unitLabel}` : ''} × {fmt(line.price)}
                                </p>
                            </div>
                            {max === 0 ? (
                                <Badge variant="secondary">Fully refunded</Badge>
                            ) : (
                                <Input
                                    type="number"
                                    min={0}
                                    max={max}
                                    step={line.mode === 'weight' ? 0.01 : 1}
                                    placeholder="0"
                                    className="tabular w-24 text-center"
                                    value={qtyByLine[key] ?? ''}
                                    onChange={(e) => setQtyByLine((prev) => ({...prev, [key]: e.target.value}))}
                                    aria-label={`Quantity to refund for ${line.name}`}
                                    aria-invalid={Number(qtyByLine[key] ?? 0) > max + 1e-9 || Number(qtyByLine[key] ?? 0) < 0}
                                />
                            )}
                        </div>
                    ))}
                </div>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="refund-reason">Reason (optional)</Label>
                    <Input id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)}/>
                </div>

                {hasInvalid && (
                    <p className="text-sm text-destructive" role="alert">
                        A quantity is more than what is left to refund.
                    </p>
                )}

                <div className="flex items-baseline justify-between border-t pt-3 font-semibold">
                    <span>Refund total</span>
                    <span className="price text-2xl font-bold">{fmt(refundAmount)}</span>
                </div>

                {(sale.paymentMethod || sale.discount) && (
                    <p className="text-sm text-muted-foreground">
                        {sale.paymentMethod === 'later' && `This comes off ${sale.customerName ?? 'the customer'}’s balance. No money is given back. `}
                        {sale.paymentMethod === 'card' && 'This sale was paid by card, so refund it on the card terminal. '}
                        {sale.discount ? 'The discount on this sale is taken into account.' : ''}
                    </p>
                )}

                {!isOnline && (
                    <p className="text-sm text-warning" role="status">
                        Refunds need a connection, so the store can check what was already refunded.
                    </p>
                )}

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>
                        Cancel
                    </Button>
                    <Button variant="destructive" disabled={!hasAnyRefund || refundSale.isPending || !isOnline}
                            onClick={handleConfirm}>
                        {refundSale.isPending ? 'Processing…' : 'Confirm refund'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
