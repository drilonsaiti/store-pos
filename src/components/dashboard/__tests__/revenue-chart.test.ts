import {describe, expect, it} from 'vitest';
import {niceMax} from '../revenue-chart';

describe('niceMax', () => {
    it('rounds up to a number that is easy to read', () => {
        expect(niceMax(8470)).toBe(10000);
        expect(niceMax(4100)).toBe(5000);
        expect(niceMax(10000)).toBe(10000);
        expect(niceMax(37)).toBe(40);
        expect(niceMax(0.4)).toBeCloseTo(0.4);
    });

    it('is never below the value, or zero', () => {
        expect(niceMax(0)).toBe(100);
        for (const v of [1, 9.99, 73, 101, 999, 1001, 65432]) expect(niceMax(v)).toBeGreaterThanOrEqual(v);
    });
});
