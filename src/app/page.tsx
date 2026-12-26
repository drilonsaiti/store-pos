'use client';

import {useMemo} from 'react';
import Link from 'next/link';
import {ArrowDown, ArrowUp, ScanBarcode} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {RevenueChart} from '@/components/dashboard/revenue-chart';
import {TopProducts} from '@/components/dashboard/top-products';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Skeleton} from '@/components/ui/skeleton';
import {StatList} from '@/components/ui/stat-list';
import {StockBadge} from '@/components/products/stock-badge';
import {useProducts} from '@/hooks/use-products';
import {useRecentSales} from '@/hooks/use-sales';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useLowStockThreshold} from '@/hooks/use-low-stock-threshold';
import {formatDateTime, formatTime, isToday} from '@/lib/utils/dates';
import {getStockStatus} from '@/types/product';
import {getDailyRevenue, getTodaySummary, getTopProducts, type TodaySummary} from '@/lib/utils/analytics';
import {getSaleNetTotal} from '@/lib/utils/refund';

/** Revenue chart shows 14 days; top products cover the last 30. */
const DASHBOARD_DAYS = 30;
/** Wide screens scroll the list inside its panel; phones show the first few. */
const LOW_STOCK_SHOWN = 50;
const LOW_STOCK_SHOWN_SMALL = 6;

