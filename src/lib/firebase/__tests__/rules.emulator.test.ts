import {afterAll, beforeEach, describe, expect, it} from 'vitest';
import {
    anonDb,
    cashierDb,
    assertFails,
    assertSucceeds,
    clearData,
    nonStaffDb,
    seed,
    staffDb,
    teardownTestEnv,
} from './emulator-helpers';

afterAll(async () => {
    await teardownTestEnv();
});

beforeEach(async () => {
    await clearData();
});

describe('products/, sale/, employees/ — auth boundary', () => {
    it('denies an unauthenticated read of products', async () => {
        const db = await anonDb();

        await assertFails(
            db.ref('products').once('value'),
        );
    });

    it('denies an unauthenticated write to products', async () => {
        const db = await anonDb();

        await assertFails(
            db.ref('products/p1').set({
                name: 'Widget',
            }),
        );
    });

    it('denies read/write for an authenticated user who is not on the staff allowlist', async () => {
        const db = await nonStaffDb();

        await assertFails(
            db.ref('products').once('value'),
        );

        await assertFails(
            db.ref('products/p1').set({
                name: 'Widget',
            }),
        );
    });

    it('allows read/write for an authenticated user who IS on the staff allowlist', async () => {
        const db = await staffDb();

        await assertSucceeds(
            db.ref('products').once('value'),
        );

        await assertSucceeds(
            db.ref('products/p1').set({
                name: 'Widget',
                barCode: '123456',
                price: 10,
                quantity: 10,
                saleUnit: 'piece',
            }),
        );
    });

    it('does not let a client read the staff allowlist itself', async () => {
        // staff/ has .read/.write: false at the top of the rules — even a
        // staff member shouldn't be able to read or edit the allowlist
        // from the client.
        const db = await staffDb();

        await assertFails(
            db.ref('staff').once('value'),
        );
    });
});

describe('products/$id — field validation', () => {
    function validProduct(overrides: Record<string, unknown> = {}) {
        return {
            name: 'Widget',
            barCode: '123456',
            price: 10,
            quantity: 10,
            saleUnit: 'piece',
            ...overrides,
        };
    }

    it('accepts a well-formed product', async () => {
        const db = await staffDb();

        await assertSucceeds(
            db.ref('products/p1').set(
                validProduct(),
            ),
        );
    });

    it('rejects a negative price', async () => {
        const db = await staffDb();

        await assertFails(
            db.ref('products/p1').set(
                validProduct({
                    price: -1,
                }),
            ),
        );
    });

    it('allows a negative quantity (stock can be oversold through a count lag)', async () => {
        const db = await staffDb();

        await assertSucceeds(
            db.ref('products/p1').set(
                validProduct({
                    quantity: -1,
                }),
            ),
        );
    });

    it('rejects a cost price on the product itself (costs are owner-only, in productCosts/)', async () => {
        const db = await staffDb();

        await assertFails(
            db.ref('products/p1').set(
                validProduct({
                    purchasePrice: 5,
                }),
            ),
        );
    });

    it('rejects a product missing a required field', async () => {
        const db = await staffDb();

        const {name, ...withoutName} = validProduct();

        void name;

        await assertFails(
            db.ref('products/p1').set(withoutName),
        );
    });

    it('rejects an invalid saleUnit value', async () => {
        const db = await staffDb();

        await assertFails(
            db.ref('products/p1').set(
                validProduct({
                    saleUnit: 'litres',
                }),
            ),
        );
    });

    it('allows a zero price/quantity (free sample / out of stock), not just positive values', async () => {
        const db = await staffDb();

        await assertSucceeds(
            db.ref('products/p1').set(
                validProduct({
                    price: 0,
                    quantity: 0,
                }),
            ),
        );
    });

    it('allows a decrement that takes stock below zero', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb.ref('products/p1').set(
                validProduct({
                    quantity: 2,
                }),
            );
        });

        await assertSucceeds(
            db.ref('products/p1/quantity').set(-3),
        );
    });

    it('allows a decrement that stays at or above zero', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb.ref('products/p1').set(
                validProduct({
                    quantity: 5,
                }),
            );
        });

        await assertSucceeds(
            db.ref('products/p1/quantity').set(0),
        );
    });
});

