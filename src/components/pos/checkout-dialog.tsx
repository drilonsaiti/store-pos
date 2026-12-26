'use client';

import {useRef, useState} from 'react';
import {Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {PriceTag} from '@/components/ui/price-tag';
import {useCartStore} from '@/stores/cart-store';
import {useFormatCurrency} from '@/hooks/use-currency';
import {getQuickCashAmounts} from '@/lib/utils/cash';
import {isLineOversold} from "@/lib/utils/stock";
import {Product} from "@/types/product";
import type {Customer} from '@/types/customer';
import type {PaymentMethod} from '@/types/sale';
import {CustomerPicker} from '@/components/customers/customer-picker';
import {Segmented, type Segment} from '@/components/ui/segmented';
import {parseDiscount} from '@/lib/utils/discount';
import {DiscountField} from './discount-field';
import {AlertTriangle, ChevronRight} from "lucide-react";

export interface PaymentInfo {
    method: PaymentMethod;
    /** Money off the whole sale, 0 for none. */
    discount: number;
    amountReceived?: number;
    changeDue?: number;
    /** Set when `method` is "later". */
    customer?: Customer;
}

const METHODS: Segment<PaymentMethod>[] = [
    {value: 'cash', label: 'Cash'},
    {value: 'card', label: 'Card'},
    {value: 'later', label: 'Pay later'},
];

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (payment: PaymentInfo) => void;
    isSubmitting: boolean;
    products: Product[];
}

