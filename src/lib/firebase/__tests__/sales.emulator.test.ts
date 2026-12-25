import {afterAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {get, ref, remove} from 'firebase/database';
import type {Database} from 'firebase/database';
import {cashierDb, clearData, seed, staffDb, teardownTestEnv} from './emulator-helpers';
import type * as ClientModule from '../client';

const state = vi.hoisted(() => ({db: null as Database | null}));

// vi.mock calls are hoisted above every import in this file by Vitest's
// transform, regardless of where they appear in source order — so the
// static imports of sales.ts/products.ts below are already pointed at the
// emulator by the time they run.
vi.mock('../client', async (importOriginal) => {
    const actual = await importOriginal<typeof ClientModule>();

    return {
        ...actual,
        getDb: () => state.db as Database,
    };
});

import {Product, ProductInput} from "../../../types/product";
import {SaleInput} from "../../../types/sale";
import {createProduct} from "../products";
import {computeStockDeltas} from "../../utils/stock";
import {applyRefundStock, createSale, getSale, RefundExceedsAvailableError, refundSale, SaleNotFoundError} from "../sales";


async function seedProduct(overrides: Partial<ProductInput> = {}): Promise<Product> {
    const input: ProductInput = {
        name: 'Widget',
        barCode: `bc-${Math.random().toString(36).slice(2)}`,
        price: 10,
        purchasePrice: 5,
        quantity: 10,
        saleUnit: 'piece',
        weightUnit: 'kg',
        packageOption: null,
        ...overrides,
    };
    return createProduct(input);
}

function makeSaleInput(overrides: Partial<SaleInput> = {}): SaleInput {
    return {
        date: new Date().toISOString(),
        products: [],
        totalPrice: 0,
        totalQuantity: 0,
        ...overrides,
    };
}

function saleOf(product: Product, quantity: number): SaleInput {
    return makeSaleInput({
        products: [
            {
                idProduct: product.id,
                name: product.name,
                barCode: product.barCode,
                price: 10,
                quantity,
                date: new Date().toISOString(),
            },
        ],
        totalPrice: 10 * quantity,
        totalQuantity: quantity,
    });
}

async function stockOf(product: Product): Promise<number> {
    return (await get(ref(state.db as Database, `products/${product.id}/quantity`))).val() as number;
}

function refundOf(product: Product, quantity: number) {
    return {
        date: new Date().toISOString(),
        amount: 10 * quantity,
        lines: [{idProduct: product.id, name: product.name, quantity, price: 10}],
    };
}

beforeEach(async () => {
    await clearData();
    state.db = await staffDb();
});

afterAll(async () => {
    await teardownTestEnv();
});

describe('createSale — atomic stock decrement (the original P0 bug)', () => {
    it('decrements product stock alongside the sale write', async () => {
        const product = await seedProduct({quantity: 10});

        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 3,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 30,
            totalQuantity: 3,
        });
        const stockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 3, mode: 'piece'}],
            [product],
            -1
        );

        const created = await createSale(sale, stockDeltas);
        expect(created.id).toBeTruthy();

        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(7);
    });

    it('decrements a package line by pieces (quantity * piecesPerPackage), not by package count', async () => {
        const product = await seedProduct({
            quantity: 100,
            packageOption: {piecesPerPackage: 24, packagePrice: 20},
        });

        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 20,
                    purchasePrice: 15,
                    quantity: 2,
                    mode: 'package',
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 40,
            totalQuantity: 2,
        });
        const stockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 2, mode: 'package'}],
            [product],
            -1
        );

        await createSale(sale, stockDeltas);

        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(100 - 2 * 24);
    });

    it('still records a sale that takes stock below zero (oversell), together with the stock change', async () => {
        const product = await seedProduct({quantity: 2});

        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 5,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 50,
            totalQuantity: 5,
        });
        const stockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 5, mode: 'piece'}],
            [product],
            -1
        );

        const created = await createSale(sale, stockDeltas);

        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(-3);

        const saleSnap = await get(ref(state.db as Database, `sale/${created.id}`));
        expect(saleSnap.exists()).toBe(true);
    });

    it('does not write a sale or its stock change twice when retried under the same id', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = saleOf(product, 1);
        const stockDeltas = [{productId: product.id, delta: -1}];

        await createSale(sale, stockDeltas, {saleId: 'fixed-sale-id'});
        await createSale(sale, stockDeltas, {saleId: 'fixed-sale-id', skipIfExists: true});

        expect(await stockOf(product)).toBe(9);
    });

    it('is also safe when the retry could not check first (e.g. from another tab)', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = saleOf(product, 1);
        const stockDeltas = [{productId: product.id, delta: -1}];

        await createSale(sale, stockDeltas, {saleId: 'fixed-sale-id'});
        const again = await createSale(sale, stockDeltas, {saleId: 'fixed-sale-id'});

        expect(again.id).toBe('fixed-sale-id');
        expect(await stockOf(product)).toBe(9);
    });

    it('still saves the sale when one of its products was deleted meanwhile', async () => {
        const kept = await seedProduct({quantity: 10});
        const deleted = await seedProduct({quantity: 10});
        await remove(ref(state.db as Database, `products/${deleted.id}`));

        const created = await createSale(saleOf(kept, 2), [
            {productId: kept.id, delta: -2},
            {productId: deleted.id, delta: -1},
        ]);

        expect(await getSale(created.id)).not.toBeNull();
        expect(await stockOf(kept)).toBe(8);
        expect((await get(ref(state.db as Database, `products/${deleted.id}`))).exists()).toBe(false);
    });

    it('does not store cost prices on the sale', async () => {
        const product = await seedProduct();
        const sale = saleOf(product, 1);
        const created = await createSale({...sale, products: sale.products.map((l) => ({...l, purchasePrice: 5}))}, []);
        expect((await getSale(created.id))?.products[0]).not.toHaveProperty('purchasePrice');
    });

    it('allows a sale that takes stock exactly to zero', async () => {
        const product = await seedProduct({quantity: 3});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 3,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 30,
            totalQuantity: 3,
        });
        const stockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 3, mode: 'piece'}],
            [product],
            -1
        );

        await expect(createSale(sale, stockDeltas)).resolves.toBeDefined();
        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(0);
    });
});