describe('barcodes/$barCode — uniqueness index', () => {
    it('allows claiming a barcode that has no existing owner', async () => {
        const db = await staffDb();

        await assertSucceeds(
            db.ref('barcodes/111').set('product-a'),
        );
    });

    it('rejects claiming a barcode already owned by a different product', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb
                .ref('barcodes/111')
                .set('product-a');
        });

        await assertFails(
            db.ref('barcodes/111').set('product-b'),
        );
    });

    it('allows re-writing the same owner for a barcode (idempotent claim)', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb
                .ref('barcodes/111')
                .set('product-a');
        });

        await assertSucceeds(
            db.ref('barcodes/111').set('product-a'),
        );
    });

    it('allows releasing a claim (deleting it) so the barcode can be reused', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb
                .ref('barcodes/111')
                .set('product-a');
        });

        await assertSucceeds(
            db.ref('barcodes/111').remove(),
        );

        await assertSucceeds(
            db.ref('barcodes/111').set('product-b'),
        );
    });
});

describe('sale/$id — field validation', () => {
    it('rejects a negative totalPrice', async () => {
        const db = await staffDb();

        await assertFails(
            db.ref('sale/s1').set({
                date: new Date().toISOString(),
                products: [],
                totalPrice: -10,
                totalQuantity: 0,
            }),
        );
    });

    it('rejects a refund line with a negative quantity', async () => {
        const db = await staffDb();

        await seed(async (adminDb) => {
            await adminDb.ref('sale/s1').set({
                date: new Date().toISOString(),
                products: [
                    {
                        idProduct: 'p1',
                        name: 'Widget',
                        price: 10,
                        quantity: 1,
                    },
                ],
                totalPrice: 10,
                totalQuantity: 1,
            });
        });

        await assertFails(
            db.ref('sale/s1/refunds/r1').set({
                date: new Date().toISOString(),
                amount: 10,
                lines: [
                    {
                        idProduct: 'p1',
                        name: 'Widget',
                        price: 10,
                        quantity: -1,
                    },
                ],
            }),
        );
    });
});

describe('employees/$id — field validation', () => {
    it('accepts an employee and only a flag that a PIN is set', async () => {
        const db = await staffDb();
        await assertSucceeds(db.ref('employees/e1').set({name: 'Ana', active: true, hasPin: true}));
    });

    it('rejects a PIN or its hash on the employee, where all staff can read it', async () => {
        const db = await staffDb();
        await assertFails(db.ref('employees/e1').set({name: 'Ana', active: true, pin: '1234'}));
        await assertFails(db.ref('employees/e1').set({name: 'Ana', active: true, pinHash: 'a'.repeat(64)}));
    });
});

const validSale = (overrides: Record<string, unknown> = {}) => ({
    date: '2026-12-25T10:00:00.000Z',
    totalPrice: 100,
    totalQuantity: 1,
    employeeName: 'Ana',
    products: [{idProduct: 'p1', name: 'Widget', barCode: '123456', price: 100, quantity: 1, mode: 'piece'}],
    ...overrides,
});

const widget = {name: 'Widget', barCode: '123456', price: 10, quantity: 10, saleUnit: 'piece'};

describe('staff access', () => {
    it('lets a staff member read their own staff entry, and only their own', async () => {
        const db = await cashierDb('cashier-1');
        await staffDb('owner-1');
        await assertSucceeds(db.ref('staff/cashier-1').once('value'));
        await assertFails(db.ref('staff/owner-1').once('value'));
    });

    it('lets a signed-in user who is not staff read their (missing) entry', async () => {
        const db = await nonStaffDb('newcomer');
        await assertSucceeds(db.ref('staff/newcomer').once('value'));
    });

    it('gives no access when the staff entry is set to false', async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('staff/former').set(false);
            await adminDb.ref('sale/s1').set(validSale());
        });
        const db = await nonStaffDb('former');
        await assertFails(db.ref('sale').once('value'));
        await assertFails(db.ref('products').once('value'));
        await assertFails(db.ref('sale/s2').set(validSale()));
    });
});

