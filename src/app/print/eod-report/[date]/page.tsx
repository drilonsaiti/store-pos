'use client';

import {useEffect, useMemo, useRef, useState} from 'react';
import {useParams} from 'next/navigation';
import {RequireAuth} from '@/components/auth/require-auth';
import {useSalesOnDay} from '@/hooks/use-sales';
import {useCurrency} from '@/hooks/use-currency';
import {formatCurrency} from '@/lib/utils/currency';
import {formatDateTime, parseDateKey, startOfDay} from '@/lib/utils/dates';
import {buildEndOfDayReport} from '@/lib/utils/reports';
import {getSaleNetTotal} from "@/lib/utils/refund";

export default function EndOfDayReportPrintPage() {
    const {date} = useParams<{ date: string }>();
    const day = useMemo(() => parseDateKey(date) ?? startOfDay(new Date()), [date]);
    const {data: sales, isLoading, isError} = useSalesOnDay(day);
    const {currency} = useCurrency();
    const autoPrintedRef = useRef(false);

    const report = useMemo(() => buildEndOfDayReport(sales ?? [], day), [sales, day]);


    useEffect(() => {
        // Never print an empty report because the sales failed to load.
        if (isLoading || isError || autoPrintedRef.current) return;

        autoPrintedRef.current = true;

        const t = window.setTimeout(() => {
            window.print();
        }, 300);

        return () => window.clearTimeout(t);
    }, [isLoading, isError]);

    return (
        <RequireAuth>
            <div className="mx-auto max-w-md bg-white p-4 text-black print:max-w-none print:p-0">
                {isLoading && <p className="text-center text-sm">Loading report…</p>}
                {isError && <p className="text-center text-sm">Could not load the sales. Check the connection and reload.</p>}
                {!isLoading && !isError && (
                    <div className="font-mono text-xs leading-relaxed">
                        <p className="text-center text-sm font-bold">Store Console</p>
                        <p className="text-center">End of day report — {report.date}</p>
                        <div className="my-2 border-t border-dashed border-black"/>
                        <div className="mb-1 flex justify-between">
                            <span>Total sales</span>
                            <span>{report.salesCount}</span>
                        </div>
                        <div className="mb-1 flex justify-between">
                            <span>Items sold</span>
                            <span>{report.totalQuantity}</span>
                        </div>
                        <div className="mb-1 flex justify-between font-bold">
                            <span>Revenue</span>
                            <span>{formatCurrency(report.totalRevenue, currency)}</span>
                        </div>
                        {(
                            [
                                ['Cash', report.byMethod.cash],
                                ['Card', report.byMethod.card],
                                ['Pay later', report.byMethod.later],
                                ['Discounts given', report.totalDiscount],
                            ] as const
                        ).map(([label, amount]) =>
                            amount !== 0 ? (
                                <div key={label} className="mb-1 flex justify-between">
                                    <span>{label}</span>
                                    <span className="tabular">{formatCurrency(amount, currency)}</span>
                                </div>
                            ) : null
                        )}
                        <div className="my-2 border-t border-dashed border-black"/>
                        <p className="mb-1 font-bold">By employee</p>
                        {report.byEmployee.length === 0 && <p>No sales.</p>}
                        {report.byEmployee.map((line) => (
                            <div key={line.employeeId} className="mb-1 flex justify-between gap-2">
                <span className="flex-1">
                  {line.employeeName} ({line.salesCount})
                </span>
                                <span className="tabular shrink-0">{formatCurrency(line.totalRevenue, currency)}</span>
                            </div>
                        ))}
                        <div className="my-2 border-t border-dashed border-black"/>
                        <p className="mb-1 font-bold">Transactions</p>
                        {report.sales.map((sale) => (
                            <div key={sale.id} className="mb-1 flex justify-between gap-2">
                <span className="flex-1">
                  #{sale.id.slice(-6).toUpperCase()} {formatDateTime(sale.date)}
                </span>
                                <span className="tabular shrink-0">{formatCurrency(getSaleNetTotal(sale), currency)}</span>
                            </div>
                        ))}
                    </div>
                )}
                <button onClick={() => window.print()}
                        className="mt-6 w-full rounded-md border border-black py-2 text-sm print:hidden">
                    Print
                </button>
            </div>
        </RequireAuth>
    );
}
