'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {ClipboardCheck, Copy, Share2} from 'lucide-react';
import {toast} from 'sonner';
import {AppShell} from '@/components/layout/app-shell';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {EmptyState} from '@/components/ui/empty-state';
import {Input} from '@/components/ui/input';
import {Segmented} from '@/components/ui/segmented';
import {Skeleton} from '@/components/ui/skeleton';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {useProductCosts} from '@/hooks/use-product-costs';
import {useProducts} from '@/hooks/use-products';
import {useRecentSales} from '@/hooks/use-sales';
import {buildOrderList, type OrderLine, orderListToText} from '@/lib/utils/order-list';

/** Same period as the dashboard, so opening both downloads it once. */
const SALES_DAYS = 30;
type Cover = '7' | '14' | '30';

function runsOut({daysLeft}: OrderLine): string {
    if (daysLeft <= 0) return 'Out of stock';
    if (daysLeft < 1) return 'Runs out today';
    const days = Math.floor(daysLeft);
    return `Runs out in ${days} ${days === 1 ? 'day' : 'days'}`;
}

export default function OrderListPage() {
    const {data: products, isLoading: productsLoading} = useProducts();
    const sales = useRecentSales(SALES_DAYS);
    const {threshold} = useLowStockThreshold();
    const {canSeeCosts, costOf} = useProductCosts();
    const fmt = useFormatCurrency();
    const [cover, setCover] = useState<Cover>('14');
    /** Amounts changed by hand, by product. */
    const [typed, setTyped] = useState<Record<string, string>>({});

    const list = useMemo(
        () =>
            products && sales.data
                ? buildOrderList(products, sales.data, {
                      coverDays: Number(cover),
                      salesDays: SALES_DAYS,
                      lowStockThreshold: threshold,
                  })
                : null,
        [products, sales.data, cover, threshold]
    );

    const order = (list?.lines ?? []).map((line) => {
        const input = typed[line.product.id];
        const amount = input === undefined ? line.amount : Math.max(0, Number(input) || 0);
        return {...line, amount};
    });
    const toOrder = order.filter((line) => line.amount > 0);
    const costs = toOrder.map((line) => costOf(line.product));
    const total = toOrder.reduce((sum, line, i) => sum + (costs[i] ?? 0) * line.amount, 0);
    const withoutCost = costs.filter((c) => c === undefined).length;

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(orderListToText(toOrder));
            toast.success('Order copied. Paste it into a message to your supplier.');
        } catch {
            toast.error('This browser did not allow copying.');
        }
    };
    const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

    return (
        <AppShell title="Order list">
            <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
                <p className="max-w-prose text-sm text-muted-foreground">
                    Worked out from what you sold in the last {SALES_DAYS} days and what is in stock now. Change any
                    amount before you send it.
                </p>

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <Segmented
                        label="Order enough for"
                        className="w-full sm:w-fit"
                        segments={[
                            {value: '7', label: '1 week'},
                            {value: '14', label: '2 weeks'},
                            {value: '30', label: '1 month'},
                        ]}
                        value={cover}
                        onChange={(next) => {
                            setCover(next);
                            setTyped({});
                        }}
                    />
                    <div className="flex gap-2">
                        {canShare && (
                            <Button variant="outline" className="flex-1" disabled={toOrder.length === 0}
                                    onClick={() => void navigator.share({text: orderListToText(toOrder)}).catch(() => {})}>
                                <Share2 className="h-4 w-4"/>
                                Share
                            </Button>
                        )}
                        <Button className="flex-1" disabled={toOrder.length === 0} onClick={() => void copy()}>
                            <Copy className="h-4 w-4"/>
                            Copy order
                        </Button>
                    </div>
                </div>

                {sales.isError && (
                    <p className="text-sm text-destructive" role="alert">
                        Could not load the sales. Check your connection and reload.
                    </p>
                )}
                {(productsLoading || sales.isLoading) && <Skeleton className="h-72"/>}

                {list && order.length === 0 && (
                    <EmptyState
                        className="rounded-lg border bg-card"
                        icon={ClipboardCheck}
                        title="Nothing to order"
                        description={`At the speed things are selling, your stock lasts longer than ${cover} days.`}
                    />
                )}

                {order.length > 0 && (
                    <>
                        <ul className="divide-y rounded-lg border bg-card">
                            {order.map((line) => {
                                const {product} = line;
                                const unit = product.saleUnit === 'weight' ? (product.weightUnit ?? 'kg') : 'pcs';
                                const pack = product.packageOption?.piecesPerPackage;
                                return (
                                    <li key={product.id} className="flex items-center gap-3 px-4 py-2.5">
                                        <div className="min-w-0 flex-1">
                                            <Link href={`/products/${product.id}`}
                                                  className="inline-flex min-h-6 items-center break-words font-medium hover:underline">
                                                {product.name}
                                            </Link>
                                            <p className="tabular flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                                                <span className={line.daysLeft < 3 ? 'font-semibold text-destructive' : undefined}>
                                                    {runsOut(line)}
                                                </span>
                                                <span>
                                                    {product.quantity} {unit} left, sells{' '}
                                                    {line.perDay.toLocaleString('en-IE', {maximumFractionDigits: 1})} a day
                                                </span>
                                            </p>
                                        </div>
                                        <div className="shrink-0 text-right">
                                            <div className="flex items-center gap-2">
                                                <Input
                                                    type="number"
                                                    inputMode="decimal"
                                                    min="0"
                                                    value={typed[product.id] ?? String(line.amount)}
                                                    onFocus={(e) => e.target.select()}
                                                    onChange={(e) => setTyped((prev) => ({...prev, [product.id]: e.target.value}))}
                                                    aria-label={`Amount of ${product.name} to order`}
                                                    className="tabular w-20 text-center font-semibold"
                                                />
                                                <span className="w-7 text-left text-sm text-muted-foreground">{unit}</span>
                                            </div>
                                            {pack && line.amount > 0 && line.amount % pack === 0 && (
                                                <p className="tabular mt-0.5 text-xs text-muted-foreground">
                                                    {line.amount / pack} × {pack}
                                                </p>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                        {canSeeCosts && total > 0 && (
                            <p className="tabular text-right text-sm">
                                About <span className="font-semibold">{fmt(total)}</span> at your purchase prices
                                {withoutCost > 0 && `, without ${withoutCost} that ${withoutCost === 1 ? 'has' : 'have'} none`}
                            </p>
                        )}
                    </>
                )}

                {list && list.notSelling.length > 0 && (
                    <Card>
                        <CardHeader>
                            <CardTitle>Low, but not selling</CardTitle>
                            <p className="text-sm text-muted-foreground">
                                Nobody bought these in {SALES_DAYS} days, so they are not in the order.
                            </p>
                        </CardHeader>
                        <CardContent className="px-2 sm:px-3 sm:pb-3">
                            <ul className="max-h-72 overflow-y-auto">
                                {list.notSelling.slice(0, 100).map((product) => (
                                    <li key={product.id}>
                                        <Link href={`/products/${product.id}`}
                                              className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-secondary">
                                            <span className="min-w-0 truncate font-medium">{product.name}</span>
                                            <span className="tabular shrink-0 text-muted-foreground">{product.quantity} left</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                )}
            </div>
        </AppShell>
    );
}
