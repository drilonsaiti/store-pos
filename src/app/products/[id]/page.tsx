'use client';

import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {Pencil, Trash2} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Card, CardContent} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {StockBadge} from '@/components/products/stock-badge';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {useDeleteProduct, useProduct} from '@/hooks/use-products';
import {useCanManage} from '@/hooks/use-staff-role';
import {useProductCosts} from '@/hooks/use-product-costs';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {formatDateTime} from '@/lib/utils/dates';
import {useState} from 'react';
import {getStockStatus} from '@/types/product';

export default function ProductDetailPage() {
    const {id} = useParams<{ id: string }>();
    const router = useRouter();
    const {data: product, isLoading} = useProduct(id);
    const deleteProduct = useDeleteProduct();
    const canManage = useCanManage();
    const {canSeeCosts, costOf} = useProductCosts();
    const cost = product ? costOf(product) : undefined;
    const fmt = useFormatCurrency();
    const {threshold} = useLowStockThreshold();
    const [confirmOpen, setConfirmOpen] = useState(false);

    return (
        <AppShell title="Product">
            <div className="p-4 md:p-6">
                {isLoading && <Skeleton className="h-64 w-full max-w-xl"/>}
                {!isLoading && !product && <p className="text-muted-foreground">Product not found.</p>}
                {product && (
                    <Card className="max-w-2xl">
                        <CardContent className="p-4 sm:p-6">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0">
                                    <h2 className="break-words text-xl font-bold">{product.name}</h2>
                                    <p className="tabular text-sm text-muted-foreground">Barcode {product.barCode}</p>
                                </div>
                                <div className="flex shrink-0 gap-2">
                                    <Button asChild className="flex-1 sm:flex-none">
                                        <Link href={`/products/${product.id}/edit`}>
                                            <Pencil className="h-4 w-4"/>
                                            Edit
                                        </Link>
                                    </Button>
                                    {canManage && (
                                        <Button variant="outline" className="flex-1 text-destructive sm:flex-none"
                                                onClick={() => setConfirmOpen(true)}>
                                            <Trash2 className="h-4 w-4"/>
                                            Delete
                                        </Button>
                                    )}
                                </div>
                            </div>
                            <dl className="mt-5 divide-y border-t">
                                <Fact label={product.saleUnit === 'weight' ? `Selling price per ${product.weightUnit ?? 'kg'}` : 'Selling price'}>
                                    {fmt(product.price)}
                                </Fact>
                                {product.packageOption && (
                                    <Fact label={`Package of ${product.packageOption.piecesPerPackage}`}>
                                        {fmt(product.packageOption.packagePrice)}
                                    </Fact>
                                )}
                                {canSeeCosts && <Fact label="Purchase price">{cost === undefined ? '—' : fmt(cost)}</Fact>}
                                <Fact label="In stock">
                                    {getStockStatus(product.quantity, threshold) !== 'in-stock' && (
                                        <span className="mr-3"><StockBadge quantity={product.quantity}/></span>
                                    )}
                                    {product.quantity}
                                    {product.saleUnit === 'weight' && ` ${product.weightUnit ?? 'kg'}`}
                                </Fact>
                                {product.updatedAt && <Fact label="Last updated">{formatDateTime(product.updatedAt)}</Fact>}
                            </dl>
                        </CardContent>
                    </Card>
                )}
            </div>
            <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Delete product?"
                description={`${product?.name ?? 'This product'} will be permanently removed.`}
                confirmLabel="Delete"
                onConfirm={() => {
                    if (!product) return;
                    deleteProduct.mutate(product.id);
                    router.push('/products');
                }}
            />
        </AppShell>
    );
}

function Fact({label, children}: {label: string; children: React.ReactNode}) {
    return (
        <div className="flex items-baseline justify-between gap-4 py-3">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="tabular text-right font-semibold">{children}</dd>
        </div>
    );
}
