import {describe, expect, it} from 'vitest';
import {calculateCartTotal, calculateLineTotal, formatCurrency, getPriceParts, SUPPORTED_CURRENCIES} from '../currency';

describe('currency utils', () => {
    it('calculates line totals without float drift', () => {
        expect(calculateLineTotal(0.1, 3)).toBeCloseTo(0.3, 10);
    });

    it('sums a cart using integer-cent arithmetic', () => {
        const total = calculateCartTotal([
            {price: 1.1, quantity: 3},
            {price: 2.2, quantity: 2},
        ]);
        expect(total).toBeCloseTo(7.7, 10);
    });

    it('formats EUR currency', () => {
        expect(formatCurrency(1250.5)).toContain('1,250.50');
    });
});

describe('amounts on screen', () => {
    it('keeps the currency on the same line as the amount', () => {
        for (const currency of SUPPORTED_CURRENCIES) {
            expect(formatCurrency(1374.5, currency)).not.toMatch(/ /);
        }
    });

    it('splits an amount for the price label', () => {
        expect(getPriceParts(1374.5, 'DEN')).toEqual({before: '', whole: '1,374', decimals: '50', after: 'DEN'});
        expect(getPriceParts(1374.5, 'EUR')).toEqual({before: '€', whole: '1,374', decimals: '50', after: ''});
        expect(getPriceParts(0, 'EUR')).toEqual({before: '€', whole: '0', decimals: '00', after: ''});
    });

    it('always shows a currency on the price label', () => {
        for (const currency of SUPPORTED_CURRENCIES) {
            const {before, after, whole, decimals} = getPriceParts(1234567.89, currency);
            expect(before || after).not.toBe('');
            expect(`${whole}.${decimals}`).toBe('1,234,567.89');
        }
    });
});
