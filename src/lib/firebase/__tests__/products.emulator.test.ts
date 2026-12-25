import {afterAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {get, ref} from 'firebase/database';
import type {Database} from 'firebase/database';
import {cashierDb, clearData, seed, staffDb, teardownTestEnv} from './emulator-helpers';
import {createEmployee, getEmployees, updateEmployee} from '../employees';
import {checkEmployeePin} from '../pins';
import {getProductCosts} from '../product-costs';
import {protectSensitiveData} from '../protect-data';
import {hashPin} from '../../utils/pin';
import {ProductInput} from "../../../types/product";
import {
    bulkCreateProducts,
    createProduct,
    deleteProduct,
    DuplicateBarcodeError,
    getProducts,
    incrementProductQuantity,
    ProductWriteRejectedError,
    subscribeToProducts,
    updateProduct
} from "../products";
import type * as ClientModule from '../client';

const state = vi.hoisted(() => ({db: null as Database | null}));

vi.mock('../client', async (importOriginal) => {
    const actual = await importOriginal<typeof ClientModule>();
    return {
        ...actual,
        getDb: () => state.db as Database,
    };
});


function makeProductInput(overrides: Partial<ProductInput> = {}): ProductInput {
    return {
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
}

beforeEach(async () => {
    await clearData();
    state.db = await staffDb();
});

afterAll(async () => {
    await teardownTestEnv();
});

describe('createProduct — barcode uniqueness (Fix #11)', () => {
    it('claims the barcode alongside the product atomically', async () => {
        const product = await createProduct(makeProductInput({barCode: '111'}));
        const claimSnap = await get(ref(state.db as Database, 'barcodes/111'));
        expect(claimSnap.val()).toBe(product.id);
    });

    it('rejects a second product using a barcode already claimed by another product', async () => {
        await createProduct(makeProductInput({barCode: '222'}));
        await expect(createProduct(makeProductInput({barCode: '222'}))).rejects.toThrow(DuplicateBarcodeError);
    });

    it('does not create the rejected product at all — the write is atomic', async () => {
        await createProduct(makeProductInput({barCode: '333'}));
        await expect(
            createProduct(makeProductInput({name: 'Should not exist', barCode: '333'}))
        ).rejects.toThrow();

        const products = await getProducts();
        expect(products.filter((p) => p.name === 'Should not exist')).toHaveLength(0);
    });

    it('allows two different products with two different barcodes', async () => {
        await createProduct(makeProductInput({barCode: '444'}));
        await expect(createProduct(makeProductInput({barCode: '555'}))).resolves.toBeDefined();
    });

    it('prevents two concurrent creates from both winning the same barcode', async () => {
        const attempt = () => createProduct(makeProductInput({barCode: 'race-code'}));
        const results = await Promise.allSettled([attempt(), attempt()]);
        const succeeded = results.filter((r) => r.status === 'fulfilled');
        const failed = results.filter((r) => r.status === 'rejected');

        expect(succeeded).toHaveLength(1);
        expect(failed).toHaveLength(1);

        const products = await getProducts();
        expect(products.filter((p) => p.barCode === 'race-code')).toHaveLength(1);
    });
});

describe('bulkCreateProducts', () => {
    it('creates every row and claims every barcode when all are distinct', async () => {
        const created = await bulkCreateProducts([
            makeProductInput({name: 'A', barCode: 'bulk-1'}),
            makeProductInput({name: 'B', barCode: 'bulk-2'}),
        ]);
        expect(created).toHaveLength(2);

        const claimA = await get(ref(state.db as Database, 'barcodes/bulk-1'));
        const claimB = await get(ref(state.db as Database, 'barcodes/bulk-2'));
        expect(claimA.exists()).toBe(true);
        expect(claimB.exists()).toBe(true);
    });

    it('rejects the whole batch when two rows in the same file share a barcode', async () => {
        await expect(
            bulkCreateProducts([
                makeProductInput({name: 'A', barCode: 'dup'}),
                makeProductInput({name: 'B', barCode: 'dup'}),
            ])
        ).rejects.toThrow(DuplicateBarcodeError);

        const products = await getProducts();
        expect(products).toHaveLength(0); // neither row was written
    });

    it('rejects the whole batch when one row collides with an existing catalog product', async () => {
        await createProduct(makeProductInput({barCode: 'existing'}));

        await expect(
            bulkCreateProducts([
                makeProductInput({name: 'New A', barCode: 'brand-new'}),
                makeProductInput({name: 'New B', barCode: 'existing'}),
            ])
        ).rejects.toThrow(DuplicateBarcodeError);

        const products = await getProducts();
        // "New A" must NOT have been created even though its own barcode
        // was fine on its own — the whole batch is one atomic write.
        expect(products.filter((p) => p.name === 'New A')).toHaveLength(0);
    });
});

describe('updateProduct — barcode reassignment', () => {
    it('releases the old barcode claim and takes the new one when the barcode changes', async () => {
        const product = await createProduct(makeProductInput({barCode: 'old-code'}));
        await updateProduct(product.id, {barCode: 'new-code'});

        const oldClaim = await get(ref(state.db as Database, 'barcodes/old-code'));
        const newClaim = await get(ref(state.db as Database, 'barcodes/new-code'));
        expect(oldClaim.exists()).toBe(false);
        expect(newClaim.val()).toBe(product.id);
    });

    it('lets a released barcode be claimed by a different, new product', async () => {
        const product = await createProduct(makeProductInput({barCode: 'reusable'}));
        await updateProduct(product.id, {barCode: 'moved-on'});

        await expect(createProduct(makeProductInput({barCode: 'reusable'}))).resolves.toBeDefined();
    });

    it('rejects reassigning to a barcode already owned by a different product', async () => {
        const productA = await createProduct(makeProductInput({barCode: 'a-code'}));
        await createProduct(makeProductInput({barCode: 'b-code'}));

        await expect(updateProduct(productA.id, {barCode: 'b-code'})).rejects.toThrow(DuplicateBarcodeError);

        // productA's own barcode must be unchanged after the rejected update.
        const products = await getProducts();
        const stillA = products.find((p) => p.id === productA.id);
        expect(stillA?.barCode).toBe('a-code');
    });

    it('does not touch the barcode index at all when the barcode is not part of the update', async () => {
        const product = await createProduct(makeProductInput({barCode: 'untouched'}));
        await updateProduct(product.id, {price: 99});

        const claim = await get(ref(state.db as Database, 'barcodes/untouched'));
        expect(claim.val()).toBe(product.id);

        const products = await getProducts();
        expect(products.find((p) => p.id === product.id)?.price).toBe(99);
    });

    it('is a no-op on the index when the barcode is included but unchanged', async () => {
        const product = await createProduct(makeProductInput({barCode: 'same-code'}));
        await expect(updateProduct(product.id, {barCode: 'same-code', price: 5})).resolves.toBeUndefined();

        const claim = await get(ref(state.db as Database, 'barcodes/same-code'));
        expect(claim.val()).toBe(product.id);
    });
});

describe('subscribeToProducts', () => {
    it('groups a burst of changes, and always ends on the latest', async () => {
        const product = await createProduct(makeProductInput({quantity: 0}));
        const seen: number[] = [];
        const unsubscribe = subscribeToProducts((list) => seen.push(list[0]?.quantity ?? NaN), () => {});

        for (let i = 0; i < 20; i++) await incrementProductQuantity(product.id, 1);
        await vi.waitFor(() => expect(seen.at(-1)).toBe(20));
        unsubscribe();

        expect(seen.length).toBeLessThan(20);
    });
});

describe('updateProduct — stock and cost', () => {
    it('keeps sales made while the edit form was open', async () => {
        const product = await createProduct(makeProductInput({quantity: 10}));
        await incrementProductQuantity(product.id, -3); // sold meanwhile

        await updateProduct(product.id, {name: 'New name'});
        expect((await getProducts())[0]).toMatchObject({name: 'New name', quantity: 7});

        await updateProduct(product.id, {quantityDelta: 5});
        expect((await getProducts())[0]?.quantity).toBe(12);
    });

    it('stores the cost where cashiers cannot read it, with its history', async () => {
        const product = await createProduct(makeProductInput({purchasePrice: 5}));
        await updateProduct(product.id, {purchasePrice: 6});

        expect(await getProductCosts()).toEqual({[product.id]: 6});
        const stored = await get(ref(state.db as Database, `products/${product.id}`));
        expect(stored.val()).not.toHaveProperty('purchasePrice');

        state.db = await cashierDb();
        await expect(getProductCosts()).rejects.toThrow();
        await expect(updateProduct(product.id, {price: 1})).rejects.toThrow(ProductWriteRejectedError);
        await expect(updateProduct(product.id, {name: 'Renamed', quantityDelta: 1})).resolves.toBeUndefined();
    });
});

describe('protectSensitiveData — moving what older versions left readable', () => {
    it('moves costs and PINs, keeps the PINs working, and can run twice', async () => {
        await seed(async (adminDb) => {
            const old = {name: 'Old', price: 10, quantity: 1, saleUnit: 'piece'};
            await adminDb.ref('products/a').set({...old, barCode: '1', purchasePrice: 4});
            await adminDb.ref('products/b').set({...old, barCode: '2', purchasePrice: 0});
            await adminDb.ref('employees/plain').set({name: 'Ana', active: true, pin: '1234'});
            await adminDb.ref('employees/hashed').set({name: 'Ben', active: true, pinHash: await hashPin('hashed', '5678')});
            await adminDb.ref('employees/none').set({name: 'Cam', active: true});
        });

        expect(await protectSensitiveData()).toEqual({costs: 2, pins: 2});
        expect(await protectSensitiveData()).toEqual({costs: 0, pins: 0});
        expect(await getProductCosts()).toEqual({a: 4, b: 0});

        const employees = await getEmployees();
        expect(JSON.stringify(employees)).not.toMatch(/1234|pinHash/);
        expect(employees.map((e) => Boolean(e.hasPin))).toEqual([true, true, false]);

        const [ana, ben] = employees;
        expect(await checkEmployeePin(ana!, '1234', 'staff-1')).toBe('correct');
        expect(await checkEmployeePin(ben!, '0000', 'staff-1')).toBe('wrong');
        expect(await checkEmployeePin(ben!, '5678', 'staff-1')).toBe('correct');
    });

    it('is refused for a cashier', async () => {
        await seed(async (adminDb) => {
            await adminDb.ref('employees/e').set({name: 'Ana', active: true, pin: '1234'});
        });
        state.db = await cashierDb();
        await expect(protectSensitiveData()).rejects.toThrow();
    });
});

describe('checkEmployeePin — checked by the database', () => {
    it('works for a cashier, who cannot read the hash, and slows down guessing', async () => {
        const ana = await createEmployee({name: 'Ana', active: true, pin: '4821'});
        state.db = await cashierDb('till-1');

        const started = Date.now();
        expect(await checkEmployeePin(ana, '0000', 'till-1')).toBe('wrong');
        expect(await checkEmployeePin(ana, '1111', 'till-1')).toBe('wrong');
        expect(await checkEmployeePin(ana, '4821', 'till-1')).toBe('correct');
        expect(Date.now() - started).toBeGreaterThan(2_000);
    });

    it('follows a changed or removed PIN', async () => {
        const ana = await createEmployee({name: 'Ana', active: true, pin: '4821'});
        await updateEmployee(ana.id, {pin: '9999'});
        expect(await checkEmployeePin(ana, '4821', 'staff-1')).toBe('wrong');
        await updateEmployee(ana.id, {name: 'Ana B'}); // PIN untouched
        expect(await checkEmployeePin(ana, '9999', 'staff-1')).toBe('correct');
        await updateEmployee(ana.id, {pin: null});
        expect((await getEmployees())[0]).toMatchObject({name: 'Ana B', hasPin: false});
    });
});

describe('deleteProduct', () => {
    it('releases the barcode claim so it can be reused', async () => {
        const product = await createProduct(makeProductInput({barCode: 'to-delete'}));
        await deleteProduct(product.id);

        const claim = await get(ref(state.db as Database, 'barcodes/to-delete'));
        expect(claim.exists()).toBe(false);

        await expect(createProduct(makeProductInput({barCode: 'to-delete'}))).resolves.toBeDefined();
    });

    it('removes the product itself', async () => {
        const product = await createProduct(makeProductInput());
        await deleteProduct(product.id);

        const products = await getProducts();
        expect(products.find((p) => p.id === product.id)).toBeUndefined();
    });
});

describe('incrementProductQuantity — transactional correctness under concurrency', () => {
    it('sums many concurrent increments correctly instead of losing updates', async () => {
        const product = await createProduct(makeProductInput({quantity: 0}));

        // 20 concurrent +1 restocks — a naive read-then-write (not a real
        // transaction) would lose most of these under real concurrency.
        await Promise.all(Array.from({length: 20}, () => incrementProductQuantity(product.id, 1)));

        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(20);
    });

    it('handles a mix of concurrent increments and decrements correctly', async () => {
        const product = await createProduct(makeProductInput({quantity: 50}));

        await Promise.all([
            ...Array.from({length: 10}, () => incrementProductQuantity(product.id, 5)),
            ...Array.from({length: 10}, () => incrementProductQuantity(product.id, -3)),
        ]);

        // 50 + (10*5) + (10*-3) = 50 + 50 - 30 = 70
        const qtySnap = await get(ref(state.db as Database, `products/${product.id}/quantity`));
        expect(qtySnap.val()).toBe(70);
    });
});