import {describe, expect, it} from 'vitest';
import {buildProductUpdate} from '../product-update';
import type {Product, ProductInput} from '@/types/product';

const product: Product = {
    id: 'p1',
    name: 'Milk',
    barCode: '123',
    price: 2,
    purchasePrice: 1,
    quantity: 10,
    saleUnit: 'piece',
    weightUnit: 'kg',
    packageOption: {piecesPerPackage: 6, packagePrice: 10},
};
const {id: _id, ...unchanged} = product;
const edited = (changes: Partial<ProductInput>): ProductInput => ({...unchanged, ...changes});

describe('buildProductUpdate', () => {
    it('is empty when nothing changed', () => {
        expect(buildProductUpdate(product, edited({}))).toEqual({});
    });

    it('does not mention stock when only the name changed', () => {
        expect(buildProductUpdate(product, edited({name: 'Milk 1L'}))).toEqual({name: 'Milk 1L'});
    });

    it('sends stock as a difference, without float noise', () => {
        expect(buildProductUpdate(product, edited({quantity: 7}))).toEqual({quantityDelta: -3});
        expect(buildProductUpdate({...product, quantity: 0.1}, edited({quantity: 0.3}))).toEqual({quantityDelta: 0.2});
        expect(buildProductUpdate({...product, quantity: -3}, edited({quantity: 5}))).toEqual({quantityDelta: 8});
    });

    it('sends a changed or removed package option', () => {
        expect(buildProductUpdate(product, edited({packageOption: null}))).toEqual({packageOption: null});
        const packageOption = {piecesPerPackage: 6, packagePrice: 9};
        expect(buildProductUpdate(product, edited({packageOption}))).toEqual({packageOption});
    });

    it('ignores the cost when the form did not include it (cashiers)', () => {
        const {purchasePrice: _cost, ...withoutCost} = unchanged;
        expect(buildProductUpdate(product, withoutCost)).toEqual({});
        expect(buildProductUpdate(product, edited({purchasePrice: 1.2}))).toEqual({purchasePrice: 1.2});
    });
});