export function CheckoutDialog({open, onOpenChange, onConfirm, isSubmitting, products}: Props) {
    const items = useCartStore((s) => s.items);
    const subtotal = useCartStore((s) => s.total());
    const totalQuantity = useCartStore((s) => s.totalQuantity());
    const fmt = useFormatCurrency();

    const oversoldItems = items.filter((item) =>
        isLineOversold({productId: item.productId, quantity: item.quantity, mode: item.mode}, products)
    );

    const [method, setMethod] = useState<PaymentMethod>('cash');
    const [cashInput, setCashInput] = useState('');
    const [discountInput, setDiscountInput] = useState('');
    const [customer, setCustomer] = useState<Customer | null>(null);
    const cashRef = useRef<HTMLInputElement>(null);

    const parsedDiscount = parseDiscount(discountInput, subtotal);
    const discount = parsedDiscount ?? 0;
    const total = Math.round((subtotal - discount) * 100) / 100;

    const received = cashInput.trim() === '' ? null : Number(cashInput);
    const hasCashEntry = method === 'cash' && received !== null && Number.isFinite(received);
    const changeDue = hasCashEntry ? Math.max(0, Math.round((received! - total) * 100) / 100) : null;
    const insufficientCash = hasCashEntry && received! < total;

    const canConfirm = parsedDiscount !== null && !insufficientCash && (method !== 'later' || customer !== null);

    const handleConfirm = () => {
        if (!canConfirm) return;

        onConfirm({
            method,
            discount,
            ...(hasCashEntry
                ? {amountReceived: Math.round(received! * 100) / 100, changeDue: changeDue ?? 0}
                : {}),
            ...(method === 'later' && customer ? {customer} : {}),
        });
    };

    const firstOversoldItem = oversoldItems[0];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                // The button bar at the bottom brings its own padding.
                className="pb-0 max-sm:pb-0 sm:pb-0"
                // On a touch screen, focusing the amount would pop the keyboard
                // up over the quick amounts, which is what cashiers tap most.
                onOpenAutoFocus={(e) => {
                    e.preventDefault();
                    if (window.matchMedia?.('(pointer: fine)').matches) cashRef.current?.focus();
                    else (e.currentTarget as HTMLElement).focus();
                }}
            >
                <DialogHeader>
                    <DialogTitle>Take payment</DialogTitle>
                </DialogHeader>

                <PriceTag
                    amount={total}
                    label="Total"
                    note={
                        discount > 0
                            ? `${fmt(discount)} off ${fmt(subtotal)}`
                            : `${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'}`
                    }
                />

                {/* Folded: the cart they come from was just on screen. */}
                <details className="group -my-1">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                        <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90" aria-hidden="true"/>
                        See what’s in this sale
                    </summary>
                    <ul className="mt-1 max-h-44 divide-y overflow-y-auto overscroll-contain text-sm">
                        {items.map((item) => (
                            <li key={item.lineId} className="flex items-baseline justify-between gap-3 py-2">
                                <span className="min-w-0 break-words">
                                    {item.name}{' '}
                                    <span className="tabular whitespace-nowrap text-muted-foreground">
                                        × {item.quantity}
                                        {item.unitLabel ? ` ${item.unitLabel}` : ''}
                                    </span>
                                </span>
                                <span className="tabular shrink-0 font-medium">
                                    {fmt(item.price * item.quantity)}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>

                {oversoldItems.length > 0 && (
                    <p className="flex items-start gap-2 rounded-md bg-warning/10 px-3 py-2 text-sm font-medium text-warning">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true"/>
                        {oversoldItems.length === 1 && firstOversoldItem
                            ? `${firstOversoldItem.name}: this is more than you have in stock.`
                            : `${oversoldItems.length} products: this is more than you have in stock.`}
                    </p>
                )}

                <div className="flex flex-col gap-3 border-t pt-3">
                    <Segmented label="Paid with" segments={METHODS} value={method} onChange={setMethod}/>

                    <DiscountField
                        subtotal={subtotal}
                        value={discountInput}
                        onChange={setDiscountInput}
                        invalid={parsedDiscount === null}
                    />

                    {method === 'cash' && (
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="cash-received">Cash received (optional)</Label>

                            <Input
                                ref={cashRef}
                                id="cash-received"
                                type="number"
                                step="0.01"
                                min="0"
                                inputMode="decimal"
                                placeholder={fmt(total)}
                                value={cashInput}
                                onChange={(e) => setCashInput(e.target.value)}
                                aria-invalid={insufficientCash}
                                className="tabular h-12 text-lg font-semibold placeholder:font-normal md:text-lg"
                            />

                            <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
                                {getQuickCashAmounts(total).map((amount) => (
                                    <Button
                                        key={amount}
                                        type="button"
                                        variant="outline"
                                        aria-pressed={received === amount}
                                        className="tabular px-1 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                                        onClick={() => setCashInput(String(amount))}
                                    >
                                        {fmt(amount)}
                                    </Button>
                                ))}
                            </div>

                            {insufficientCash && (
                                <p className="text-sm text-destructive">
                                    Amount received is less than the total.
                                </p>
                            )}
                        </div>
                    )}

                    {method === 'card' && (
                        <p className="text-sm text-muted-foreground">
                            Charge {fmt(total)} on the card terminal, then complete the sale.
                        </p>
                    )}

                    {method === 'later' && (
                        <CustomerPicker selected={customer} onSelect={setCustomer} amount={total}/>
                    )}
                </div>

                {/* Always in view, however long the window gets. */}
                <div className="sticky bottom-0 z-10 -mx-5 flex flex-col gap-3 border-t bg-card px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 sm:pb-5">
                    <div aria-live="polite" className="empty:hidden">
                        {hasCashEntry && !insufficientCash && (
                            <div className="flex items-center justify-between gap-3 rounded-md bg-secondary px-4 py-2">
                                <span className="text-sm font-semibold">Change due</span>
                                <span className="price whitespace-nowrap text-3xl font-bold">{fmt(changeDue ?? 0)}</span>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            size="lg"
                            // Phones have the × for this.
                            className="max-sm:hidden"
                            onClick={() => onOpenChange(false)}
                            disabled={isSubmitting}
                        >
                            Cancel
                        </Button>

                        <Button
                            onClick={handleConfirm}
                            disabled={isSubmitting || !canConfirm}
                            size="lg"
                            className="sm:flex-1"
                        >
                            {isSubmitting ? 'Saving sale…' : 'Complete sale'}
                        </Button>
                    </DialogFooter>
                </div>
            </DialogContent>
        </Dialog>
    );
}
