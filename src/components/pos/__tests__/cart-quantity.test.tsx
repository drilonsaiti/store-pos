// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {Cart} from '../cart';
import {useCartStore} from '@/stores/cart-store';
import type {Product} from '@/types/product';

const cheese: Product = {id: 'c', name: 'Cheese', barCode: '1', price: 390, quantity: 10, saleUnit: 'weight', weightUnit: 'kg'};
const milk: Product = {id: 'm', name: 'Milk', barCode: '2', price: 60, quantity: 10, saleUnit: 'piece'};

const quantities = () => Object.fromEntries(useCartStore.getState().items.map((i) => [i.productId, i.quantity]));

beforeEach(() => {
    const cart = useCartStore.getState();
    cart.clear();
    cart.addLine({product: cheese, mode: 'weight', quantity: 1, unitPrice: 390, unitLabel: 'kg'});
    cart.addProduct(milk);
    render(<Cart products={[cheese, milk]}/>);
});
afterEach(() => cleanup());

describe('typing a quantity in the sale', () => {
    it('does not remove the line while "0.5" is being typed', () => {
        const input = screen.getByLabelText('Quantity of Cheese') as HTMLInputElement;
        for (const value of ['', '0', '0.', '0.5']) {
            fireEvent.change(input, {target: {value}});
            expect(quantities()).toHaveProperty('c');
        }
        expect(quantities().c).toBe(0.5);
    });

    it('goes back to the last quantity when the box is left empty', () => {
        const input = screen.getByLabelText('Quantity of Milk') as HTMLInputElement;
        fireEvent.change(input, {target: {value: '12'}});
        fireEvent.change(input, {target: {value: ''}});
        expect(input.value).toBe('');
        fireEvent.blur(input);
        expect(input.value).toBe('12');
        expect(quantities().m).toBe(12);
    });

    it('still removes a line with its own button', () => {
        fireEvent.click(screen.getByLabelText('Remove Milk from cart'));
        expect(quantities()).toEqual({c: 1});
    });
});
