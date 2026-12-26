'use client';

import Link from 'next/link';
import {Trash2} from 'lucide-react';
import {Table, TableBody, TableCell, TableHead, TableHeader, TableRow} from '@/components/ui/table';
import {Button} from '@/components/ui/button';
import type {Sale} from '@/types/sale';
import {formatDateTime, formatDayHeading, formatTime} from '@/lib/utils/dates';
import {useFormatCurrency} from '@/hooks/use-currency';
import {getSaleRefundedTotal} from '@/lib/utils/refund';
import {Badge} from '@/components/ui/badge';

interface Props {
    sales: Sale[];
    /** Omit to hide the delete action (e.g. for staff who can't delete). */
    onDelete?: ((sale: Sale) => void) | undefined;
}

/** Neighbouring sales of the same day under one heading. */
function groupByDay(sales: Sale[]): {heading: string; sales: Sale[]}[] {
    const groups: {heading: string; sales: Sale[]}[] = [];
    for (const sale of sales) {
        const heading = formatDayHeading(sale.date);
        const current = groups[groups.length - 1];
        if (current?.heading === heading) current.sales.push(sale);
        else groups.push({heading, sales: [sale]});
    }
    return groups;
}

/** Cash is the normal case and stays unmarked. */
function MethodBadge({sale, className}: {sale: Sale; className?: string}) {
    if (!sale.paymentMethod) return null;
    return (
        <Badge variant="secondary" className={className}>
            {sale.paymentMethod === 'card' ? 'Card' : 'Pay later'}
        </Badge>
    );
}

function RefundBadge({sale, className}: {sale: Sale; className?: string}) {
    const refunded = getSaleRefundedTotal(sale);
    if (refunded <= 0) return null;
    return (
        <Badge variant="warning" className={className}>
            {refunded >= sale.totalPrice ? 'Refunded' : 'Partial refund'}
        </Badge>
    );
}

export function SalesTable({sales, onDelete}: Props) {
    const fmt = useFormatCurrency();

    return (
        <>
            <div className="hidden overflow-hidden rounded-lg border bg-card md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Sale</TableHead>
                            <TableHead>Date &amp; time</TableHead>
                            <TableHead>Cashier</TableHead>
                            <TableHead className="text-right">Items</TableHead>
                            <TableHead className="text-right">Total</TableHead>
                            <TableHead><span className="sr-only">Actions</span></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {sales.map((sale) => (
                            <TableRow key={sale.id}>
                                <TableCell className="font-medium">
                                    <Link href={`/sales/${sale.id}`} className="-my-2.5 inline-flex min-h-11 items-center hover:underline">
                                        #{sale.id.slice(-6).toUpperCase()}
                                    </Link>
                                </TableCell>
                                <TableCell className="tabular whitespace-nowrap">{formatDateTime(sale.date)}</TableCell>
                                <TableCell className="text-muted-foreground">{sale.employeeName ?? '—'}</TableCell>
                                <TableCell className="tabular text-right">{sale.totalQuantity ?? 0}</TableCell>
                                <TableCell className="tabular whitespace-nowrap text-right font-semibold">
                                    <MethodBadge sale={sale} className="mr-3"/>
                                    <RefundBadge sale={sale} className="mr-3"/>
                                    {fmt(sale.totalPrice)}
                                </TableCell>
                                <TableCell className="w-16 py-1 text-right text-muted-foreground">
                                    {onDelete && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={`Delete sale #${sale.id.slice(-6).toUpperCase()}`}
                                            onClick={() => onDelete(sale)}
                                        >
                                            <Trash2 className="h-4 w-4"/>
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            <div className="flex flex-col gap-4 md:hidden">
                {groupByDay(sales).map(({heading, sales: daySales}) => (
                    <section key={heading} aria-label={heading}>
                        <h2 className="mb-1.5 px-1 text-sm font-medium text-muted-foreground">{heading}</h2>
                        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                            {daySales.map((sale) => (
                                <li key={sale.id}>
                                    <Link
                                        href={`/sales/${sale.id}`}
                                        className="flex min-h-[3.75rem] items-center justify-between gap-3 px-4 py-2.5 active:bg-secondary"
                                    >
                                        <span className="min-w-0">
                                            <span className="tabular block font-medium">
                                                {formatTime(sale.date)}
                                                {sale.employeeName && (
                                                    <span className="ml-2.5 text-sm font-normal text-muted-foreground">
                                                        {sale.employeeName}
                                                    </span>
                                                )}
                                            </span>
                                            <span className="tabular block text-sm text-muted-foreground">
                                                #{sale.id.slice(-6).toUpperCase()}, {sale.totalQuantity ?? 0}{' '}
                                                {sale.totalQuantity === 1 ? 'item' : 'items'}
                                            </span>
                                        </span>
                                        <span className="flex shrink-0 flex-col items-end gap-0.5">
                                            <span className="tabular font-semibold">{fmt(sale.totalPrice)}</span>
                                            <span className="flex gap-1.5 empty:hidden">
                                                <MethodBadge sale={sale}/>
                                                <RefundBadge sale={sale}/>
                                            </span>
                                        </span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </section>
                ))}
            </div>
        </>
    );
}