describe('products — owner vs cashier', () => {
    beforeEach(async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('products/p1').set({
                ...widget,
                weightUnit: 'g',
                packageOption: {piecesPerPackage: 6, packagePrice: 50},
            });
            await adminDb.ref('barcodes/123456').set('p1');
        });
    });

    it('lets a cashier add a product, rename one and correct its stock', async () => {
        const db = await cashierDb();
        await assertSucceeds(db.ref('products/p2').set({...widget, barCode: '999'}));
        await assertSucceeds(db.ref('products/p1/name').set('Widget XL'));
        await assertSucceeds(db.ref('products/p1/quantity').set(3));
    });

    it('does not let a cashier change what a product costs or how it is scanned', async () => {
        const db = await cashierDb();
        await assertFails(db.ref('products/p1/price').set(0));
        await assertFails(db.ref('products/p1/barCode').set('777'));
        await assertFails(db.ref('products/p1/saleUnit').set('weight'));
        await assertFails(db.ref('products/p1/weightUnit').remove());
        await assertFails(db.ref('products/p1/packageOption/packagePrice').set(1));
        await assertFails(db.ref('products/p1/packageOption').remove());
        await assertFails(db.ref('products/p1').set({...widget, price: 1}));
    });

    it('does not let a cashier delete a product or free its barcode', async () => {
        const db = await cashierDb();
        await assertFails(db.ref('products/p1').remove());
        await assertFails(db.ref('barcodes/123456').remove());
    });

    it('lets an owner do all of that', async () => {
        const db = await staffDb();
        await assertSucceeds(db.ref('products/p1/price').set(12));
        await assertSucceeds(db.ref('products/p1/barCode').set('777'));
        await assertSucceeds(db.ref('products/p1').remove());
        await assertSucceeds(db.ref('barcodes/123456').remove());
    });

    it('still accepts stock changes on a product saved by an older version', async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('products/old').set({...widget, purchasePrice: 5});
        });
        const db = await cashierDb();
        await assertSucceeds(db.ref('products/old/quantity').set(9));
    });

    it('rejects oversized text, unknown fields and barcodes that are not plain codes', async () => {
        const db = await staffDb();
        await assertFails(db.ref('products/p1/name').set('A'.repeat(201)));
        await assertFails(db.ref('products/p1/anything').set('x'));
        await assertFails(db.ref('products/p1/barCode').set('12 34'));
        await assertFails(db.ref('products/p1/quantity').set('lots'));
    });

    it('does not let anyone wipe a whole collection in one write', async () => {
        const db = await staffDb();
        await assertFails(db.ref('products').remove());
        await assertFails(db.ref('sale').remove());
    });
});

describe('productCosts — owners only', () => {
    it('keeps cost prices from cashiers, both reading and writing', async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('productCosts/p1/current').set(5);
        });
        const db = await cashierDb();
        await assertFails(db.ref('productCosts').once('value'));
        await assertFails(db.ref('productCosts/p1/current').once('value'));
        await assertFails(db.ref('productCosts/p1/current').set(1));
    });

    it('lets an owner read and set them, but not to a negative amount', async () => {
        const db = await staffDb();
        await assertSucceeds(db.ref('productCosts/p1').set({current: 5, history: {'1766650000000': 5}}));
        await assertSucceeds(db.ref('productCosts').once('value'));
        await assertFails(db.ref('productCosts/p1/current').set(-1));
    });
});

describe('sale — can be created, never changed', () => {
    beforeEach(async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('sale/s1').set(validSale());
        });
    });

    it('lets a cashier create a sale, also one still sent by the previous version', async () => {
        const db = await cashierDb();
        await assertSucceeds(db.ref('sale/s2').set(validSale()));
        const [line] = validSale().products;
        await assertSucceeds(db.ref('sale/s3').set(validSale({products: [{...line, purchasePrice: 60}]})));
    });

    it('does not let anyone change an existing sale, not even an owner', async () => {
        for (const db of [await cashierDb(), await staffDb()]) {
            await assertFails(db.ref('sale/s1').set(validSale({totalPrice: 1})));
            await assertFails(db.ref('sale/s1').set('x'));
            await assertFails(db.ref('sale/s1/totalPrice').set(1));
            await assertFails(db.ref('sale/s1/employeeName').set('Ben'));
            await assertFails(db.ref('sale/s1/date').set('2020-01-01T00:00:00.000Z'));
            await assertFails(db.ref('sale/s1/products/0/price').set(1));
        }
    });

    it('refuses to count stock again for a sale that is already saved', async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('products/p1').set(widget);
        });
        const db = await cashierDb();
        await assertFails(db.ref().update({'sale/s1': validSale(), 'products/p1/quantity': 9}));
    });

    it('only lets an owner delete a sale', async () => {
        await assertFails((await cashierDb()).ref('sale/s1').remove());
        await assertSucceeds((await staffDb()).ref('sale/s1').remove());
    });

    it('rejects a sale without lines, with a made-up date, or with a refund already inside', async () => {
        const db = await cashierDb();
        await assertFails(db.ref('sale/s2').set(validSale({products: null})));
        await assertFails(db.ref('sale/s2').set(validSale({date: 'yesterday'})));
        await assertFails(db.ref('sale/s2').set(validSale({extra: true})));
        await assertFails(db.ref('sale/s2').set(validSale({refundedTotal: -100})));
    });
});

