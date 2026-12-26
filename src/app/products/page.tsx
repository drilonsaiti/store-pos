'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {ArrowDownUp, ClipboardList, Download, Package, PackagePlus, Plus, ScanLine, Upload} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {ProductSearch} from '@/components/products/product-search';
import {ProductTable} from '@/components/products/product-table';
import {ProductList} from '@/components/products/product-list';
import {ImportProductsDialog} from '@/components/products/import-products-dialog';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {EmptyState} from '@/components/ui/empty-state';
import {Skeleton} from '@/components/ui/skeleton';
import {Button} from '@/components/ui/button';
import {Segmented, type Segment} from '@/components/ui/segmented';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {useDeleteProduct, useProducts} from '@/hooks/use-products';
import {useCanManage} from '@/hooks/use-staff-role';
import {useProductCosts} from '@/hooks/use-product-costs';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {useDebouncedValue} from '@/hooks/use-debounced-value';
import {useInfiniteList} from '@/hooks/use-infinite-list';
import {getStockStatus, type Product, type StockStatus} from '@/types/product';
import {searchProducts} from '@/lib/utils/search';
import {downloadCsv, productsToCsv} from '@/lib/utils/csv';

type Filter = 'all' | StockStatus;

const FILTERS: Segment<Filter>[] = [
    {value: 'all', label: 'All'},
    {value: 'in-stock', label: 'In stock'},
    {value: 'low-stock', label: 'Low stock', short: 'Low'},
    {value: 'out-of-stock', label: 'Out of stock', short: 'Out'},
];

// Camera scanner is code-split — only fetched if the "Scan" button is used.
const BarcodeScanner = dynamic(
    () => import('@/components/scanner/barcode-scanner').then((m) => m.BarcodeScanner),
    {ssr: false}
);

export default function ProductsPage() {
    const {data: products, isLoading, isError} = useProducts();
    const deleteProduct = useDeleteProduct();
    const canManage = useCanManage();
    const {canSeeCosts, costOf} = useProductCosts();
    const visibleCostOf = canSeeCosts ? costOf : undefined;
    const {threshold} = useLowStockThreshold();
    const [queryInput, setQueryInput] = useState('');
    const query = useDebouncedValue(queryInput, 200);
    const [filter, setFilter] = useState<Filter>('all');
    const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
    const [importOpen, setImportOpen] = useState(false);
    const [scannerOpen, setScannerOpen] = useState(false);

    const counts = useMemo(() => {
        const result: Record<Filter, number> = {all: 0, 'in-stock': 0, 'low-stock': 0, 'out-of-stock': 0};
        for (const p of products ?? []) {
            result.all++;
            result[getStockStatus(p.quantity, threshold)]++;
        }
        return result;
    }, [products, threshold]);

    const filtered = useMemo(() => {
        if (!products) return [];
        const inFilter =
            filter === 'all' ? products : products.filter((p) => getStockStatus(p.quantity, threshold) === filter);
        return searchProducts(inFilter, query);
    }, [products, query, filter, threshold]);

    const {visible, hasMore, loadMore, sentinelRef} = useInfiniteList(filtered, 20);

    return (
        <AppShell title="Products">
            <div className="p-4 md:p-6">
                <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
                    <div className="flex min-w-0 flex-1 gap-2 lg:max-w-xl">
                        <ProductSearch value={queryInput} onChange={setQueryInput}/>
                        <Button
                            variant="outline"
                            size="icon"
                            className="shrink-0"
                            aria-label="Search by scanning a barcode"
                            onClick={() => setScannerOpen(true)}
                        >
                            <ScanLine className="h-5 w-5"/>
                        </Button>
                    </div>
                    <div className="flex gap-2 lg:ml-auto">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="order-last px-3 lg:order-none lg:px-4" aria-label="Import or export">
                                    <ArrowDownUp className="h-4 w-4"/>
                                    <span className="hidden sm:inline">Import or export</span>
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setImportOpen(true)}>
                                    <Upload className="h-4 w-4 text-muted-foreground"/>
                                    Import from CSV
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => downloadCsv('products.csv', productsToCsv(filtered, visibleCostOf))}
                                    disabled={filtered.length === 0}
                                >
                                    <Download className="h-4 w-4 text-muted-foreground"/>
                                    {filtered.length === products?.length
                                        ? 'Export all as CSV'
                                        : `Export these ${filtered.length} as CSV`}
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button variant="outline" asChild className="min-w-0 flex-1 px-2 sm:flex-none sm:px-4">
                            <Link href="/products/restock">
                                <PackagePlus className="h-4 w-4 max-[379px]:hidden"/>
                                Add inventory
                            </Link>
                        </Button>
                        <Button asChild className="min-w-0 flex-1 px-2 sm:flex-none sm:px-4">
                            <Link href="/products/new">
                                <Plus className="h-4 w-4 max-[379px]:hidden"/>
                                Add product
                            </Link>
                        </Button>
                    </div>
                </div>

                <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <Segmented
                        label="Stock"
                        className="w-full sm:w-fit"
                        segments={FILTERS.map((f) => ({...f, count: counts[f.value]}))}
                        value={filter}
                        onChange={setFilter}
                    />
                    <Button asChild variant="ghost" className="-ml-2 px-2 text-primary sm:ml-0">
                        <Link href="/products/order">
                            <ClipboardList className="h-4 w-4"/>
                            What to order
                        </Link>
                    </Button>
                </div>

                {isLoading && (
                    <div className="flex flex-col gap-3">
                        {Array.from({length: 6}).map((_, i) => (
                            <Skeleton key={i} className="h-16 w-full"/>
                        ))}
                    </div>
                )}

                {isError && (
                    <EmptyState
                        icon={Package}
                        title="Could not load products"
                        description="Check your connection and try refreshing the page."
                    />
                )}

                {!isLoading && !isError && products && products.length === 0 && (
                    <EmptyState
                        icon={Package}
                        title="No products yet"
                        description="Add your first product to start managing inventory."
                        action={
                            <Button asChild>
                                <Link href="/products/new">Add product</Link>
                            </Button>
                        }
                    />
                )}

                {!isLoading && !isError && products && products.length > 0 && filtered.length === 0 && (
                    <EmptyState icon={Package} title="No matches" description="Try a different search term or filter."/>
                )}

                {visible.length > 0 && (
                    <>
                        <ProductTable products={visible} costOf={visibleCostOf}
                                      onDelete={canManage ? setPendingDelete : undefined}/>
                        <ProductList products={visible}/>

                        <div ref={sentinelRef} className="h-1"/>
                        {hasMore && (
                            <div className="mt-4 flex justify-center">
                                <Button variant="outline" onClick={loadMore}>
                                    Load more ({filtered.length - visible.length} remaining)
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <ConfirmDialog
                open={Boolean(pendingDelete)}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title="Delete product?"
                description={`${pendingDelete?.name ?? 'This product'} will be permanently removed.`}
                confirmLabel="Delete"
                onConfirm={() => pendingDelete && deleteProduct.mutate(pendingDelete.id)}
            />
            <ImportProductsDialog open={importOpen} onOpenChange={setImportOpen}/>
            {scannerOpen && (
                <BarcodeScanner
                    open={scannerOpen}
                    onOpenChange={setScannerOpen}
                    onDetect={(code) => {
                        setQueryInput(code);
                        setScannerOpen(false);
                    }}
                    feedback={null}
                    showSummary={false}
                />
            )}
        </AppShell>
    );
}
