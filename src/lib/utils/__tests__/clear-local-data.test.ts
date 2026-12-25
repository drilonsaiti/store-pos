import {beforeEach, describe, expect, it} from 'vitest';
import {clearLocalAppData} from '../clear-local-data';

beforeEach(() => {
    window.localStorage.clear();
});

describe('clearLocalAppData (sign-out cleanup)', () => {
    it('removes cached business data', () => {
        window.localStorage.setItem('store-console:query-cache', '{"products":[]}');
        window.localStorage.setItem('store-console:current-employee', '{"id":"e1","name":"A"}');
        window.localStorage.setItem('store-console:cart', '{"items":[]}');

        clearLocalAppData();

        expect(window.localStorage.getItem('store-console:query-cache')).toBeNull();
        expect(window.localStorage.getItem('store-console:current-employee')).toBeNull();
        expect(window.localStorage.getItem('store-console:cart')).toBeNull();
    });

    it('keeps unsynced offline sales — they exist nowhere else yet', () => {
        window.localStorage.setItem('store-console:offline-sale-queue', '[{"localId":"1"}]');

        clearLocalAppData();

        expect(window.localStorage.getItem('store-console:offline-sale-queue')).toBe('[{"localId":"1"}]');
    });

    it('keeps held sales and per-device settings', () => {
        window.localStorage.setItem('store-console:held-sales', '[]');
        window.localStorage.setItem('store-console:currency', 'EUR');
        window.localStorage.setItem('store-console:low-stock-threshold', '5');
        window.localStorage.setItem('store-console:scanner-engine', 'zxing');

        clearLocalAppData();

        expect(window.localStorage.getItem('store-console:held-sales')).toBe('[]');
        expect(window.localStorage.getItem('store-console:currency')).toBe('EUR');
        expect(window.localStorage.getItem('store-console:low-stock-threshold')).toBe('5');
        expect(window.localStorage.getItem('store-console:scanner-engine')).toBe('zxing');
    });

    it('leaves other apps\u2019 keys alone', () => {
        window.localStorage.setItem('other-app:token', 'x');
        clearLocalAppData();
        expect(window.localStorage.getItem('other-app:token')).toBe('x');
    });
});