describe('refunds — capped by the database', () => {
    const refund = (amount: number, prevRefundId?: string) => ({
        date: '2026-12-25T11:00:00.000Z',
        amount,
        lines: [{idProduct: 'p1', name: 'Widget', price: amount, quantity: 1}],
        ...(prevRefundId ? {prevRefundId} : {}),
    });

    beforeEach(async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('sale/s1').set(validSale());
        });
    });

    it('accepts refunds up to what the customer paid, and nothing more', async () => {
        const db = await cashierDb();
        await assertSucceeds(
            db.ref('sale/s1').update({'refunds/r1': refund(60), refundedTotal: 60, lastRefundId: 'r1'})
        );
        await assertFails(
            db.ref('sale/s1').update({'refunds/r2': refund(60, 'r1'), refundedTotal: 120, lastRefundId: 'r2'})
        );
        await assertSucceeds(
            db.ref('sale/s1').update({'refunds/r2': refund(40, 'r1'), refundedTotal: 100, lastRefundId: 'r2'})
        );
    });

    it('rejects a refund that hides its amount from the running total', async () => {
        const db = await cashierDb();
        await assertFails(db.ref('sale/s1/refunds/r1').set(refund(9999)));
        await assertFails(
            db.ref('sale/s1').update({'refunds/r1': refund(9999), refundedTotal: 1, lastRefundId: 'r1'})
        );
        await assertFails(
            db.ref('sale/s1').update({
                'refunds/r1': refund(100),
                'refunds/r2': refund(100),
                refundedTotal: 100,
                lastRefundId: 'r1',
            })
        );
    });

    it('rejects a refund that did not see the latest one', async () => {
        const db = await cashierDb();
        await db.ref('sale/s1').update({'refunds/r1': refund(10), refundedTotal: 10, lastRefundId: 'r1'});
        await assertFails(
            db.ref('sale/s1').update({'refunds/r2': refund(10), refundedTotal: 20, lastRefundId: 'r2'})
        );
    });

    it('does not let anyone change, remove or reset refunds', async () => {
        const db = await cashierDb();
        await db.ref('sale/s1').update({'refunds/r1': refund(10), refundedTotal: 10, lastRefundId: 'r1'});
        await assertFails(db.ref('sale/s1/refunds/r1/amount').set(0));
        await assertFails(db.ref('sale/s1/refunds/r1').remove());
        await assertFails(db.ref('sale/s1/refundedTotal').set(0));
        await assertFails(db.ref('sale/s1/refundedTotal').remove());
        await assertFails(db.ref('sale/s1/lastRefundId').remove());
    });

    it('rejects a refund line with a negative quantity', async () => {
        const db = await cashierDb();
        const bad = {...refund(10), lines: [{idProduct: 'p1', name: 'Widget', price: 10, quantity: -1}]};
        await assertFails(db.ref('sale/s1').update({'refunds/r1': bad, refundedTotal: 10, lastRefundId: 'r1'}));
    });
});

describe('employee PINs — nobody can read them', () => {
    const hash = 'a'.repeat(64);

    beforeEach(async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('employees/e1').set({name: 'Ana', active: true, hasPin: true});
            await adminDb.ref('employeePins/e1').set(hash);
        });
    });

    it('hides the hashes from cashiers and owners', async () => {
        for (const db of [await cashierDb(), await staffDb()]) {
            await assertFails(db.ref('employeePins').once('value'));
            await assertFails(db.ref('employeePins/e1').once('value'));
        }
    });

    it('only lets an owner set one', async () => {
        await assertFails((await cashierDb()).ref('employeePins/e1').set('b'.repeat(64)));
        await assertFails((await cashierDb()).ref('employees/e1').set({name: 'Ana', active: false}));
        await assertSucceeds((await staffDb()).ref('employeePins/e1').set('b'.repeat(64)));
        await assertFails((await staffDb()).ref('employeePins/e1').set('1234'));
    });

    it('does not let an attempt skip the time check or use someone else\u2019s slot', async () => {
        const db = await cashierDb('cashier-1');
        await assertFails(db.ref('pinAttempts/cashier-1').set({employeeId: 'e1', hash}));
        await assertFails(db.ref('pinAttempts/cashier-1').set({employeeId: 'e1', hash, at: 1}));
        await assertFails(db.ref('pinAttempts/cashier-1/hash').set(hash));
        await assertFails(db.ref('pinAttempts/other').set({employeeId: 'e1', hash, at: Date.now()}));
    });
});
