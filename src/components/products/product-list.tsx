'use client';

import Link from 'next/link';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {getStockStatus, type Product} from '@/types/product';
import {StockBadge} from './stock-badge';

/** Products on a phone. Each row opens the product, where it can be edited or
 * deleted. */
export function ProductList({products}: {products: Product[]}) {
    const fmt = useFormatCurrency();
    const {threshold} = useLowStockThreshold();

    return (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card md:hidden">
            {products.map((product) => {
                const unit = product.saleUnit === 'weight' ? (product.weightUnit ?? 'kg') : undefined;
                return (
                    <li key={product.id}>
                        <Link
                            href={`/products/${product.id}`}
                            className="flex min-h-[4.25rem] items-center justify-between gap-3 px-4 py-2.5 active:bg-secondary"
                        >
                            <span className="min-w-0">
                                <span className="block break-words font-medium leading-snug">{product.name}</span>
                                <span className="tabular block text-sm text-muted-foreground">{product.barCode}</span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-0.5">
                                <span className="tabular whitespace-nowrap font-semibold">
                                    {fmt(product.price)}
                                    {unit && <span className="font-normal text-muted-foreground"> / {unit}</span>}
                                </span>
                                {getStockStatus(product.quantity, threshold) === 'in-stock' ? (
                                    <span className="tabular text-sm text-muted-foreground">
                                        {product.quantity}{unit ? ` ${unit}` : ''} in stock
                                    </span>
                                ) : (
                                    <span className="tabular flex items-center gap-2 text-sm text-muted-foreground">
                                        {product.quantity !== 0 && `${product.quantity}${unit ? ` ${unit}` : ''}`}
                                        <StockBadge quantity={product.quantity}/>
                                    </span>
                                )}
                            </span>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