export default function DashboardPage() {
    const {data: products, isLoading: productsLoading} = useProducts();
    const {data: sales, isLoading: salesLoading} = useRecentSales(DASHBOARD_DAYS);
    const fmt = useFormatCurrency();
    const {threshold} = useLowStockThreshold();

    const metrics = useMemo(() => {
        const p = products ?? [];
        const s = sales ?? [];

        return {
            totalProducts: p.length,
            totalUnits: p.reduce((sum, x) => sum + x.quantity, 0),
            inventoryValue: p.reduce((sum, x) => sum + x.price * x.quantity, 0),
            // Emptiest first: those need ordering soonest.
            lowStock: p
                .filter((x) => getStockStatus(x.quantity, threshold) !== 'in-stock')
                .sort((a, b) => a.quantity - b.quantity),
            today: getTodaySummary(s),
            recentSales: s.slice(0, 6),
            dailyRevenue: getDailyRevenue(s),
            topProducts: getTopProducts(s),
        };
    }, [products, sales, threshold]);

    if (productsLoading || salesLoading) {
        return (
            <AppShell title="Dashboard">
                <div className="grid grid-cols-1 gap-4 p-4 md:p-6 lg:grid-cols-3">
                    <Skeleton className="h-96 lg:col-span-2"/>
                    <Skeleton className="h-96"/>
                    <Skeleton className="h-64 lg:col-span-3"/>
                </div>
            </AppShell>
        );
    }

    const hiddenLowStock = metrics.lowStock.length - LOW_STOCK_SHOWN;

    return (
        <AppShell title="Dashboard">
            <div className="grid grid-cols-1 gap-4 p-4 md:p-6 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                    <CardContent className="p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-4">
                            <div className="min-w-0">
                                <h2 className="text-base font-semibold">Today</h2>
                                <p className="price mt-1 whitespace-nowrap text-[2.5rem] font-extrabold leading-none sm:text-5xl">
                                    {fmt(metrics.today.revenue)}
                                </p>
                            </div>
                            <Button asChild size="lg" className="hidden shrink-0 md:inline-flex">
                                <Link href="/sale">
                                    <ScanBarcode className="h-5 w-5"/>
                                    New sale
                                </Link>
                            </Button>
                        </div>
                        <TodayDetails today={metrics.today} fmt={fmt}/>

                        <h3 className="mb-4 mt-6 text-sm font-medium text-muted-foreground">Revenue, last 14 days</h3>
                        <RevenueChart data={metrics.dailyRevenue}/>
                    </CardContent>
                </Card>

                <Card className="flex flex-col">
                    <CardHeader className="flex-row items-center justify-between py-2 pr-2 sm:pr-3">
                        <CardTitle>
                            Running low
                            {metrics.lowStock.length > 0 && (
                                <span className="tabular ml-2 font-medium text-muted-foreground">{metrics.lowStock.length}</span>
                            )}
                        </CardTitle>
                        <Button asChild variant="ghost" className="px-3 text-primary">
                            <Link href="/products/order">Order list</Link>
                        </Button>
                    </CardHeader>
                    <CardContent className="flex-1 px-2 sm:px-3 sm:pb-3 lg:max-h-[24.5rem] lg:overflow-y-auto lg:overscroll-contain">
                        {metrics.lowStock.length === 0 ? (
                            <p className="px-2 text-sm text-muted-foreground">
                                Every product has more than {threshold} in stock.
                            </p>
                        ) : (
                            <ul>
                                {metrics.lowStock.slice(0, LOW_STOCK_SHOWN).map((product, i) => (
                                    <li key={product.id} className={i < LOW_STOCK_SHOWN_SMALL ? undefined : 'max-lg:hidden'}>
                                        <Link
                                            href={`/products/${product.id}`}
                                            className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-secondary"
                                        >
                                            <span className="min-w-0 truncate font-medium">{product.name}</span>
                                            <span className="flex shrink-0 items-center gap-2">
                                                {product.quantity > 0 && (
                                                    <span className="tabular text-muted-foreground">
                                                        {product.quantity}
                                                        {product.saleUnit === 'weight' && ` ${product.weightUnit ?? 'kg'}`}
                                                    </span>
                                                )}
                                                <StockBadge quantity={product.quantity}/>
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {metrics.lowStock.length > LOW_STOCK_SHOWN_SMALL && (
                            <Button asChild variant="ghost" className="mt-1 w-full text-primary lg:hidden">
                                <Link href="/products">See all in Products</Link>
                            </Button>
                        )}
                        {hiddenLowStock > 0 && (
                            <p className="hidden px-2 pt-2 text-sm text-muted-foreground lg:block">
                                And {hiddenLowStock} more. Filter Products by stock to see them all.
                            </p>
                        )}
                    </CardContent>
                </Card>

                <StatList
                    className="lg:col-span-3"
                    stats={[
                        {label: 'Stock value at selling prices', value: fmt(metrics.inventoryValue)},
                        {label: 'Products', value: metrics.totalProducts.toLocaleString('en-IE')},
                        {label: 'Units in stock', value: metrics.totalUnits.toLocaleString('en-IE', {maximumFractionDigits: 1})},
                    ]}
                />

                <div className="grid grid-cols-1 gap-4 lg:col-span-3 lg:grid-cols-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Best sellers, last 30 days</CardTitle>
                        </CardHeader>
                        <CardContent>
                            {metrics.topProducts.length === 0 ? (
                                <p className="text-sm text-muted-foreground">Your best sellers appear after the first sale.</p>
                            ) : (
                                <TopProducts data={metrics.topProducts}/>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex-row items-center justify-between py-2 pr-2 sm:pr-3">
                            <CardTitle>Recent sales</CardTitle>
                            <Button asChild variant="ghost" className="px-3 text-primary">
                                <Link href="/sales">All sales</Link>
                            </Button>
                        </CardHeader>
                        <CardContent className="px-2 sm:px-3 sm:pb-3">
                            {metrics.recentSales.length === 0 && (
                                <p className="px-2 text-sm text-muted-foreground">Completed sales appear here.</p>
                            )}
                            <ul>
                                {metrics.recentSales.map((sale) => (
                                    <li key={sale.id}>
                                        <Link
                                            href={`/sales/${sale.id}`}
                                            className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-secondary"
                                        >
                                            <span className="tabular min-w-0 truncate">
                                                {isToday(sale.date) ? formatTime(sale.date) : formatDateTime(sale.date)}
                                                {sale.employeeName && (
                                                    <span className="ml-3 text-muted-foreground">{sale.employeeName}</span>
                                                )}
                                            </span>
                                            <span className="tabular shrink-0 font-semibold">{fmt(getSaleNetTotal(sale))}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppShell>
    );
}

function TodayDetails({today, fmt}: {today: TodaySummary; fmt: (value: number) => string}) {
    const {revenue, salesCount, averageSale, lastWeekRevenue} = today;
    const change = lastWeekRevenue > 0 ? Math.round(((revenue - lastWeekRevenue) / lastWeekRevenue) * 100) : null;
    const weekday = new Date().toLocaleDateString('en-GB', {weekday: 'long'});
    const Arrow = change !== null && change < 0 ? ArrowDown : ArrowUp;

    return (
        <p className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
            <span>{salesCount === 1 ? '1 sale' : `${salesCount} sales`}</span>
            {salesCount > 0 && <span>{fmt(averageSale)} on average</span>}
            {change !== null && change !== 0 && (
                <span className={`flex items-center gap-1 font-medium ${change > 0 ? 'text-success' : 'text-destructive'}`}>
                    <Arrow className="h-4 w-4" aria-hidden="true"/>
                    {Math.abs(change)}% {change > 0 ? 'more' : 'less'} than last {weekday} at this time
                </span>
            )}
        </p>
    );
}
