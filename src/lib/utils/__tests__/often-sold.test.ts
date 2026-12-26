// @vitest-environment jsdom
import {beforeEach, describe, expect, it} from 'vitest';
import type {Product} from '@/types/product';
import {pickQuickProducts, readOftenSold, rememberSold} from '../often-sold';

const product = (id: string, name: string, saleUnit: Product['saleUnit'] = 'piece'): Product => ({
    id, name, barCode: id, price: 1, quantity: 1, saleUnit,
});

beforeEach(() => window.localStorage.clear());

describe('often sold products', () => {
    it('counts a product once per sale', () => {
        rememberSold(['a', 'a', 'b']);
        rememberSold(['a']);
        expect(readOftenSold()).toEqual({a: 2, b: 1});
    });

    it('starts over when the stored value is damaged', () => {
        window.localStorage.setItem('store-console:often-sold', '[oops');
        expect(readOftenSold()).toEqual({});
        rememberSold(['a']);
        expect(readOftenSold()).toEqual({a: 1});
    });

    it('keeps only the 300 most sold', () => {
        rememberSold(['top']);
        rememberSold(['top', ...Array.from({length: 400}, (_, i) => `p${i}`)]);
        const counts = readOftenSold();
        expect(Object.keys(counts)).toHaveLength(300);
        expect(counts.top).toBe(2);
    });

    it('lists most sold first, then goods sold by weight, then by name', () => {
        const products = [product('w', 'Wine'), product('b', 'Bread'), product('t', 'Tomatoes', 'weight'), product('m', 'Milk')];
        expect(pickQuickProducts(products, {m: 3}, 10).map((p) => p.name)).toEqual(['Milk', 'Tomatoes', 'Bread', 'Wine']);
        expect(pickQuickProducts(products, {}, 2)).toHaveLength(2);
        expect(products.map((p) => p.id)).toEqual(['w', 'b', 't', 'm']);
    });
});
