'use client';

import {useCallback, useMemo, useState} from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {PackageCheck, ScanLine, Search, Undo2} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {EmptyState} from '@/components/ui/empty-state';
import {RestockQuantityDialog} from '@/components/products/restock-quantity-dialog';
import {
    useProducts,
    useBarcodeIndex,
    useIncrementProductQuantity,
} from '@/hooks/use-products';
import {useHardwareBarcodeScanner} from '@/hooks/use-hardware-barcode-scanner';
import {
    findProductByBarcode,
    findProductByNameOrBarcode,
    normalizeBarcode,
} from '@/lib/utils/barcode';
import {searchProducts} from '@/lib/utils/search';
import {playScanSuccess, playScanError} from '@/lib/utils/feedback';
import {formatTime} from '@/lib/utils/dates';
import type {Product} from '@/types/product';

const BarcodeScanner = dynamic(
    () =>
        import('@/components/scanner/barcode-scanner').then(
            (m) => m.BarcodeScanner,
        ),
    {
        ssr: false,
        loading: () => (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
                <Skeleton className="h-14 w-14 rounded-full" />
            </div>
        ),
    },
);

interface LogEntry {
    key: string;
    productId: string;
    name: string;
    added: number;
    unit: string;
    newTotal: number;
    at: string;
    undone: boolean;
}

