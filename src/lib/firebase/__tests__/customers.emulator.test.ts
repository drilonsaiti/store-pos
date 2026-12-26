import {afterAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {get, increment, ref, set, update} from 'firebase/database';
import type {Database} from 'firebase/database';
import {assertFails, assertSucceeds, cashierDb, clearData, nonStaffDb, staffDb, teardownTestEnv} from './emulator-helpers';
import type * as ClientModule from '../client';

const state = vi.hoisted(() => ({db: null as Database | null}));
vi.mock('../client', async (importOriginal) => ({
    ...(await importOriginal<typeof ClientModule>()),
    getDb: () => state.db as Database,
}));

import type {SaleInput} from '@/types/sale';
import {getCashCountsUntil, saveCashCount} from '../cash-counts';
import {
    addTabEntry,
    createCustomer,
    deleteCustomer,
    getCustomer,
    getTabEntries,
    getTabEntriesBetween,
    newTabEntryId,
    updateCustomer,
} from '../customers';
import {createSale, deleteSale, getSale, getSalesRefundedSince, newSaleId, refundSale} from '../sales';

const NOW = '2026-12-25T10:00:00.000Z';
const db = () => state.db as Database;
const read = async (path: string) => (await get(ref(db(), path))).val();

function laterSale(customerId: string, total: number, extra: Partial<SaleInput> = {}): SaleInput {
    return {
        date: NOW,
        products: [{idProduct: 'p', name: 'Milk', barCode: '1', price: total, quantity: 1, date: NOW, mode: 'piece'}],
        totalPrice: total,
        totalQuantity: 1,
        paymentMethod: 'later',
        customerId,
        customerName: 'Arben',
        ...extra,
    };
}
const lines = (total: number) => [{idProduct: 'p', name: 'Milk', quantity: 1, price: total, mode: 'piece' as const}];
const payment = (customerId: string, amount: number) => ({
    customerId, date: NOW, type: 'payment' as const, amount, method: 'cash' as const,
});

beforeEach(async () => {
    await clearData();
    state.db = await cashierDb();
});
afterAll(() => teardownTestEnv());

describe('buying now and paying later', () => {
    it('puts the sale on the balance, and payments and returns take it off', async () => {
        const {id} = await createCustomer({name: ' Arben ', phone: '070 123 456'});
        const first = await createSale(laterSale(id, 300));
        await createSale(laterSale(id, 120.5));
        expect(await getCustomer(id)).toMatchObject({name: 'Arben', phone: '070 123 456', balance: 420.5});

        await addTabEntry(newTabEntryId(), payment(id, -200));
        await refundSale(first.id, {date: NOW, lines: lines(300), amount: 300});
        expect((await getCustomer(id))?.balance).toBeCloseTo(-79.5);

        const entries = await getTabEntries(id);
        expect(entries.map((e) => e.type).sort()).toEqual(['payment', 'refund', 'sale', 'sale']);
        expect(entries.reduce((sum, e) => sum + e.amount, 0)).toBeCloseTo(-79.5);
    });

    it('counts a sale once when it is sent twice', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        const saleId = newSaleId();
        await createSale(laterSale(id, 100), [], {saleId});
        await createSale(laterSale(id, 100), [], {saleId, skipIfExists: true});
        await createSale(laterSale(id, 100), [], {saleId});
        expect((await getCustomer(id))?.balance).toBe(100);
    });

    it('counts a payment once when it is sent twice', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        await createSale(laterSale(id, 100));
        const entryId = newTabEntryId();
        await addTabEntry(entryId, payment(id, -40));
        await addTabEntry(entryId, payment(id, -40));
        expect((await getCustomer(id))?.balance).toBe(60);
    });

    it('stays right when ten registers sell to the same person at once', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        await Promise.all(Array.from({length: 10}, (_, i) => createSale(laterSale(id, 10 + i))));
        expect((await getCustomer(id))?.balance).toBe(145);
        expect(await getTabEntries(id)).toHaveLength(10);
    });

    it('saves nothing at all when the customer does not exist', async () => {
        await expect(createSale(laterSale('nobody', 100))).rejects.toMatchObject({code: 'PERMISSION_DENIED'});
        expect(await read('sale')).toBeNull();
        expect(await read('tabEntries')).toBeNull();
    });

    it('takes a deleted sale off the balance, less what was already returned', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        const sale = await createSale(laterSale(id, 100));
        await refundSale(sale.id, {date: NOW, lines: lines(100), amount: 30});
        state.db = await staffDb();
        await deleteSale(sale);
        expect(await getSale(sale.id)).toBeNull();
        expect((await getCustomer(id))?.balance).toBe(0);
    });

    it('finds the entries of one day', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        await createSale(laterSale(id, 100));
        await addTabEntry(newTabEntryId(), {...payment(id, -10), date: '2026-12-26T09:00:00.000Z'});
        const day = await getTabEntriesBetween('2026-12-26T00:00:00.000Z', '2026-12-26T23:59:59.999Z');
        expect(day.map((e) => e.amount)).toEqual([-10]);
    });
});

