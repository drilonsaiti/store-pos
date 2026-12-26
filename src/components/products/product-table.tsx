'use client';

import Link from 'next/link';
import {Pencil, Trash2} from 'lucide-react';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Button} from '@/components/ui/button';
import {StockBadge} from './stock-badge';
import type {Product} from '@/types/product';
import {useFormatCurrency} from '@/hooks/use-currency';

interface Props {
    products: Product[];
    /** Omit to hide the delete action (e.g. for staff who can't delete). */
    onDelete?: ((product: Product) => void) | undefined;
    /** Cost price per product. Omit to hide the column (cashiers). */
    costOf?: ((product: Product) => number | undefined) | undefined;
}

export function ProductTable({products, onDelete, costOf}: Props) {
    const fmt = useFormatCurrency();
    const costLabel = (product: Product) => {
        const cost = costOf?.(product);
        return cost === undefined ? '—' : fmt(cost);
    };

    return (
        <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="hidden lg:table-cell">Barcode</TableHead>
                        <TableHead className="text-right">Selling price</TableHead>
                        {costOf && <TableHead className="hidden text-right lg:table-cell">Purchase price</TableHead>}
                        <TableHead className="text-right">Stock</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead><span className="sr-only">Actions</span></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {products.map((product) => (
                        <TableRow key={product.id}>
                            <TableCell className="min-w-40 font-medium">
                                <Link href={`/products/${product.id}`} className="-my-2.5 inline-flex min-h-11 items-center hover:underline">
                                    {product.name}
                                </Link>
                            </TableCell>
                            <TableCell className="tabular hidden text-muted-foreground lg:table-cell">{product.barCode}</TableCell>
                            <TableCell className="tabular whitespace-nowrap text-right font-semibold">{fmt(product.price)}</TableCell>
                            {costOf && (
                                <TableCell className="tabular hidden whitespace-nowrap text-right text-muted-foreground lg:table-cell">
                                    {costLabel(product)}
                                </TableCell>
                            )}
                            <TableCell className="tabular text-right">{product.quantity}</TableCell>
                            <TableCell>
                                <StockBadge quantity={product.quantity}/>
                            </TableCell>
                            <TableCell className="py-1 text-right">
                                <div className="flex justify-end text-muted-foreground">
                                    <Button variant="ghost" size="icon" asChild aria-label={`Edit ${product.name}`}>
                                        <Link href={`/products/${product.id}/edit`}>
                                            <Pencil className="h-4 w-4"/>
                                        </Link>
                                    </Button>
                                    {onDelete && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Delete ${product.name}`}
                                            onClick={() => onDelete(product)}
                                        >
                                            <Trash2 className="h-4 w-4"/>
                                        </Button>
                                    )}
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