describe('refundSale — atomic restock + over-refund protection (the other original P0 bug + the race fix)', () => {
    it('restocks the product when a refund is processed', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 3,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 30,
            totalQuantity: 3,
        });
        const saleStockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 3, mode: 'piece'}],
            [product],
            -1
        );
        const created = await createSale(sale, saleStockDeltas);

        const refundStockDeltas = computeStockDeltas(
            [{idProduct: product.id, quantity: 2, mode: 'piece'}],
            [product],
            1
        );
        await refundSale(
            created.id,
            {
                date: new Date().toISOString(),
                amount: 20,
                lines: [{idProduct: product.id, name: product.name, quantity: 2, price: 10}],
            },
            refundStockDeltas
        );

        // 10 - 3 (sold) + 2 (refunded) = 9
        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(9);
    });

    it('rejects a refund that exceeds what was actually sold', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 2,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 20,
            totalQuantity: 2,
        });
        const created = await createSale(
            sale,
            computeStockDeltas([{idProduct: product.id, quantity: 2, mode: 'piece'}], [product], -1)
        );

        await expect(
            refundSale(
                created.id,
                {
                    date: new Date().toISOString(),
                    amount: 30,
                    lines: [{idProduct: product.id, name: product.name, quantity: 3, price: 10}], // only 2 were sold
                },
                []
            )
        ).rejects.toThrow(RefundExceedsAvailableError);
    });

    it('allows a second partial refund as long as the combined total stays within what was sold', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 5,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 50,
            totalQuantity: 5,
        });
        const created = await createSale(
            sale,
            computeStockDeltas([{idProduct: product.id, quantity: 5, mode: 'piece'}], [product], -1)
        );

        await refundSale(created.id, {
            date: new Date().toISOString(),
            amount: 20,
            lines: [{idProduct: product.id, name: product.name, quantity: 2, price: 10}],
        }, []);

        // 2 already refunded + 3 more = 5, exactly what was sold — should succeed.
        await expect(
            refundSale(created.id, {
                date: new Date().toISOString(),
                amount: 30,
                lines: [{idProduct: product.id, name: product.name, quantity: 3, price: 10}],
            }, [])
        ).resolves.toBeDefined();
    });

    it('rejects a second refund that would push the combined total over what was sold', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 5,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 50,
            totalQuantity: 5,
        });
        const created = await createSale(
            sale,
            computeStockDeltas([{idProduct: product.id, quantity: 5, mode: 'piece'}], [product], -1)
        );

        await refundSale(created.id, {
            date: new Date().toISOString(),
            amount: 20,
            lines: [{idProduct: product.id, name: product.name, quantity: 2, price: 10}],
        }, []);

        // 2 already refunded + 4 more = 6, exceeds the 5 sold — must reject.
        await expect(
            refundSale(created.id, {
                date: new Date().toISOString(),
                amount: 40,
                lines: [{idProduct: product.id, name: product.name, quantity: 4, price: 10}],
            }, [])
        ).rejects.toThrow(RefundExceedsAvailableError);
    });

    it('prevents two concurrent refunds from jointly over-refunding a sale', async () => {
        const product = await seedProduct({quantity: 10});
        const sale = makeSaleInput({
            products: [
                {
                    idProduct: product.id,
                    name: product.name,
                    barCode: product.barCode,
                    price: 10,
                    purchasePrice: 5,
                    quantity: 3,
                    date: new Date().toISOString(),
                },
            ],
            totalPrice: 30,
            totalQuantity: 3,
        });
        const created = await createSale(
            sale,
            computeStockDeltas([{idProduct: product.id, quantity: 3, mode: 'piece'}], [product], -1)
        );

        const refundAttempt = () =>
            refundSale(
                created.id,
                {
                    date: new Date().toISOString(),
                    amount: 30,
                    // Each concurrent attempt tries to refund ALL 3 sold units.
                    lines: [{idProduct: product.id, name: product.name, quantity: 3, price: 10}],
                },
                []
            );

        const results = await Promise.allSettled([refundAttempt(), refundAttempt()]);
        const succeeded = results.filter((r) => r.status === 'fulfilled');
        const failed = results.filter((r) => r.status === 'rejected');

        // Exactly one of the two concurrent full refunds should win; the
        // other must be rejected by the transaction re-validating against
        // live server data on retry — this is the fix for the TOCTOU race
        // found in the original audit.
        expect(succeeded).toHaveLength(1);
        expect(failed).toHaveLength(1);

        const refundsSnap = await get(ref(state.db as Database, `sale/${created.id}/refunds`));
        const refunds = refundsSnap.exists()
            ? Object.values(refundsSnap.val() as Record<string, {lines: {quantity: number}[]}>)
            : [];
        const totalRefundedQty = refunds.reduce(
            (sum, r) => sum + r.lines.reduce((s, l) => s + l.quantity, 0),
            0
        );
        expect(totalRefundedQty).toBe(3); // never more than what was actually sold
    });

    it('rejects refunding a sale that does not exist, with a dedicated not-found error', async () => {
        await expect(
            refundSale(
                'no-such-sale',
                {
                    date: new Date().toISOString(),
                    amount: 10,
                    lines: [{idProduct: 'p1', name: 'Widget', quantity: 1, price: 10}],
                },
                []
            )
        ).rejects.toThrow(SaleNotFoundError);
    });

    it('records the refund and its restock together, also for a cashier', async () => {
        const product = await seedProduct({quantity: 10});
        const created = await createSale(saleOf(product, 5), [{productId: product.id, delta: -5}]);
        state.db = await cashierDb();

        await refundSale(created.id, refundOf(product, 2), [{productId: product.id, delta: 2}]);

        expect(await stockOf(product)).toBe(7);
        const sale = await getSale(created.id);
        expect(sale?.refunds).toHaveLength(1);
        expect(sale?.refunds?.[0]).not.toHaveProperty('stockApplied');
    });

    it('lets two partial refunds made at the same moment both through, each restocked once', async () => {
        const product = await seedProduct({quantity: 10});
        const created = await createSale(saleOf(product, 5), [{productId: product.id, delta: -5}]);

        await Promise.all([
            refundSale(created.id, refundOf(product, 1), [{productId: product.id, delta: 1}]),
            refundSale(created.id, refundOf(product, 2), [{productId: product.id, delta: 2}]),
        ]);

        expect(await stockOf(product)).toBe(8);
        expect((await getSale(created.id))?.refunds).toHaveLength(2);
    });

    it('still records a refund when the product no longer exists', async () => {
        const product = await seedProduct({quantity: 10});
        const created = await createSale(saleOf(product, 1), [{productId: product.id, delta: -1}]);
        await remove(ref(state.db as Database, `products/${product.id}`));

        await refundSale(created.id, refundOf(product, 1), [{productId: product.id, delta: 1}]);

        expect((await getSale(created.id))?.refunds).toHaveLength(1);
    });

    it('counts refunds made with an older version (without a running total)', async () => {
        const product = await seedProduct({quantity: 10});
        await seed(async (adminDb) => {
            await adminDb.ref('sale/old').set({
                ...saleOf(product, 3),
                refunds: {r0: refundOf(product, 2)},
            });
        });

        await expect(refundSale('old', refundOf(product, 2), [])).rejects.toThrow(RefundExceedsAvailableError);
        await expect(refundSale('old', refundOf(product, 1), [])).resolves.toBeDefined();
        const raw = await get(ref(state.db as Database, 'sale/old/refundedTotal'));
        expect(raw.val()).toBe(30);
    });

    it('finishes an older refund\u2019s restock exactly once, even from two devices', async () => {
        const product = await seedProduct({quantity: 10});
        await seed(async (adminDb) => {
            await adminDb.ref('sale/old').set({
                ...saleOf(product, 3),
                refunds: {
                    r0: {
                        ...refundOf(product, 2),
                        stockApplied: false,
                        stockDeltas: [{productId: product.id, delta: 2}],
                    },
                },
            });
        });

        await Promise.all([applyRefundStock('old', 'r0'), applyRefundStock('old', 'r0')]);

        expect(await stockOf(product)).toBe(12);
    });
});
