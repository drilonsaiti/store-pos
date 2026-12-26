'use client';

import {memo, type RefObject, useEffect, useRef, useState} from 'react';
import {AlertTriangle, Minus, Plus, X} from 'lucide-react';
import type {CartItem as CartItemType} from '@/types/cart';
import type {Product} from '@/types/product';
import {calculateLineTotal} from '@/lib/utils/currency';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useCartStore} from '@/stores/cart-store';
import {getAvailableQuantity, isLineOversold} from '@/lib/utils/stock';

interface Props {
    item: CartItemType;
    products: Product[];
    /** Set once new and increased lines should be pointed out. */
    markChanges?: RefObject<boolean>;
}

const STEP_BUTTON =
    'flex h-11 w-11 items-center max-[359px]:w-9 justify-center text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring md:h-10 md:w-10';

interface QuantityInputProps {
    label: string;
    quantity: number;
    isWeight: boolean;
    onChange: (quantity: number) => void;
}

/** Keeps what is being typed apart from the quantity in the cart. An empty box
 * or a "0" on the way to "0.5" would otherwise remove the line. */
function QuantityInput({label, quantity, isWeight, onChange}: QuantityInputProps) {
    const [draft, setDraft] = useState<string | null>(null);

    return (
        <input
            type="number"
            inputMode={isWeight ? 'decimal' : 'numeric'}
            step={isWeight ? 0.01 : 1}
            min={0}
            value={draft ?? quantity}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
                setDraft(e.target.value);
                const next = Number(e.target.value);
                if (Number.isFinite(next) && (isWeight ? next > 0 : next >= 1)) onChange(next);
            }}
            onBlur={() => setDraft(null)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="tabular h-11 w-14 border-x bg-card text-center text-base font-semibold [appearance:textfield] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-[359px]:w-12 md:h-10 md:max-lg:w-12 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            aria-label={label}
        />
    );
}

export const CartItemRow = memo(function CartItemRow({item, products, markChanges}: Props) {
    const incrementItem = useCartStore((s) => s.incrementItem);
    const decrementItem = useCartStore((s) => s.decrementItem);
    const setQuantity = useCartStore((s) => s.setQuantity);
    const removeItem = useCartStore((s) => s.removeItem);
    const fmt = useFormatCurrency();
    const isWeight = item.mode === 'weight';

    const available = getAvailableQuantity(item.productId, products);
    const missing = available === null;
    const oversold = !missing && isLineOversold(
        {productId: item.productId, quantity: item.quantity, mode: item.mode},
        products
    );

    // After a scan or a tap, bring the line into view and light it up briefly,
    // so the cashier sees what was added without reading the whole list.
    const rowRef = useRef<HTMLLIElement>(null);
    const previousQuantity = useRef(0);
    useEffect(() => {
        const row = rowRef.current;
        const increased = item.quantity > previousQuantity.current;
        previousQuantity.current = item.quantity;
        // Changes made on the line itself need no pointer to it.
        if (!row || !increased || !markChanges?.current || row.contains(document.activeElement)) return;

        row.scrollIntoView?.({block: 'nearest'});
        if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
            row.animate?.([{backgroundColor: 'hsl(var(--accent))'}, {backgroundColor: 'transparent'}], {
                duration: 900,
                easing: 'ease-out',
            });
        }
    }, [item.quantity, markChanges]);

    return (
        <li ref={rowRef} className="scroll-mb-40 scroll-mt-20 px-4 py-3 md:scroll-my-2">
            <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 break-words text-sm font-semibold">{item.name}</p>
                <p className="price shrink-0 whitespace-nowrap text-lg font-bold leading-snug">
                    {fmt(calculateLineTotal(item.price, item.quantity))}
                </p>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2">
                <div className="min-w-0 text-sm text-muted-foreground">
                    <p className="tabular">
                        {fmt(item.price)}{' '}
                        <span className="whitespace-nowrap">
                            {isWeight ? `per ${item.unitLabel ?? 'kg'}` : item.mode === 'package' ? 'per package' : 'each'}
                        </span>
                    </p>
                    {missing && (
                        <p className="mt-0.5 flex items-center gap-1.5 font-medium text-destructive">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true"/>
                            No longer in the catalog
                        </p>
                    )}
                    {!missing && oversold && (
                        <p className="mt-0.5 flex items-center gap-1.5 font-medium text-warning">
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true"/>
                            Only {available} in stock
                        </p>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                    <div className="flex items-center overflow-hidden rounded-md border">
                        <button
                            type="button"
                            className={STEP_BUTTON}
                            aria-label={`Decrease quantity of ${item.name}`}
                            onClick={() => decrementItem(item.lineId)}
                        >
                            <Minus className="h-4 w-4"/>
                        </button>
                        <QuantityInput
                            label={`Quantity of ${item.name}`}
                            quantity={item.quantity}
                            isWeight={isWeight}
                            onChange={(quantity) => setQuantity(item.lineId, quantity)}
                        />
                        <button
                            type="button"
                            className={STEP_BUTTON}
                            aria-label={`Increase quantity of ${item.name}`}
                            onClick={() => incrementItem(item.lineId)}
                        >
                            <Plus className="h-4 w-4"/>
                        </button>
                    </div>
                    <button
                        type="button"
                        className="-mr-2 flex h-11 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-10"
                        aria-label={`Remove ${item.name} from cart`}
                        onClick={() => removeItem(item.lineId)}
                    >
                        <X className="h-4 w-4"/>
                    </button>
                </div>
            </div>
        </li>
    );
});
