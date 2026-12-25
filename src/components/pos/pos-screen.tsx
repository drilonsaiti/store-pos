'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import dynamic from 'next/dynamic';
import {PauseCircle, PlayCircle, ScanLine} from 'lucide-react';
import {Card} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {Badge} from '@/components/ui/badge';
import {Cart} from './cart';
import {CheckoutDialog} from './checkout-dialog';
import {BarcodeNotFound} from './barcode-not-found';
import {QuickAddProductDialog} from './quick-add-product-dialog';
import {AddSpecialItemDialog} from './add-special-item-dialog';
import {HoldSaleDialog} from './hold-sale-dialog';
import {HeldSalesListDialog} from './held-sales-list-dialog';
import type {ScanFeedback} from '@/components/scanner/barcode-scanner';
import {useBarcodeIndex, useProducts} from '@/hooks/use-products';
import {useCreateSale} from '@/hooks/use-sales';
import {useOnlineStatus} from '@/hooks/use-online-status';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useCurrentEmployee} from '@/hooks/use-current-employee';
import {useHeldSales} from '@/hooks/use-held-sales';
import {dequeueSaleBySaleId, enqueueSale} from '@/lib/offline/sale-queue';
import {newSaleId} from '@/lib/firebase/sales';
import {useCartStore} from '@/stores/cart-store';
import {useHardwareBarcodeScanner} from '@/hooks/use-hardware-barcode-scanner';
import {
    findProductByBarcode,
    findProductByNameOrBarcode,
    normalizeBarcode,
} from '@/lib/utils/barcode';
import {computeStockDeltas} from '@/lib/utils/stock';
import {matchesSearchQuery} from '@/lib/utils/search';
import {playScanError, playScanSuccess} from '@/lib/utils/feedback';
import {formatDateTime} from '@/lib/utils/dates';
import type {Product} from '@/types/product';
import type {HeldSale} from '@/types/held-sale';
import {toast} from 'sonner';

// Camera scanner is code-split and only fetched once the user actually taps
// "Scan barcode" — most transactions may never need it (manual search /
// hardware scanner also add to cart), so it shouldn't cost every POS load.
const BarcodeScanner = dynamic(
    () =>
        import('@/components/scanner/barcode-scanner').then(
            (m) => m.BarcodeScanner
        ),
    {
        ssr: false,
        loading: () => (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
                <Skeleton className="h-14 w-14 rounded-full"/>
            </div>
        ),
    }
);

/** How long to wait for the server to confirm a sale before keeping a copy on
 * the device and letting the cashier move on. */
const SALE_CONFIRM_TIMEOUT_MS = 8_000;