describe('what the database refuses', () => {
    async function owing(amount: number) {
        const {id} = await createCustomer({name: 'Arben'});
        await createSale(laterSale(id, amount));
        return id;
    }

    it('changing a balance without an entry', async () => {
        const id = await owing(500);
        await assertFails(set(ref(db(), `customers/${id}/balance`), 0));
        await assertFails(update(ref(db(), `customers/${id}`), {balance: increment(-500)}));
        await assertFails(set(ref(db(), `customers/${id}`), {name: 'Arben', balance: 0}));
        expect((await getCustomer(id))?.balance).toBe(500);
    });

    it('an entry that does not match the balance change', async () => {
        const id = await owing(500);
        const e = newTabEntryId();
        await assertFails(
            update(ref(db()), {
                [`tabEntries/${e}`]: payment(id, -1),
                [`customers/${id}/balance`]: increment(-500),
                [`customers/${id}/lastEntryId`]: e,
            })
        );
        await assertFails(set(ref(db(), `tabEntries/${e}`), payment(id, -500)));
    });

    it('using an old entry again, or changing or removing one', async () => {
        const id = await owing(500);
        const e = newTabEntryId();
        await addTabEntry(e, payment(id, -100));
        await assertFails(update(ref(db(), `customers/${id}`), {balance: increment(-100), lastEntryId: e}));
        await assertFails(set(ref(db(), `tabEntries/${e}/amount`), -400));
        await assertFails(set(ref(db(), `tabEntries/${e}`), null));
    });

    it('a "payment" that raises the balance, or a sale entry without its sale', async () => {
        const id = await owing(500);
        await expect(addTabEntry(newTabEntryId(), payment(id, 50))).rejects.toBeTruthy();
        await expect(
            addTabEntry(newTabEntryId(), {customerId: id, date: NOW, type: 'sale', amount: 900})
        ).rejects.toBeTruthy();
        expect((await getCustomer(id))?.balance).toBe(500);
    });

    it('a "pay later" sale that is not put on the balance', async () => {
        const id = await owing(500);
        await assertFails(set(ref(db(), `sale/${newSaleId()}`), laterSale(id, 70)));
    });

    it('a refund of such a sale that leaves the balance alone', async () => {
        const {id} = await createCustomer({name: 'Arben'});
        const sale = await createSale(laterSale(id, 100));
        await assertFails(
            update(ref(db(), `sale/${sale.id}`), {
                'refunds/r1': {date: NOW, lines: lines(100), amount: 100},
                refundedTotal: 100,
                lastRefundId: 'r1',
            })
        );
    });

    it('corrections by a cashier, but not by the owner', async () => {
        const id = await owing(500);
        const correction = {customerId: id, date: NOW, type: 'correction' as const, amount: -500, note: 'Written off'};
        await expect(addTabEntry(newTabEntryId(), correction)).rejects.toMatchObject({code: 'PERMISSION_DENIED'});
        state.db = await staffDb();
        await addTabEntry(newTabEntryId(), correction);
        expect((await getCustomer(id))?.balance).toBe(0);
    });

    it('deleting a customer who owes money, or as a cashier', async () => {
        const id = await owing(500);
        const settled = await createCustomer({name: 'Teuta'});
        await expect(deleteCustomer(settled.id)).rejects.toMatchObject({code: 'PERMISSION_DENIED'});
        state.db = await staffDb();
        await expect(deleteCustomer(id)).rejects.toMatchObject({code: 'PERMISSION_DENIED'});
        await deleteCustomer(settled.id);
        expect(await getCustomer(settled.id)).toBeNull();
    });

    it('a new customer who starts with a balance', async () => {
        await assertFails(set(ref(db(), 'customers/x'), {name: 'X', balance: -1000}));
    });

    it('everything, for people who are not staff', async () => {
        const id = await owing(500);
        const outsider = await nonStaffDb();
        for (const path of ['customers', 'tabEntries', 'cashCounts']) await assertFails(get(ref(outsider, path)));
        await assertFails(set(ref(outsider, `customers/${id}/name`), 'Hacked'));
    });
});

