import {beforeEach, describe, expect, it, vi} from 'vitest';

const db = vi.hoisted(() => ({
    update: vi.fn(),
    get: vi.fn(),
}));

vi.mock('firebase/database', () => ({
    child: (_parent: unknown, path: string) => ({path}),
    endAt: vi.fn(),
    get: db.get,
    increment: (n: number) => ({increment: n}),
    orderByChild: vi.fn(),
    push: () => ({key: 'generated-key'}),
    query: vi.fn(),
    ref: (_db: unknown, path?: string) => ({path}),
    remove: vi.fn(),
    runTransaction: vi.fn(),
    set: vi.fn(),
    startAt: vi.fn(),
    update: db.update,
}));

vi.mock('../client', () => ({
    getDb: () => ({}),
    FirebaseUnavailableError: class FirebaseUnavailableError extends Error {},
}));

import {createSale, isSaleInFlight} from '../sales';

const sale = {date: '2026-01-01T10:00:00.000Z', products: [], totalPrice: 10, totalQuantity: 1};

beforeEach(() => {
    db.update.mockReset();
    db.get.mockReset();
});

describe('createSale — duplicate protection', () => {
    it('sends only one write while an attempt for the same sale id is still pending', async () => {
        let resolveWrite!: () => void;
        db.update.mockReturnValue(new Promise<void>((r) => (resolveWrite = r)));

        const first = createSale(sale, [{productId: 'p1', delta: -1}], {saleId: 's1'});
        const second = createSale(sale, [{productId: 'p1', delta: -1}], {saleId: 's1', skipIfExists: true});
        await Promise.resolve();
        await Promise.resolve();

        expect(isSaleInFlight('s1')).toBe(true);
        resolveWrite();
        await Promise.all([first, second]);

        expect(db.update).toHaveBeenCalledTimes(1);
        expect(isSaleInFlight('s1')).toBe(false);
    });

    it('skips the write (and its stock change) when the sale already exists on the server', async () => {
        db.get.mockResolvedValue({exists: () => true, val: () => sale});

        const result = await createSale(sale, [{productId: 'p1', delta: -1}], {saleId: 's2', skipIfExists: true});

        expect(db.update).not.toHaveBeenCalled();
        expect(result.id).toBe('s2');
    });

    it('writes the sale and stock under the given id when it does not exist yet', async () => {
        db.get.mockResolvedValue({exists: () => false, val: () => null});
        db.update.mockResolvedValue(undefined);

        await createSale(sale, [{productId: 'p1', delta: -2}], {saleId: 's3', skipIfExists: true});

        expect(db.update).toHaveBeenCalledWith(expect.anything(), {
            'sale/s3': sale,
            'products/p1/quantity': {increment: -2},
        });
    });

    it('uses a freshly generated key when no id is given', async () => {
        db.update.mockResolvedValue(undefined);
        const result = await createSale(sale, []);
        expect(result.id).toBe('generated-key');
    });
});
