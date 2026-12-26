'use client';

import {useEffect, useRef} from 'react';
import {CartItemRow} from './cart-item';
import {useCartStore} from '@/stores/cart-store';
import type {Product} from '@/types/product';

interface Props {
    products: Product[];
}

export function Cart({products}: Props) {
    const items = useCartStore((s) => s.items);
    // Off until a cart restored from the device has been drawn, so reopening
    // the page doesn't mark every line as just added.
    const markChanges = useRef(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            markChanges.current = true;
        }, 400);
        return () => window.clearTimeout(timer);
    }, []);

    if (items.length === 0) {
        return (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                Nothing here yet. Scan a barcode, search, or tap a product.
            </p>
        );
    }

    return (
        <ul className="divide-y">
            {items.map((item) => (
                <CartItemRow key={item.lineId} item={item} products={products} markChanges={markChanges}/>
            ))}
        </ul>
    );
}