describe('customers', () => {
    it('can be edited without touching the balance', async () => {
        const {id} = await createCustomer({name: 'Arben', phone: '1'});
        await createSale(laterSale(id, 50));
        await updateCustomer(id, {name: 'Arben K.', phone: '', note: 'Pays on the 1st'});
        const saved = await getCustomer(id);
        expect(saved).toMatchObject({name: 'Arben K.', note: 'Pays on the 1st', balance: 50});
        expect(saved).not.toHaveProperty('phone');
    });
});

describe('card sales, discounts and refunds by day', () => {
    const plain: SaleInput = {date: NOW, products: laterSale('x', 100).products, totalPrice: 100, totalQuantity: 1};

    it('accepts card and discount, and refuses unknown methods', async () => {
        await createSale({...plain, totalPrice: 90, discount: 10, paymentMethod: 'card'});
        await assertFails(set(ref(db(), `sale/${newSaleId()}`), {...plain, paymentMethod: 'gold'}));
        await assertFails(set(ref(db(), `sale/${newSaleId()}`), {...plain, discount: -5}));
        await assertFails(set(ref(db(), `sale/${newSaleId()}`), {...plain, customerId: 'x'}));
    });

    it('never refunds more than what was paid after the discount', async () => {
        const sale = await createSale({...plain, totalPrice: 90, discount: 10});
        await expect(refundSale(sale.id, {date: NOW, lines: lines(100), amount: 100})).rejects.toBeTruthy();
        await refundSale(sale.id, {date: NOW, lines: lines(100), amount: 90});
    });

    it('finds refunds by the day they were given, however old the sale is', async () => {
        const old = await createSale({...plain, date: '2024-01-01T10:00:00.000Z'});
        await createSale(plain);
        await refundSale(old.id, {date: NOW, lines: lines(100), amount: 100});
        const found = await getSalesRefundedSince('2026-12-25T00:00:00.000Z');
        expect(found.map((s) => s.id)).toEqual([old.id]);
    });
});

describe('cash counts', () => {
    const count = (day: string, counted: number) => ({day, at: `${day}T20:00:00.000Z`, start: 1000, expected: 5000, counted, left: 800});

    it('come back newest first, and later days are left out', async () => {
        await saveCashCount(count('2026-12-23', 5000));
        await saveCashCount(count('2026-12-24', 4990));
        await saveCashCount(count('2026-12-26', 5000));
        expect((await getCashCountsUntil('2026-12-25')).map((c) => [c.day, c.counted])).toEqual([
            ['2026-12-24', 4990],
            ['2026-12-23', 5000],
        ]);
    });

    it('cannot be changed or removed by a cashier', async () => {
        await assertSucceeds(set(ref(db(), 'cashCounts/c1'), count('2026-12-25', 4000)));
        await assertFails(set(ref(db(), 'cashCounts/c1/counted'), 5000));
        await assertFails(set(ref(db(), 'cashCounts/c1'), null));
        state.db = await staffDb();
        await assertSucceeds(set(ref(db(), 'cashCounts/c1'), null));
    });
});
