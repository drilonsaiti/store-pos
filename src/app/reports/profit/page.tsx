'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {TrendingUp} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {ReportTabs} from '@/components/reports/report-tabs';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {EmptyState} from '@/components/ui/empty-state';
import {Segmented} from '@/components/ui/segmented';
import {Skeleton} from '@/components/ui/skeleton';
import {StatList} from '@/components/ui/stat-list';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {useFormatCurrency} from '@/hooks/use-currency';
import {PRODUCT_COSTS_KEY} from '@/hooks/use-product-costs';
import {useRecentSales} from '@/hooks/use-sales';
import {useStaffRole} from '@/hooks/use-staff-role';
import {getCostHistories} from '@/lib/firebase/product-costs';
import {buildProfitReport} from '@/lib/utils/profit';

type Period = '1' | '7' | '30' | '90';

const PERIODS: {value: Period; label: string}[] = [
    {value: '1', label: 'Today'},
    {value: '7', label: '7 days'},
    {value: '30', label: '30 days'},
    {value: '90', label: '90 days'},
];
const PRODUCTS_SHOWN = 50;

export default function ProfitReportPage() {
    const {role, isLoading: roleLoading} = useStaffRole();
    const isOwner = role === 'owner';

    return (
        <AppShell title="Profit">
            <div className="flex flex-col gap-4 p-4 md:p-6">
                <ReportTabs/>
                {roleLoading && <Skeleton className="h-64"/>}
                {!roleLoading && !isOwner && (
                    <EmptyState
                        className="rounded-lg border bg-card"
                        icon={TrendingUp}
                        title="Only for the store owner"
                        description="Profit uses cost prices, which only owners can see."
                    />
                )}
                {isOwner && <ProfitReport/>}
            </div>
        </AppShell>
    );
}

function ProfitReport() {
    const fmt = useFormatCurrency();
    const [period, setPeriod] = useState<Period>('30');
    const sales = useRecentSales(Number(period));
    const costs = useQuery({queryKey: [...PRODUCT_COSTS_KEY, 'history'], queryFn: getCostHistories, staleTime: 60_000});
    const report = useMemo(
        () => (sales.data && costs.data ? buildProfitReport(sales.data, costs.data) : null),
        [sales.data, costs.data]
    );
    const missingRevenue = report ? report.withoutCost.reduce((sum, p) => sum + p.revenue, 0) : 0;

    return (
        <>
            <Segmented label="Period" className="w-full sm:w-fit" segments={PERIODS} value={period} onChange={setPeriod}/>

            {(sales.isError || costs.isError) && (
                <p className="text-sm text-destructive" role="alert">
                    Could not load the sales or cost prices. Check your connection and reload.
                </p>
            )}
            {!report && !sales.isError && !costs.isError && <Skeleton className="h-64"/>}

            {report && (
                <>
                    <StatList
                        stats={[
                            {label: 'Profit', value: fmt(report.profit)},
                            {label: 'Margin', value: `${report.margin.toLocaleString('en-IE')}%`},
                            {label: 'Revenue', value: fmt(report.revenue)},
                            {label: 'Cost of goods', value: fmt(report.cost)},
                        ]}
                    />

                    {report.withoutCost.length > 0 && (
                        <div className="rounded-lg border border-warning/40 bg-card p-4 text-sm">
                            <p className="font-semibold">
                                {report.withoutCost.length === 1
                                    ? '1 product has no purchase price'
                                    : `${report.withoutCost.length} products have no purchase price`}
                            </p>
                            <p className="mt-1 text-muted-foreground">
                                {fmt(missingRevenue)} of the revenue is left out of the profit. Add the purchase price to:
                            </p>
                            <ul className="mt-2 flex flex-wrap gap-x-4">
                                {report.withoutCost.slice(0, 8).map((p) => (
                                    <li key={p.productId}>
                                        <Link href={`/products/${p.productId}/edit`}
                                              className="inline-flex min-h-8 items-center font-medium text-primary hover:underline">
                                            {p.name}
                                        </Link>
                                    </li>
                                ))}
                                {report.withoutCost.length > 8 && (
                                    <li className="flex min-h-8 items-center text-muted-foreground">
                                        and {report.withoutCost.length - 8} more
                                    </li>
                                )}
                            </ul>
                        </div>
                    )}

                    <Card className="overflow-hidden">
                        <CardHeader>
                            <CardTitle>By product</CardTitle>
                        </CardHeader>
                        <CardContent className="px-1 pb-2 sm:px-1 sm:pb-2">
                            {report.products.length === 0 ? (
                                <p className="px-3 pb-2 text-sm text-muted-foreground sm:px-4">
                                    No sales with a known cost price in this period.
                                </p>
                            ) : (
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Product</TableHead>
                                            <TableHead className="hidden text-right sm:table-cell">Revenue</TableHead>
                                            <TableHead className="hidden text-right md:table-cell">Cost</TableHead>
                                            <TableHead className="text-right">Profit</TableHead>
                                            <TableHead className="text-right">Margin</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {report.products.slice(0, PRODUCTS_SHOWN).map((p) => (
                                            <TableRow key={p.productId}>
                                                <TableCell className="break-words font-medium">{p.name}</TableCell>
                                                <TableCell className="tabular hidden whitespace-nowrap text-right sm:table-cell">{fmt(p.revenue)}</TableCell>
                                                <TableCell className="tabular hidden whitespace-nowrap text-right md:table-cell">{fmt(p.cost)}</TableCell>
                                                <TableCell className={`tabular whitespace-nowrap text-right font-semibold ${p.profit < 0 ? 'text-destructive' : ''}`}>
                                                    {fmt(p.profit)}
                                                </TableCell>
                                                <TableCell className="tabular whitespace-nowrap text-right text-muted-foreground">
                                                    {p.revenue > 0 ? `${Math.round((p.profit / p.revenue) * 100)}%` : '—'}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                            {report.products.length > PRODUCTS_SHOWN && (
                                <p className="px-3 pt-2 text-sm text-muted-foreground sm:px-4">
                                    The {PRODUCTS_SHOWN} most profitable of {report.products.length} products.
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </>
            )}
        </>
    );
}