export function PosScreen() {
    const {data: products = []} = useProducts();
    const barcodeIndex = useBarcodeIndex();
    const {
        items,
        addProduct,
        addLine,
        loadItems,
        clear,
        total,
        totalQuantity,
    } = useCartStore();
    const createSale = useCreateSale();
    const isOnline = useOnlineStatus();
    const fmt = useFormatCurrency();
    const {employee: currentEmployee} = useCurrentEmployee();
    const {heldSales, hold, remove: removeHeld} = useHeldSales();

    const [holdSuggestedLabel, setHoldSuggestedLabel] = useState('');

    const [inputValue, setInputValue] = useState('');
    const [scannerOpen, setScannerOpen] = useState(false);
    const [scannerMounted, setScannerMounted] = useState(false);

    const openScanner = useCallback(() => {
        setScannerMounted(true);
        setScannerOpen(true);
    }, []);

    const [checkoutOpen, setCheckoutOpen] = useState(false);
    const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
    const [quickAddOpen, setQuickAddOpen] = useState(false);
    const [specialProduct, setSpecialProduct] = useState<Product | null>(null);
    const [scanFeedback, setScanFeedback] =
        useState<ScanFeedback | null>(null);
    const [lastScannedId, setLastScannedId] = useState<string | null>(null);
    const [holdDialogOpen, setHoldDialogOpen] = useState(false);
    const [heldListOpen, setHeldListOpen] = useState(false);

    // Restore a cart left open by a reload (see CART_STORAGE_KEY).
    useEffect(() => {
        void useCartStore.persist.rehydrate();
    }, []);

    const searchRef = useRef<HTMLInputElement>(null);

    /** Puts the cursor back in the search box after an action — on devices
     * with a mouse/keyboard only. On phones and tablets that would pop the
     * on-screen keyboard up over the cart after every sale. */
    const focusSearchOnDesktop = useCallback(() => {
        if (window.matchMedia?.('(pointer: fine)').matches) {
            searchRef.current?.focus();
        }
    }, []);

    useEffect(() => {
        focusSearchOnDesktop();
    }, [focusSearchOnDesktop]);

    const [activeIndex, setActiveIndex] = useState(-1);
    const [suggestionsOpen, setSuggestionsOpen] = useState(false);
    const feedbackTimeoutRef =
        useRef<ReturnType<typeof setTimeout> | null>(null);

    const suggestions = useMemo(() => {
        const q = inputValue.trim();

        if (!q) return [];

        return products
            .filter(
                (p) =>
                    matchesSearchQuery(p.name, q) ||
                    normalizeBarcode(p.barCode).includes(normalizeBarcode(q))
            )
            .slice(0, 6);
    }, [inputValue, products]);

    const showSuggestions = suggestionsOpen && suggestions.length > 0;
    const activeSuggestion = activeIndex < suggestions.length ? activeIndex : -1;

    const addToCart = useCallback(
        (product: Product) => {
            addProduct(product);
            playScanSuccess();
            setNotFoundCode(null);
            setInputValue('');
        },
        [addProduct]
    );

    /** Central "a product was picked" entry point. Plain pieces add instantly;
     * weight- or package-configured products open a picker first. */
    const handleProductSelected = useCallback(
        (product: Product) => {
            if (product.saleUnit === 'weight' || product.packageOption) {
                setSpecialProduct(product);
                setInputValue('');
                setNotFoundCode(null);
                return;
            }

            addToCart(product);
        },
        [addToCart]
    );

    const handleBarcode = useCallback(
        (barcode: string) => {
            const product = findProductByBarcode(barcodeIndex, barcode);

            if (product) {
                handleProductSelected(product);
            } else {
                playScanError();
                setNotFoundCode(normalizeBarcode(barcode));
            }
        },
        [barcodeIndex, handleProductSelected]
    );

    const handleManualSubmit = useCallback(() => {
        const value = inputValue.trim();

        if (!value) return;

        const product =
            findProductByBarcode(barcodeIndex, value) ??
            findProductByNameOrBarcode(products, value);

        if (product) {
            handleProductSelected(product);
        } else {
            playScanError();
            setNotFoundCode(value);
        }
    }, [inputValue, barcodeIndex, products, handleProductSelected]);

    const showScanFeedback = useCallback((fb: ScanFeedback) => {
        if (feedbackTimeoutRef.current) {
            clearTimeout(feedbackTimeoutRef.current);
        }

        setScanFeedback(fb);

        feedbackTimeoutRef.current = setTimeout(
            () => setScanFeedback(null),
            1600
        );
    }, []);

    const closeScanner = useCallback(() => {
        if (feedbackTimeoutRef.current) {
            clearTimeout(feedbackTimeoutRef.current);
            feedbackTimeoutRef.current = null;
        }

        setScanFeedback(null);
        setScannerOpen(false);
    }, []);

    const handleCameraDetect = useCallback(
        (barcode: string) => {
            const product = findProductByBarcode(barcodeIndex, barcode);

            if (product) {
                if (
                    product.saleUnit === 'weight' ||
                    product.packageOption
                ) {
                    closeScanner();
                    setSpecialProduct(product);
                    return;
                }

                addProduct(product);
                playScanSuccess();
                setLastScannedId(product.id);
                showScanFeedback({
                    type: 'success',
                    message: `${product.name} added`,
                });
            } else {
                playScanError();

                const code = normalizeBarcode(barcode);
                setNotFoundCode(code);

                showScanFeedback({
                    type: 'error',
                    message: `Not found: ${code}`,
                });
            }
        },
        [barcodeIndex, addProduct, showScanFeedback, closeScanner]
    );

    useEffect(
        () => () => {
            if (feedbackTimeoutRef.current) {
                clearTimeout(feedbackTimeoutRef.current);
            }
        },
        []
    );

    const anyModalOpen =
        scannerOpen ||
        checkoutOpen ||
        quickAddOpen ||
        Boolean(specialProduct) ||
        holdDialogOpen ||
        heldListOpen;

    useHardwareBarcodeScanner({
        onScan: handleBarcode,
        enabled: !anyModalOpen,
    });

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isTyping =
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA');

            if (
                (e.metaKey || e.ctrlKey) &&
                e.key.toLowerCase() === 'k'
            ) {
                e.preventDefault();
                searchRef.current?.focus();
                return;
            }

            if (e.key === 'F4' && !scannerOpen) {
                e.preventDefault();
                openScanner();
                return;
            }

            if (
                (e.metaKey || e.ctrlKey) &&
                e.key === 'Enter' &&
                !isTyping &&
                items.length > 0
            ) {
                e.preventDefault();
                setCheckoutOpen(true);
            }
        };

        document.addEventListener('keydown', onKeyDown);

        return () =>
            document.removeEventListener('keydown', onKeyDown);
    }, [scannerOpen, items.length, openScanner]);

    const [isCheckingOut, setIsCheckingOut] = useState(false);

    const handleConfirmSale = async (payment: {
        amountReceived?: number;
        changeDue?: number;
    }) => {
        const sale = {
            date: new Date().toISOString(),
            totalPrice: total(),
            totalQuantity: totalQuantity(),
            ...(currentEmployee?.id
                ? {employeeId: currentEmployee.id}
                : {}),
            ...(currentEmployee?.name
                ? {employeeName: currentEmployee.name}
                : {}),
            ...(payment.amountReceived !== undefined
                ? {amountReceived: payment.amountReceived}
                : {}),
            ...(payment.changeDue !== undefined
                ? {changeDue: payment.changeDue}
                : {}),
            products: items.map((item) => ({
                idProduct: item.productId,
                name: item.name,
                barCode: item.barcode,
                price: item.price,
                purchasePrice: item.purchasePrice,
                quantity: item.quantity,
                date: new Date().toISOString(),
                mode: item.mode,
                ...(item.unitLabel
                    ? {unitLabel: item.unitLabel}
                    : {}),
                ...(item.piecesPerPackage
                    ? {piecesPerPackage: item.piecesPerPackage}
                    : {}),
            })),
        };

        const stockDeltas = computeStockDeltas(
            items.map((item) => ({
                idProduct: item.productId,
                quantity: item.quantity,
                mode: item.mode,
                ...(item.piecesPerPackage ? {piecesPerPackage: item.piecesPerPackage} : {}),
            })),
            products,
            -1
        );

        setIsCheckingOut(true);

        let shouldResetCart = true;

        // One database key for this sale, generated up front, so the online
        // attempt and any offline retry write the same record instead of two.
        let saleId: string | undefined;
        try {
            saleId = newSaleId();
        } catch {
            saleId = undefined;
        }

        /** Returns false (and tells the cashier) if even local storage fails,
         * e.g. the browser's storage quota is full — the cart is then kept. */
        const saveOnDevice = (): boolean => {
            try {
                enqueueSale(sale, stockDeltas, saleId);
                return true;
            } catch (storageError) {
                console.error('Could not queue sale locally', storageError);
                toast.error('Could not save the sale — not online, and this device refused to store it.', {
                    description: 'The cart was kept. Check the connection and try again.',
                });
                return false;
            }
        };

        try {
            if (!isOnline) {
                if (saveOnDevice()) {
                    toast.info('Saved offline — will sync automatically once back online');
                } else {
                    shouldResetCart = false;
                }
            } else {
                const write = createSale.mutateAsync({sale, stockDeltas, saleId});
                const outcome = await Promise.race([
                    write.then((created) => ({kind: 'saved' as const, created})),
                    new Promise<{ kind: 'timeout' }>((resolve) =>
                        setTimeout(() => resolve({kind: 'timeout'}), SALE_CONFIRM_TIMEOUT_MS)
                    ),
                ]);

                if (outcome.kind === 'saved') {
                    toast.success('Sale completed', {
                        action: {
                            label: 'Print receipt',
                            onClick: () => window.open(`/print/receipt/${outcome.created.id}`, '_blank'),
                        },
                    });
                } else if (saleId && saveOnDevice()) {
                    // The server hasn't confirmed yet — the connection is
                    // probably dead even though the browser says it's up. The
                    // SDK keeps trying the original write; keep a copy on the
                    // device too (same key, so it can't be written twice), and
                    // drop that copy as soon as the original lands.
                    const queuedSaleId = saleId;
                    write.then(() => dequeueSaleBySaleId(queuedSaleId)).catch(() => {});
                    toast.info('Connection is slow — sale saved on this device and will sync automatically');
                } else {
                    // No stable key (or nowhere to store it): wait for the
                    // write rather than risk recording the sale twice.
                    toast.info('Still saving — waiting for the connection…');
                    const created = await write;
                    toast.success('Sale completed', {
                        action: {
                            label: 'Print receipt',
                            onClick: () => window.open(`/print/receipt/${created.id}`, '_blank'),
                        },
                    });
                }
            }
        } catch (error) {
            console.error('Sale failed', error);

            const code = (error as { code?: string })?.code;
            const wasRejected = code === 'PERMISSION_DENIED';

            if (wasRejected) {
                // The server refused the write outright (e.g. a product in
                // the cart was deleted on another device, or this account is
                // no longer on the staff list). Retrying later would fail the
                // same way, so keep the cart for the cashier to fix instead.
                shouldResetCart = false;
                toast.error(
                    'Sale was refused by the server — check the items in this cart, then try again.',
                    {description: error instanceof Error ? error.message : undefined}
                );
            } else if (saveOnDevice()) {
                // Genuine connectivity failure — safe to queue for automatic retry.
                toast.error('Could not save sale online — queued to retry automatically', {
                    description: error instanceof Error ? error.message : undefined,
                });
            } else {
                shouldResetCart = false;
            }
        } finally {
            setIsCheckingOut(false);
        }

        if (shouldResetCart) {
            clear();
            setLastScannedId(null);
            setCheckoutOpen(false);
        }

        focusSearchOnDesktop();
    };


    const handleHoldSale = (label: string) => {
        hold(items, label);
        clear();
        setLastScannedId(null);

        toast.success('Sale held', {
            description: label,
        });

        focusSearchOnDesktop();
    };

    const handleResumeHeld = (saved: HeldSale) => {
        if (items.length > 0) {
            // Park the current cart too rather than silently discarding it —
            // a cashier resuming one held sale shouldn't lose whatever's already
            // in progress.
            hold(
                items,
                `Auto-held ${formatDateTime(new Date().toISOString())}`
            );
        }

        loadItems(saved.items);
        removeHeld(saved.id);
        setHeldListOpen(false);

        toast.success('Sale resumed', {
            description: saved.label,
        });

        focusSearchOnDesktop();
    };

    return (
        <div className="grid gap-4 p-4 pb-28 lg:grid-cols-[1fr_380px] lg:p-6 lg:pb-6">
            <div className="flex flex-col gap-4">
                <Card className="p-3 sm:p-4">
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                            <Input
                                ref={searchRef}
                                value={inputValue}
                                onChange={(e) => {
                                    setInputValue(e.target.value);
                                    setSuggestionsOpen(true);
                                    setActiveIndex(-1);
                                }}
                                onBlur={() => {
                                    setSuggestionsOpen(false);
                                    setActiveIndex(-1);
                                }}
                                onKeyDown={(e) => {
                                    const count = suggestions.length;
                                    if (e.key === 'ArrowDown' && count > 0) {
                                        e.preventDefault();
                                        setSuggestionsOpen(true);
                                        setActiveIndex((i) => (i + 1) % count);
                                    } else if (e.key === 'ArrowUp' && count > 0) {
                                        e.preventDefault();
                                        setSuggestionsOpen(true);
                                        setActiveIndex((i) => (i <= 0 ? count - 1 : i - 1));
                                    } else if (e.key === 'Escape' && showSuggestions) {
                                        e.preventDefault();
                                        setSuggestionsOpen(false);
                                        setActiveIndex(-1);
                                    } else if (e.key === 'Enter') {
                                        const picked = showSuggestions ? suggestions[activeSuggestion] : undefined;
                                        setActiveIndex(-1);
                                        if (picked) {
                                            handleProductSelected(picked);
                                        } else {
                                            handleManualSubmit();
                                        }
                                    }
                                }}
                                placeholder="Scan or search product / barcode…"
                                className="h-12 text-base"
                                aria-label="Scan or search product"
                                role="combobox"
                                aria-autocomplete="list"
                                aria-expanded={showSuggestions}
                                aria-controls="pos-search-suggestions"
                                aria-activedescendant={
                                    showSuggestions && activeSuggestion >= 0
                                        ? `pos-suggestion-${suggestions[activeSuggestion]?.id}`
                                        : undefined
                                }
                                autoComplete="off"
                                spellCheck={false}
                                enterKeyHint="search"
                            />

                            {showSuggestions && (
                                <div
                                    id="pos-search-suggestions"
                                    role="listbox"
                                    aria-label="Matching products"
                                    className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-md border bg-popover shadow-md"
                                >
                                    {suggestions.map((p, index) => (
                                        <button
                                            key={p.id}
                                            id={`pos-suggestion-${p.id}`}
                                            type="button"
                                            role="option"
                                            tabIndex={-1}
                                            aria-selected={index === activeSuggestion}
                                            // Keep focus in the search box so the
                                            // click isn't lost to its blur handler.
                                            onMouseDown={(e) => e.preventDefault()}
                                            onMouseEnter={() => setActiveIndex(index)}
                                            onClick={() =>
                                                handleProductSelected(p)
                                            }
                                            className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-secondary ${index === activeSuggestion ? 'bg-secondary' : ''}`}
                                        >
                                            <span className="min-w-0 truncate">
                                                {p.name}{' '}
                                                <span className="tabular text-muted-foreground">
                                                    · {p.barCode}
                                                </span>
                                            </span>

                                            <span className="tabular text-muted-foreground">
                                                {fmt(p.price)}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <Button
                            size="lg"
                            className="h-12 shrink-0"
                            onClick={openScanner}
                        >
                            <ScanLine className="h-5 w-5"/>
                            Scan barcode
                        </Button>
                    </div>

                    <div className="mt-2 flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            disabled={items.length === 0}
                            onClick={() => {
                                setHoldSuggestedLabel(
                                    `Sale ${formatDateTime(
                                        new Date().toISOString()
                                    )}`
                                );
                                setHoldDialogOpen(true);
                            }}
                        >
                            <PauseCircle className="h-4 w-4"/>
                            Hold sale
                        </Button>

                        <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => setHeldListOpen(true)}
                        >
                            <PlayCircle className="h-4 w-4"/>
                            Held sales

                            {heldSales.length > 0 && (
                                <Badge
                                    variant="secondary"
                                    className="ml-1"
                                >
                                    {heldSales.length}
                                </Badge>
                            )}
                        </Button>
                    </div>
                </Card>

                {notFoundCode && (
                    <BarcodeNotFound
                        barcode={notFoundCode}
                        onCreateProduct={() => setQuickAddOpen(true)}
                        onSearchManually={() => {
                            setNotFoundCode(null);
                            searchRef.current?.focus();
                        }}
                        onScanAgain={() => {
                            setNotFoundCode(null);
                            openScanner();
                        }}
                        onClose={() => setNotFoundCode(null)}
                    />
                )}

                <Card className="flex-1">
                    <div className="flex items-center justify-between border-b px-4 py-3">
                        <h2 className="font-medium">Cart</h2>

                        <span
                            className="tabular text-sm text-muted-foreground"
                            aria-live="polite"
                        >
                            {totalQuantity()} items
                        </span>
                    </div>

                    <div className="px-4">
                        <Cart products={products}/>
                    </div>
                </Card>
            </div>

            <div
                className="safe-bottom fixed inset-x-0 bottom-16 z-30 border-t bg-card p-4 shadow-[0_-4px_12px_rgba(0,0,0,0.06)] lg:static lg:bottom-auto lg:h-fit lg:rounded-lg lg:border lg:shadow-sm">
                <div
                    className="mb-3 flex items-center justify-between"
                    aria-live="polite"
                    aria-atomic="true"
                >
                    <span className="text-muted-foreground">Total</span>

                    <span className="tabular text-2xl font-semibold">
                        {fmt(total())}
                    </span>
                </div>

                <Button
                    size="lg"
                    className="h-12 w-full"
                    disabled={items.length === 0}
                    onClick={() => setCheckoutOpen(true)}
                >
                    Complete sale
                </Button>
            </div>

            {scannerMounted && (
                <BarcodeScanner
                    open={scannerOpen}
                    onOpenChange={(open) => {
                        if (open) {
                            setScannerOpen(true);
                        } else {
                            closeScanner();
                        }
                    }}
                    onDetect={handleCameraDetect}
                    feedback={scanFeedback}
                    cartCount={totalQuantity()}
                    cartTotal={total()}
                    lastProductId={lastScannedId}
                />
            )}

            {checkoutOpen && (
                <CheckoutDialog
                    open={checkoutOpen}
                    onOpenChange={setCheckoutOpen}
                    onConfirm={handleConfirmSale}
                    isSubmitting={isCheckingOut}
                    products={products}
                />
            )}


            <QuickAddProductDialog
                key={quickAddOpen ? `quick-add-${notFoundCode}` : 'quick-add-closed'}
                open={quickAddOpen}
                onOpenChange={(open) => {
                    setQuickAddOpen(open);

                    if (!open) {
                        setNotFoundCode(null);
                    }
                }}
                barcode={notFoundCode ?? ''}
                onCreated={(product) => {
                    addToCart(product);
                    setQuickAddOpen(false);
                    setNotFoundCode(null);
                }}
            />


            <AddSpecialItemDialog
                key={specialProduct?.id ?? 'none'}
                product={specialProduct}
                onOpenChange={(open) =>
                    !open && setSpecialProduct(null)
                }
                onConfirm={({
                                mode,
                                quantity,
                                unitPrice,
                                unitLabel,
                            }) => {
                    if (!specialProduct) return;

                    addLine({
                        product: specialProduct,
                        mode,
                        quantity,
                        unitPrice,
                        ...(unitLabel ? {unitLabel} : {}),
                    });

                    playScanSuccess();
                }}
            />

            <HoldSaleDialog
                key={
                    holdDialogOpen
                        ? `hold-${holdSuggestedLabel}`
                        : 'hold-closed'
                }
                open={holdDialogOpen}
                onOpenChange={setHoldDialogOpen}
                onConfirm={handleHoldSale}
                suggestedLabel={holdSuggestedLabel}
            />

            <HeldSalesListDialog
                open={heldListOpen}
                onOpenChange={setHeldListOpen}
                heldSales={heldSales}
                onResume={handleResumeHeld}
                onDelete={removeHeld}
            />
        </div>
    );
}
