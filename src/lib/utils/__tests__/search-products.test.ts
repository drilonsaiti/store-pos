import {describe, expect, it} from 'vitest';
import {searchProducts} from '../search';

const products = [
    {name: 'Eks Pjeshkë 250 ml', barCode: '5300001'},
    {name: 'Qumësht 1L', barCode: 'ABC-12'},
    {name: 'Pjeshkë e freskët', barCode: '5300002'},
];
const names = (query: string, limit?: number) => searchProducts(products, query, limit).map((p) => p.name);

describe('searchProducts', () => {
    it('matches all words in any place, ignoring accents and case', () => {
        expect(names('eks 250')).toEqual(['Eks Pjeshkë 250 ml']);
        expect(names('PJESHKE')).toHaveLength(2);
    });

    it('matches part of a barcode, ignoring case', () => {
        expect(names('00002')).toEqual(['Pjeshkë e freskët']);
        expect(names('abc')).toEqual(['Qumësht 1L']);
    });

    it('stops at the limit and returns everything for an empty query', () => {
        expect(names('pjeshke', 1)).toHaveLength(1);
        expect(names('  ')).toHaveLength(3);
    });

    it('sees a renamed product', () => {
        expect(searchProducts([{name: 'Ujë', barCode: '1'}], 'uje')).toHaveLength(1);
        expect(searchProducts([{name: 'Lëng', barCode: '1'}], 'uje')).toHaveLength(0);
    });
});
