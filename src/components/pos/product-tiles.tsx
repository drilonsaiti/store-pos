'use client';

import {memo, useMemo, useState} from 'react';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {pickQuickProducts, readOftenSold} from '@/lib/utils/often-sold';
import {getStockStatus, type Product} from '@/types/product';

const MAX_TILES = 40;

interface Props {
    products: Product[];
    onSelect: (product: Product) => void;
}

/** Tap-to-add buttons for what this register sells most, and for goods that
 * have no barcode. */
export const ProductTiles = memo(function ProductTiles({products, onSelect}: Props) {
    const fmt = useFormatCurrency();
    const {threshold} = useLowStockThreshold();
    // Read once per visit: buttons that move while someone is tapping them
    // cause wrong items in the cart.
    const [counts] = useState(readOftenSold);
    const tiles = useMemo(() => pickQuickProducts(products, counts, MAX_TILES), [products, counts]);

    if (tiles.length === 0) return null;

    return (
        <ul className="grid grid-cols-2 gap-2 min-[480px]:grid-cols-3 md:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))]">
            {tiles.map((product) => {
                const status = getStockStatus(product.quantity, threshold);
                return (
                    <li key={product.id}>
                        <button
                            type="button"
                            // Keeps the cursor in the search box, so typing or
                            // scanning can go on right after a click.
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => onSelect(product)}
                            className="flex h-full min-h-[6.25rem] w-full flex-col justify-between gap-2 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span>
                                <span className="line-clamp-2 break-words text-sm font-medium leading-snug">{product.name}</span>
                                {status !== 'in-stock' && (
                                    <span className={`mt-0.5 block text-xs font-semibold ${status === 'low-stock' ? 'text-warning' : 'text-destructive'}`}>
                                        {status === 'low-stock' ? `${product.quantity} left` : 'Out of stock'}
                                    </span>
                                )}
                            </span>
                            <span className="price whitespace-nowrap text-xl font-bold">
                                {fmt(product.price)}
                                {product.saleUnit === 'weight' && (
                                    <span className="font-sans text-xs font-medium text-muted-foreground">
                                        {' '}/ {product.weightUnit ?? 'kg'}
                                    </span>
                                )}
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
});
