import type {PaymentMethod, RawSale, Sale} from '@/types/sale';
import {calculateCartTotal} from '@/lib/utils/currency';
import type {CartLineMode} from '@/types/cart';

/** How much of a given sale line has already been refunded — a line is
 * matched by product + mode, since a product can appear on a sale as both a
 * piece line and a package line, refundable independently. */
export function getRefundedQuantity(sale: Sale, idProduct: string, mode: CartLineMode | undefined): number {
    return (sale.refunds ?? []).reduce((sum, refund) => {
        const matching = refund.lines.filter(
            (l) => l.idProduct === idProduct && (l.mode ?? 'piece') === (mode ?? 'piece')
        );
        return sum + matching.reduce((s, l) => s + l.quantity, 0);
    }, 0);
}

export function getSaleRefundedTotal(sale: Sale): number {
    return (sale.refunds ?? []).reduce((sum, r) => sum + r.amount, 0);
}

export function getSaleNetTotal(sale: Sale): number {
    return sale.totalPrice - getSaleRefundedTotal(sale);
}

export function normalizeSale(id: string, raw: RawSale): Sale {
    return {
        id,
        ...raw,
        refunds: raw.refunds
            ? Object.entries(raw.refunds).map(([refundId, refund]) => ({id: refundId, ...refund}))
            : [],
    };
}

/** The method a sale was paid with. */
export function getPaymentMethod(sale: Pick<Sale, 'paymentMethod'>): PaymentMethod {
    return sale.paymentMethod ?? 'cash';
}

const round = (value: number) => Math.round(value * 100) / 100;

/** What the lines come to before any discount. */
export function getSaleSubtotal(sale: Pick<Sale, 'totalPrice' | 'discount'>): number {
    return round(sale.totalPrice + (sale.discount ?? 0));
}

/**
 * What to give back for these lines: their price less their share of the
 * discount. Refunding whatever is left of a sale gives back exactly what is
 * left of the money, so rounding never leaves a cent behind.
 */
export function getRefundAmount(
    sale: Sale,
    lines: {idProduct: string; mode?: CartLineMode; price: number; quantity: number}[]
): number {
    const gross = calculateCartTotal(lines);
    const left = round(getSaleNetTotal(sale));
    if (gross <= 0) return 0;

    const everything = sale.products.every((sold) => {
        const now = lines
            .filter((l) => l.idProduct === sold.idProduct && (l.mode ?? 'piece') === (sold.mode ?? 'piece'))
            .reduce((sum, l) => sum + l.quantity, 0);
        return getRefundedQuantity(sale, sold.idProduct, sold.mode) + now >= sold.quantity - 1e-6;
    });
    if (everything) return Math.max(0, left);

    const subtotal = getSaleSubtotal(sale);
    const share = sale.discount && subtotal > 0 ? sale.totalPrice / subtotal : 1;
    return Math.max(0, Math.min(round(gross * share), left));
}
