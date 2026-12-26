'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {Printer} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {StatList} from '@/components/ui/stat-list';
import {ReportTabs} from '@/components/reports/report-tabs';
import {CashCountCard} from '@/components/reports/cash-count-card';
import {useSalesOnDay} from '@/hooks/use-sales';
import {useFormatCurrency} from '@/hooks/use-currency';
import {buildEndOfDayReport, toDateKey} from '@/lib/utils/reports';
import {formatTime, parseDateKey, startOfDay} from '@/lib/utils/dates';
import {getSaleNetTotal} from '@/lib/utils/refund';

export default function EndOfDayReportPage() {
    const fmt = useFormatCurrency();
    const [dateInput, setDateInput] = useState(() => toDateKey(new Date()));
    const day = useMemo(() => parseDateKey(dateInput) ?? startOfDay(new Date()), [dateInput]);
    const {data: sales, isLoading, isError} = useSalesOnDay(day);

    const report = useMemo(() => buildEndOfDayReport(sales ?? [], day), [sales, day]);

    return (
        <AppShell title="End of day report">
            <div className="flex flex-col gap-4 p-4 md:p-6">
                <ReportTabs/>
                <div className="flex items-center justify-between gap-2">
                    <Input type="date" value={dateInput} onChange={(e) => setDateInput(e.target.value)}
                           aria-label="Day" className="tabular w-auto min-w-0"/>
                    <Button asChild variant="outline">
                        <Link href={`/print/eod-report/${toDateKey(day)}`} target="_blank">
                            <Printer className="h-4 w-4"/>
                            <span>Print<span className="hidden sm:inline"> report</span></span>
                        </Link>
                    </Button>
                </div>

                {isError && (
                    <p className="text-sm text-destructive" role="alert">
                        Could not load this day&apos;s sales, so the totals below are not complete. Check your
                        connection and reload.
                    </p>
                )}

                {isLoading ? (
                    <Skeleton className="h-24 w-full"/>
                ) : (
                    <>
                        <StatList
                            stats={[
                                {label: 'Revenue', value: fmt(report.totalRevenue)},
                                {label: 'Sales', value: String(report.salesCount)},
                                {label: 'Items sold', value: report.totalQuantity.toLocaleString('en-IE')},
                            ]}
                        />
                        <StatList
                            stats={[
                                {label: 'Cash', value: fmt(report.byMethod.cash)},
                                {label: 'Card', value: fmt(report.byMethod.card)},
                                {label: 'Pay later', value: fmt(report.byMethod.later)},
                                {label: 'Discounts given', value: fmt(report.totalDiscount)},
                            ]}
                        />
                    </>
                )}

                <CashCountCard key={dateInput} day={day} sales={isError ? undefined : sales}/>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle>By employee</CardTitle>
                    </CardHeader>
                    <CardContent className="px-1 pb-2 sm:px-1 sm:pb-2">
                        {report.byEmployee.length === 0 && !isLoading && (
                            <p className="px-3 pb-2 text-sm text-muted-foreground sm:px-4">No sales on this date.</p>
                        )}
                        {report.byEmployee.length > 0 && (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Employee</TableHead>
                                        <TableHead className="text-right">Sales</TableHead>
                                        <TableHead className="hidden text-right min-[420px]:table-cell">Items</TableHead>
                                        <TableHead className="hidden text-right sm:table-cell">Discounts</TableHead>
                                        <TableHead className="text-right">Revenue</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {report.byEmployee.map((line) => (
                                        <TableRow key={line.employeeId}>
                                            <TableCell className="font-medium">{line.employeeName}</TableCell>
                                            <TableCell className="tabular text-right">{line.salesCount}</TableCell>
                                            <TableCell className="tabular hidden text-right min-[420px]:table-cell">{line.totalQuantity}</TableCell>
                                            <TableCell className="tabular hidden whitespace-nowrap text-right text-muted-foreground sm:table-cell">
                                                {line.totalDiscount > 0 ? fmt(line.totalDiscount) : '—'}
                                            </TableCell>
                                            <TableCell
                                                className="tabular whitespace-nowrap text-right font-semibold">{fmt(line.totalRevenue)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle>Transactions</CardTitle>
                    </CardHeader>
                    <CardContent className="px-1 pb-2 sm:px-1 sm:pb-2">
                        {report.sales.length === 0 && !isLoading && (
                            <p className="px-3 pb-2 text-sm text-muted-foreground sm:px-4">No sales on this date.</p>
                        )}
                        {report.sales.length > 0 && (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Sale</TableHead>
                                        <TableHead>Time</TableHead>
                                        <TableHead>Cashier</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {report.sales.map((sale) => (
                                        <TableRow key={sale.id}>
                                            <TableCell className="font-medium">
                                                <Link href={`/sales/${sale.id}`} className="-my-2.5 inline-flex min-h-11 items-center hover:underline">
                                                    #{sale.id.slice(-6).toUpperCase()}
                                                </Link>
                                            </TableCell>
                                            <TableCell className="tabular">{formatTime(sale.date)}</TableCell>
                                            <TableCell>{sale.employeeName ?? 'Unassigned'}</TableCell>
                                            <TableCell
                                                className="tabular whitespace-nowrap text-right font-semibold">{fmt(getSaleNetTotal(sale))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>
            </div>
        </AppShell>
    );
}
