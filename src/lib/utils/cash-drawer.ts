import type {TabEntry} from '@/types/customer';
import type {PaymentMethod, Sale} from '@/types/sale';
import {getPaymentMethod} from './refund';

export interface CashMovements {
    /** Taken for cash sales that day, before any refunds. */
    sales: number;
    /** Paid by customers towards their balance, in cash. */
    balancePayments: number;
    /** Given back in cash that day, whenever the goods were bought. */
    refunds: number;
    /** What the drawer should have gained. */
    total: number;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Everything that went in and out of the drawer on one day. Card payments and
 * goods bought on a balance never touch it. */
export function getCashMovements(
    daySales: Sale[],
    dayRefunds: {refund: {amount: number}; method: PaymentMethod}[],
    dayEntries: TabEntry[]
): CashMovements {
    const sales = round(
        daySales.filter((s) => getPaymentMethod(s) === 'cash').reduce((sum, s) => sum + s.totalPrice, 0)
    );
    const balancePayments = round(
        dayEntries.filter((e) => e.type === 'payment' && e.method === 'cash').reduce((sum, e) => sum - e.amount, 0)
    );
    const refunds = round(
        dayRefunds.filter((r) => r.method === 'cash').reduce((sum, r) => sum + r.refund.amount, 0)
    );
    return {sales, balancePayments, refunds, total: round(sales + balancePayments - refunds)};
}
