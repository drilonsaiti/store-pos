'use client';

import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {useState} from 'react';
import {Printer, Trash2, Undo2} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Card, CardContent} from '@/components/ui/card';
import {PriceTag} from '@/components/ui/price-tag';
import {Skeleton} from '@/components/ui/skeleton';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {RefundDialog} from '@/components/sales/refund-dialog';
import {useApplyRefundStock, useDeleteSale, useSale} from '@/hooks/use-sales';
import {useCanManage} from '@/hooks/use-staff-role';
import {useFormatCurrency} from '@/hooks/use-currency';
import {formatDateTime} from '@/lib/utils/dates';
import {getSaleNetTotal, getSaleRefundedTotal, getSaleSubtotal} from '@/lib/utils/refund';

export default function SaleDetailPage() {
    const {id} = useParams<{ id: string }>();
    const router = useRouter();
    const {data: sale, isLoading} = useSale(id);
    const deleteSale = useDeleteSale();
    const applyRefundStock = useApplyRefundStock();
    const canManage = useCanManage();
    const fmt = useFormatCurrency();
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [refundOpen, setRefundOpen] = useState(false);
    const refunded = sale ? getSaleRefundedTotal(sale) : 0;

    return (
        <AppShell title="Sale details">
            <div className="p-4 md:p-6">
                {isLoading && <Skeleton className="h-72 w-full max-w-2xl"/>}
                {!isLoading && !sale && <p className="text-muted-foreground">Sale not found.</p>}
                {sale && (
                    <Card className="max-w-2xl">
                        <CardContent className="p-4 sm:p-6">
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                                <div>
                                    <h2 className="text-lg font-semibold">Sale #{sale.id.slice(-6).toUpperCase()}</h2>
                                    <p className="tabular text-sm text-muted-foreground">
                                        {formatDateTime(sale.date)}
                                        {sale.employeeName && <span className="ml-3">Cashier: {sale.employeeName}</span>}
                                    </p>
                                </div>
                                <div className="flex gap-2">
                                    <Button
                                        variant="outline"
                                        className="flex-1 px-3 sm:flex-none"
                                        aria-label="Print receipt"
                                        onClick={() => window.open(`/print/receipt/${sale.id}`, '_blank')}
                                    >
                                        <Printer className="h-4 w-4"/>
                                        Receipt
                                    </Button>
                                    <Button variant="outline" className="flex-1 px-3 sm:flex-none" aria-label="Refund"
                                            onClick={() => setRefundOpen(true)}>
                                        <Undo2 className="h-4 w-4"/>
                                        Refund
                                    </Button>
                                    {canManage && (
                                        <Button variant="outline" size="icon" aria-label="Delete sale"
                                                className="shrink-0 text-destructive"
                                                onClick={() => setConfirmOpen(true)}>
                                            <Trash2 className="h-4 w-4"/>
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <ul className="mt-5 divide-y border-y">
                                {sale.products.map((line, i) => (
                                    <li key={`${line.idProduct}-${i}`} className="flex items-baseline justify-between gap-4 py-3">
                                        <div className="min-w-0">
                                            <p className="break-words font-medium">{line.name}</p>
                                            <p className="tabular text-sm text-muted-foreground">
                                                {line.quantity}{line.unitLabel ? ` ${line.unitLabel}` : ''} × {fmt(line.price)}
                                            </p>
                                        </div>
                                        <p className="tabular shrink-0 font-semibold">{fmt(line.price * line.quantity)}</p>
                                    </li>
                                ))}
                            </ul>

                            {sale.refunds && sale.refunds.length > 0 && (
                                <div className="mt-5">
                                    <h3 className="mb-2 font-semibold">Refunds</h3>
                                    <div className="flex flex-col gap-2">
                                        {sale.refunds.map((refund) => (
                                            <div key={refund.id} className="rounded-md bg-secondary p-3 text-sm">
                                                <div className="flex items-center justify-between">
                                                    <span
                                                        className="text-muted-foreground">{formatDateTime(refund.date)}</span>
                                                    <span className="tabular font-medium">-{fmt(refund.amount)}</span>
                                                </div>
                                                {refund.reason &&
                                                    <p className="mt-1 text-sm text-muted-foreground">{refund.reason}</p>}
                                                {refund.stockApplied === false && (
                                                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-warning/10 px-2 py-1.5 text-warning">
                                                        <span>Stock for this refund has not been put back yet.</span>
                                                        <Button
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={applyRefundStock.isPending}
                                                            onClick={() => applyRefundStock.mutate({saleId: sale.id, refundId: refund.id})}
                                                        >
                                                            {applyRefundStock.isPending ? 'Restocking…' : 'Restock now'}
                                                        </Button>
                                                    </div>
                                                )}
                                                <ul className="mt-1 text-sm text-muted-foreground">
                                                    {refund.lines.map((l, i) => (
                                                        <li key={i}>
                                                            {l.name} × {l.quantity}
                                                            {l.unitLabel ? ` ${l.unitLabel}` : ''}
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {sale.discount ? (
                                <dl className="tabular mt-4 flex flex-col gap-1 text-sm sm:ml-auto sm:max-w-sm">
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-muted-foreground">Before discount</dt>
                                        <dd>{fmt(getSaleSubtotal(sale))}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-muted-foreground">Discount</dt>
                                        <dd>−{fmt(sale.discount)}</dd>
                                    </div>
                                </dl>
                            ) : null}

                            <PriceTag
                                className="mt-5 sm:ml-auto sm:max-w-sm"
                                amount={getSaleNetTotal(sale)}
                                label={refunded > 0 ? 'Total after refunds' : 'Total'}
                                size="compact"
                            />
                            {refunded > 0 ? (
                                <p className="tabular mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground sm:justify-end">
                                    <Badge variant="warning">
                                        {refunded >= sale.totalPrice ? 'Fully refunded' : 'Partially refunded'}
                                    </Badge>
                                    <span>Paid {fmt(sale.totalPrice)}</span>
                                    <span>Refunded {fmt(refunded)}</span>
                                </p>
                            ) : (
                                typeof sale.amountReceived === 'number' && (
                                    <p className="tabular mt-3 flex flex-wrap gap-x-4 text-sm text-muted-foreground sm:justify-end">
                                        <span>Cash {fmt(sale.amountReceived)}</span>
                                        <span>Change {fmt(sale.changeDue ?? 0)}</span>
                                    </p>
                                )
                            )}
                            {sale.paymentMethod && (
                                <p className="mt-3 text-sm text-muted-foreground sm:text-right">
                                    {sale.paymentMethod === 'card' ? (
                                        'Paid by card'
                                    ) : (
                                        <>
                                            On the balance of{' '}
                                            <Link href={`/customers/${sale.customerId}`}
                                                  className="inline-flex min-h-6 items-center font-medium text-primary hover:underline">
                                                {sale.customerName ?? 'a customer'}
                                            </Link>
                                        </>
                                    )}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                )}
            </div>

            {sale && <RefundDialog sale={sale} open={refundOpen} onOpenChange={setRefundOpen}/>}

            <ConfirmDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title="Delete sale?"
                description={`Sale #${sale?.id.slice(-6).toUpperCase() ?? ''} will be permanently removed.${sale?.paymentMethod === 'later' ? ` What is still open on it comes off ${sale.customerName ?? 'the customer'}’s balance.` : ''}`}
                confirmLabel="Delete"
                onConfirm={() => {
                    if (!sale) return;
                    deleteSale.mutate(sale);
                    router.push('/sales');
                }}
            />
        </AppShell>
    );
}
