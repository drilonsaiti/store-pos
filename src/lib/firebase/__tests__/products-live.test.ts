import {beforeEach, describe, expect, it, vi} from 'vitest';
import type {Product} from '@/types/product';

const server = vi.hoisted(() => ({
    subscribe: vi.fn(),
    unsubscribe: vi.fn(),
    push: (_products: unknown[]) => {},
    fail: (_error: Error) => {},
}));

vi.mock('../products', () => ({
    subscribeToProducts: (onChange: (p: unknown[]) => void, onError: (e: Error) => void) => {
        server.subscribe();
        server.push = onChange;
        server.fail = onError;
        return server.unsubscribe;
    },
}));

import {getLiveProducts, onLiveProducts, startLiveProducts, stopLiveProducts} from '../products-live';

const milk = {id: 'p1', name: 'Milk'} as Product;

beforeEach(() => {
    stopLiveProducts();
    server.subscribe.mockClear();
    server.unsubscribe.mockClear();
});

describe('live products — one download for the whole app', () => {
    it('shares one listener between pages and queries', async () => {
        startLiveProducts(); // first page
        const first = getLiveProducts();
        const second = getLiveProducts();
        server.push([milk]);
        startLiveProducts(); // next page

        expect(await first).toEqual([milk]);
        expect(await second).toEqual([milk]);
        expect(await getLiveProducts()).toEqual([milk]);
        expect(server.subscribe).toHaveBeenCalledTimes(1);
        expect(server.unsubscribe).not.toHaveBeenCalled();
    });

    it('passes on later changes until unsubscribed', () => {
        const listener = vi.fn();
        const off = onLiveProducts(listener);
        startLiveProducts();
        server.push([milk]);
        off();
        server.push([]);
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it('reports a refused listener and can start again', async () => {
        const waiting = getLiveProducts();
        server.fail(new Error('Permission denied'));
        await expect(waiting).rejects.toThrow('Permission denied');

        const retry = getLiveProducts();
        server.push([milk]);
        expect(await retry).toEqual([milk]);
        expect(server.subscribe).toHaveBeenCalledTimes(2);
    });

    it('forgets the products on sign-out', async () => {
        startLiveProducts();
        server.push([milk]);
        stopLiveProducts();
        expect(server.unsubscribe).toHaveBeenCalledTimes(1);

        const listener = vi.fn();
        onLiveProducts(listener)();
        expect(listener).not.toHaveBeenCalled();
    });
});