export default function RestockPage() {
    const {data: products = []} = useProducts();
    const barcodeIndex = useBarcodeIndex();
    const incrementQuantity = useIncrementProductQuantity();

    const [inputValue, setInputValue] = useState('');
    const [scannerOpen, setScannerOpen] = useState(false);
    const [scannerMounted, setScannerMounted] = useState(false);
    const [pendingProduct, setPendingProduct] = useState<Product | null>(null);
    const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
    const [log, setLog] = useState<LogEntry[]>([]);

    const openScanner = useCallback(() => {
        setScannerMounted(true);
        setScannerOpen(true);
    }, []);

    const suggestions = useMemo(
        () => (inputValue.trim() ? searchProducts(products, inputValue, 6) : []),
        [inputValue, products],
    );

    const openForProduct = useCallback((product: Product) => {
        setPendingProduct(product);
        setNotFoundCode(null);
        setInputValue('');
    }, []);

    const handleBarcode = useCallback(
        (barcode: string) => {
            const product = findProductByBarcode(barcodeIndex, barcode);

            if (product) {
                openForProduct(product);
            } else {
                playScanError();
                setNotFoundCode(normalizeBarcode(barcode));
            }
        },
        [barcodeIndex, openForProduct],
    );

    const handleManualSubmit = useCallback(() => {
        const value = inputValue.trim();

        if (!value) return;

        const product =
            findProductByBarcode(barcodeIndex, value) ??
            findProductByNameOrBarcode(products, value);

        if (product) {
            openForProduct(product);
        } else {
            playScanError();
            setNotFoundCode(value);
        }
    }, [inputValue, barcodeIndex, products, openForProduct]);

    const anyModalOpen = scannerOpen || Boolean(pendingProduct);

    useHardwareBarcodeScanner({
        onScan: handleBarcode,
        enabled: !anyModalOpen,
    });

    const handleConfirmRestock = async (amountToAdd: number) => {
        if (!pendingProduct) return;

        const newTotal = await incrementQuantity.mutateAsync({
            id: pendingProduct.id,
            delta: amountToAdd,
        });

        playScanSuccess();

        setLog((prev) => [
            {
                key: `${pendingProduct.id}-${Date.now()}`,
                productId: pendingProduct.id,
                name: pendingProduct.name,
                added: amountToAdd,
                unit:
                    pendingProduct.saleUnit === 'weight'
                        ? pendingProduct.weightUnit ?? 'kg'
                        : 'pcs',
                newTotal,
                at: new Date().toISOString(),
                undone: false,
            },
            ...prev,
        ]);

        setPendingProduct(null);
    };

    const handleUndo = async (entry: LogEntry) => {
        await incrementQuantity.mutateAsync({
            id: entry.productId,
            delta: -entry.added,
        });

        setLog((prev) =>
            prev.map((e) =>
                e.key === entry.key ? {...e, undone: true} : e,
            ),
        );
    };

    return (
        <AppShell title="Add inventory">
            <div className="mx-auto max-w-4xl p-4 md:p-6">
                <p className="mb-4 max-w-prose text-sm text-muted-foreground">
                    Scan or search for a product and enter how much arrived. It is
                    added to the stock you already have.
                </p>

                <div className="mb-4">
                    <div className="flex gap-2">
                        <div className="relative min-w-0 flex-1">
                            <Search
                                className="pointer-events-none absolute left-3.5 top-6 z-10 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <Input
                                autoFocus
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        handleManualSubmit();
                                    }
                                }}
                                placeholder="Scan or search products…"
                                className="h-12 pl-11 text-base md:text-base"
                                aria-label="Scan or search product to restock"
                            />

                            {suggestions.length > 0 && (
                                <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg">
                                    {suggestions.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={() => openForProduct(p)}
                                            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-secondary"
                                        >
                                            <span className="min-w-0">
                                                <span className="block truncate font-medium">{p.name}</span>
                                                <span className="tabular block text-xs text-muted-foreground">{p.barCode}</span>
                                            </span>

                                            <span className="tabular shrink-0 text-muted-foreground">
                                                {p.quantity} in stock
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <Button
                            size="lg"
                            className="shrink-0 px-3.5 sm:px-5"
                            aria-label="Scan barcode with the camera"
                            onClick={openScanner}
                        >
                            <ScanLine className="h-5 w-5" />
                            <span className="hidden sm:inline">Scan</span>
                        </Button>
                    </div>
                </div>

                {notFoundCode && (
                    <div role="alert" className="mb-4 rounded-lg border border-warning/40 bg-card p-4">
                        <p className="font-semibold">No product with this barcode</p>
                        <p className="tabular mt-1 break-all text-sm text-muted-foreground">
                            {notFoundCode}
                        </p>
                        <Button asChild className="mt-3">
                            <Link href={`/products/new?barcode=${encodeURIComponent(notFoundCode)}`}>
                                Add product
                            </Link>
                        </Button>
                    </div>
                )}

                <h2 className="mb-2 font-semibold">
                    Added just now
                </h2>

                {log.length === 0 ? (
                    <EmptyState
                        className="rounded-lg border bg-card"
                        icon={PackageCheck}
                        title="Nothing added yet"
                        description="Products you restock appear here, and you can undo them."
                    />
                ) : (
                    <ul className="divide-y rounded-lg border bg-card">
                        {log.map((entry) => (
                            <li
                                key={entry.key}
                                className={`py-2.5 pl-4 pr-2 ${entry.undone ? 'text-muted-foreground' : ''}`}
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <p className={`break-words font-medium ${entry.undone ? 'line-through' : ''}`}>
                                            {entry.name}
                                        </p>

                                        <p className="tabular text-sm text-muted-foreground">
                                            {entry.undone
                                                ? 'Undone'
                                                : `${entry.newTotal} ${entry.unit} in stock now, ${formatTime(entry.at)}`}
                                        </p>
                                    </div>

                                    {!entry.undone && (
                                        <span className="tabular shrink-0 font-semibold text-success">
                                            +{entry.added} {entry.unit}
                                        </span>
                                    )}

                                    {!entry.undone && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Undo restock of ${entry.name}`}
                                            onClick={() => handleUndo(entry)}
                                        >
                                            <Undo2 className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {scannerMounted && (
                <BarcodeScanner
                    open={scannerOpen}
                    onOpenChange={setScannerOpen}
                    onDetect={(code) => {
                        handleBarcode(code);
                        setScannerOpen(false);
                    }}
                    feedback={null}
                    showSummary={false}
                />
            )}

            <RestockQuantityDialog
                key={pendingProduct?.id ?? 'none'}
                product={pendingProduct}
                onOpenChange={(open) =>
                    !open && setPendingProduct(null)
                }
                onConfirm={handleConfirmRestock}
            />
        </AppShell>
    );
}
