// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import type {Product} from '@/types/product';

const products: Product[] = [
    {id: 'p1', name: 'Milk 1L', barCode: '1111111', price: 1, purchasePrice: 0.5, quantity: 10, saleUnit: 'piece', weightUnit: 'kg', packageOption: null, createdAt: '', updatedAt: ''},
    {id: 'p2', name: 'Milk 2L', barCode: '2222222', price: 2, purchasePrice: 1, quantity: 10, saleUnit: 'piece', weightUnit: 'kg', packageOption: null, createdAt: '', updatedAt: ''},
];

vi.mock('@/hooks/use-products', () => ({
    useProducts: () => ({data: products}),
    useBarcodeIndex: () => new Map(products.map((p) => [p.barCode, p])),
    useCreateProduct: () => ({mutateAsync: vi.fn(), isPending: false}),
}));
vi.mock('@/hooks/use-sales', () => ({useCreateSale: () => ({mutateAsync: vi.fn()})}));
vi.mock('@/lib/firebase/sales', () => ({newSaleId: () => 'sale-1'}));
vi.mock('@/lib/utils/feedback', () => ({playScanSuccess: vi.fn(), playScanError: vi.fn()}));
vi.mock('sonner', () => ({toast: {success: vi.fn(), error: vi.fn(), info: vi.fn()}}));

import {PosScreen} from '../pos-screen';
import {useCartStore} from '@/stores/cart-store';

function renderPos() {
    const client = new QueryClient();
    return render(
        <QueryClientProvider client={client}>
            <PosScreen/>
        </QueryClientProvider>
    );
}

beforeEach(() => {
    window.matchMedia = window.matchMedia ?? ((() => ({matches: false, addEventListener() {}, removeEventListener() {}})) as never);
    useCartStore.getState().clear();
});
afterEach(() => cleanup());

describe('POS search box — keyboard', () => {
    it('moves through suggestions with the arrow keys and adds the highlighted one with Enter', () => {
        renderPos();
        const input = screen.getByRole('combobox', {name: 'Scan or search product'});

        fireEvent.change(input, {target: {value: 'milk'}});
        expect(screen.getAllByRole('option')).toHaveLength(2);

        fireEvent.keyDown(input, {key: 'ArrowDown'});
        fireEvent.keyDown(input, {key: 'ArrowDown'});
        const options = screen.getAllByRole('option');
        expect(options[1]?.getAttribute('aria-selected')).toBe('true');
        expect(input.getAttribute('aria-activedescendant')).toBe('pos-suggestion-p2');

        fireEvent.keyDown(input, {key: 'Enter'});
        expect(useCartStore.getState().items.map((i) => i.productId)).toEqual(['p2']);
    });

    it('closes the list with Escape', () => {
        renderPos();
        const input = screen.getByRole('combobox', {name: 'Scan or search product'});
        fireEvent.change(input, {target: {value: 'milk'}});
        fireEvent.keyDown(input, {key: 'Escape'});
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        expect(input.getAttribute('aria-expanded')).toBe('false');
    });

    it('still adds by exact barcode with Enter when nothing is highlighted', () => {
        renderPos();
        const input = screen.getByRole('combobox', {name: 'Scan or search product'});
        fireEvent.change(input, {target: {value: '1111111'}});
        fireEvent.keyDown(input, {key: 'Enter'});
        expect(useCartStore.getState().items.map((i) => i.productId)).toEqual(['p1']);
    });
});

describe('POS quick products', () => {
    it('adds a product with one tap', () => {
        renderPos();
        fireEvent.click(screen.getByRole('button', {name: /^Milk 2L/}));
        fireEvent.click(screen.getByRole('button', {name: /^Milk 2L/}));
        expect(useCartStore.getState().items).toMatchObject([{productId: 'p2', quantity: 2}]);
    });
});

describe('POS total', () => {
    it('can only take payment once something is in the sale', () => {
        renderPos();
        const pay = screen.getByRole('button', {name: /Take payment/}) as HTMLButtonElement;
        expect(pay.disabled).toBe(true);
        fireEvent.click(screen.getByRole('button', {name: /^Milk 1L/}));
        expect(pay.disabled).toBe(false);
    });
});
