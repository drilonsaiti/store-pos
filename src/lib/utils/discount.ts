import type {CurrencyCode} from './currency';

/** Denars and lek have no coins below 1 in use, so totals after a percentage
 * are brought to a whole amount someone can actually pay. */
const WHOLE_AMOUNTS: CurrencyCode[] = ['DEN', 'ALL'];

const round = (value: number) => Math.round(value * 100) / 100;

/** What a percentage takes off `total`. */
export function getPercentDiscount(total: number, percent: number, currency: CurrencyCode): number {
    const reduced = total * (1 - percent / 100);
    return round(total - (WHOLE_AMOUNTS.includes(currency) ? Math.round(reduced) : round(reduced)));
}

/** A typed discount, or null when it isn't a usable amount. Never more than
 * the total: that would mean paying the customer. */
export function parseDiscount(input: string, total: number): number | null {
    if (input.trim() === '') return 0;
    const amount = round(Number(input));
    return Number.isFinite(amount) && amount >= 0 && amount <= total ? amount : null;
}
