export const SUPPORTED_CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'ALL', 'DEN'] as const;
export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: CurrencyCode): Intl.NumberFormat {
    let formatter = formatterCache.get(currency);

    if (!formatter) {
        formatter = new Intl.NumberFormat('en-IE', {
            style: 'currency',
            currency,
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });

        formatterCache.set(currency, formatter);
    }

    return formatter;
}

let denFormatter: Intl.NumberFormat | undefined;

function getDenFormatter(): Intl.NumberFormat {
    denFormatter ??= new Intl.NumberFormat('en-IE', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    return denFormatter;
}

export function formatCurrency(
    value: number,
    currency: CurrencyCode = 'EUR',
): string {
    const amount = Number.isFinite(value) ? value : 0;

    if (currency === 'DEN') {
        // Non-breaking space, so the currency never ends up on its own line.
        return `${getDenFormatter().format(amount)}\u00a0DEN`;
    }

    return getFormatter(currency).format(amount);
}

export interface PriceParts {
    /** Currency symbol, when it goes in front of the amount. */
    before: string;
    /** Whole units with thousands separators, e.g. "1,374". */
    whole: string;
    /** Two decimals, without the point. */
    decimals: string;
    /** Currency code, when it goes after the amount. */
    after: string;
}

/** An amount in the pieces a price label is set from: big whole number, small
 * decimals, currency next to it. */
export function getPriceParts(value: number, currency: CurrencyCode = 'EUR'): PriceParts {
    const [, before = '', whole = '0', decimals = '00', after = ''] =
        /^(\D*)([\d,]+)\.(\d{2})(\D*)$/.exec(formatCurrency(value, currency)) ?? [];
    return {before: before.trim(), whole, decimals, after: after.trim()};
}

export function toCents(value: number): number {
    return Math.round(value * 100);
}

export function fromCents(cents: number): number {
    return cents / 100;
}

export function calculateLineTotal(price: number, quantity: number): number {
    return fromCents(toCents(price) * quantity);
}

export function calculateCartTotal(
    lines: Array<{ price: number; quantity: number }>,
): number {
    const totalCents = lines.reduce(
        (sum, line) => sum + toCents(line.price) * line.quantity,
        0,
    );

    return fromCents(totalCents);
}