import {describe, expect, it} from 'vitest';
import type {Product} from '@/types/product';
import type {Refund, Sale, SaleLineItem} from '@/types/sale';
import type {TabEntry} from '@/types/customer';
import {getCashMovements} from '../cash-drawer';
import {getQuickCashAmounts} from '../cash';
import {getPercentDiscount, parseDiscount} from '../discount';
import {buildOrderList, orderListToText} from '../order-list';
import {buildProfitReport, costAt} from '../profit';
import {getRefundAmount} from '../refund';
import {buildEndOfDayReport} from '../reports';

const line = (id: string, price: number, quantity: number, extra: Partial<SaleLineItem> = {}): SaleLineItem => ({
    idProduct: id, name: id, barCode: id, price, quantity, date: '', mode: 'piece', ...extra,
});
const sale = (products: SaleLineItem[], extra: Partial<Sale> = {}): Sale => ({
    id: 's', date: new Date(2026, 0, 10, 12).toISOString(), products,
    totalPrice: Math.round(products.reduce((s, l) => s + l.price * l.quantity, 0) * 100) / 100 - (extra.discount ?? 0),
    totalQuantity: 1, refunds: [], ...extra,
});
const refund = (id: string, lines: SaleLineItem[], amount: number): Refund => ({id, date: '', lines, amount});
const product = (id: string, quantity: number, extra: Partial<Product> = {}): Product => ({
    id, name: id, barCode: id, price: 10, quantity, saleUnit: 'piece', ...extra,
});

describe('discounts', () => {
    it('brings denars and lek to a whole amount, and leaves euros exact', () => {
        const total = 1374.5;
        expect(total - getPercentDiscount(total, 10, 'DEN')).toBe(1237);
        expect(total - getPercentDiscount(total, 5, 'ALL')).toBe(1306);
        expect(getPercentDiscount(19.99, 10, 'EUR')).toBe(2);
    });

    it('refuses a discount above the total or below zero', () => {
        expect(parseDiscount('', 100)).toBe(0);
        expect(parseDiscount('100', 100)).toBe(100);
        expect(parseDiscount('100.01', 100)).toBeNull();
        expect(parseDiscount('-1', 100)).toBeNull();
        expect(parseDiscount('1e999', 100)).toBeNull();
    });
});

describe('refunds of a discounted sale', () => {
    it('gives back only what was paid', () => {
        const s = sale([line('a', 100, 2), line('b', 50, 2)], {discount: 30});
        expect(getRefundAmount(s, [line('a', 100, 1)])).toBe(90);
        expect(getRefundAmount(s, s.products)).toBe(270);
    });

    it('returns exactly the rest with the last item, whatever the rounding', () => {
        // 3 × 3.33 less 1.00: each piece is worth 2.9966…
        let s = sale([line('a', 3.33, 3)], {discount: 1});
        let given = 0;
        for (let i = 0; i < 3; i++) {
            const amount = getRefundAmount(s, [line('a', 3.33, 1)]);
            given += amount;
            s = {...s, refunds: [...(s.refunds ?? []), refund(`r${i}`, [line('a', 3.33, 1)], amount)]};
        }
        expect(given).toBeCloseTo(s.totalPrice, 10);
        expect(getRefundAmount(s, [line('a', 3.33, 1)])).toBe(0);
    });

    it('is unchanged for sales without a discount', () => {
        const s = sale([line('a', 12.5, 3), line('w', 390, 0.45, {mode: 'weight'})]);
        expect(getRefundAmount(s, [line('a', 12.5, 2)])).toBe(25);
        expect(getRefundAmount(s, [line('w', 390, 0.2, {mode: 'weight'})])).toBe(78);
    });

    it('gives nothing back on a sale that was free', () => {
        expect(getRefundAmount(sale([line('a', 10, 1)], {discount: 10}), [line('a', 10, 1)])).toBe(0);
    });
});

describe('cash drawer', () => {
    it('counts only what really was cash', () => {
        const sales = [
            sale([line('a', 100, 1)]),
            sale([line('a', 200, 1)], {paymentMethod: 'card'}),
            sale([line('a', 300, 1)], {paymentMethod: 'later', customerId: 'c'}),
        ];
        const refunds = [
            {refund: {amount: 40}, method: 'cash' as const},
            {refund: {amount: 50}, method: 'card' as const},
            {refund: {amount: 60}, method: 'later' as const},
        ];
        const entry = (type: TabEntry['type'], amount: number, method?: 'cash' | 'card'): TabEntry => ({
            id: 'e', customerId: 'c', date: '', type, amount, ...(method ? {method} : {}),
        });
        expect(
            getCashMovements(sales, refunds, [entry('sale', 300), entry('payment', -120, 'cash'), entry('payment', -80, 'card'), entry('correction', -5)])
        ).toEqual({sales: 100, balancePayments: 120, refunds: 40, total: 180});
    });
});

describe('end of day by payment method', () => {
    it('adds up to the revenue', () => {
        const day = new Date(2026, 0, 10);
        const report = buildEndOfDayReport(
            [
                sale([line('a', 100, 1)], {discount: 10, employeeId: 'e1', employeeName: 'Arta'}),
                sale([line('a', 200, 1)], {paymentMethod: 'card', refunds: [refund('r', [line('a', 200, 0.5)], 50)]}),
                sale([line('a', 300, 1)], {paymentMethod: 'later', customerId: 'c'}),
            ],
            day
        );
        expect(report.byMethod).toEqual({cash: 90, card: 150, later: 300});
        expect(report.totalRevenue).toBe(540);
        expect(report.totalDiscount).toBe(10);
        expect(report.byEmployee.find((e) => e.employeeId === 'e1')?.totalDiscount).toBe(10);
    });
});

describe('order list', () => {
    const now = new Date(2026, 0, 31);
    const options = {coverDays: 14, salesDays: 30, lowStockThreshold: 5, now};

    it('orders what runs out before the period ends, emptiest first', () => {
        const products = [product('milk', 10), product('bread', 0), product('salt', 500), product('dust', 2)];
        const sales = [sale([line('milk', 1, 60), line('bread', 1, 30), line('salt', 1, 3)])];
        const {lines, notSelling} = buildOrderList(products, sales, options);
        expect(lines.map((l) => [l.product.id, l.amount, l.daysLeft])).toEqual([['bread', 14, 0], ['milk', 18, 5]]);
        expect(notSelling.map((p) => p.id)).toEqual(['dust']);
    });

    it('orders whole packages and counts packages sold as pieces', () => {
        const cola = product('cola', 5, {packageOption: {piecesPerPackage: 24, packagePrice: 100}});
        const sales = [sale([line('cola', 100, 2, {mode: 'package', piecesPerPackage: 24}), line('cola', 5, 12)])];
        const [only] = buildOrderList([cola], sales, options).lines;
        expect(only).toMatchObject({perDay: 2, packages: 1, amount: 24});
        expect(orderListToText([{product: cola, amount: 48}])).toBe('cola: 48 (2 × 24)');
    });

    it('does not mistake returned goods for sold ones', () => {
        const s = sale([line('a', 1, 30)], {refunds: [refund('r', [line('a', 1, 30)], 30)]});
        expect(buildOrderList([product('a', 0)], [s], options)).toMatchObject({lines: [], notSelling: [{id: 'a'}]});
    });

    it('uses the days a new product has been on sale, but at least a week', () => {
        const at = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();
        const perDay = (createdAt: string) =>
            buildOrderList([product('a', 0, {createdAt})], [sale([line('a', 1, 14)])], options).lines[0]?.perDay;
        expect(perDay(at(2))).toBe(2);
        expect(perDay(at(14))).toBeCloseTo(1);
        expect(perDay(at(400))).toBeCloseTo(14 / 30);
    });

    it('treats stock below zero as empty', () => {
        expect(buildOrderList([product('a', -8)], [sale([line('a', 1, 30)])], options).lines[0]).toMatchObject({amount: 14, daysLeft: 0});
    });
});

describe('profit', () => {
    const at = (day: number) => new Date(2026, 0, day, 12);
    const history = {current: 8, changes: [{at: at(5).getTime(), cost: 6}, {at: at(20).getTime(), cost: 8}]};

    it('uses the cost price from when it was sold', () => {
        expect(costAt(history, at(10).getTime())).toBe(6);
        expect(costAt(history, at(25).getTime())).toBe(8);
        expect(costAt(history, at(1).getTime())).toBe(6);
        expect(costAt({current: 3, changes: []}, at(1).getTime())).toBe(3);
        expect(costAt(undefined, 0)).toBeUndefined();
    });

    it('takes off discounts, returns and packages', () => {
        const s = sale([line('a', 10, 4), line('a', 100, 1, {mode: 'package', piecesPerPackage: 12})], {
            discount: 14,
            refunds: [refund('r', [line('a', 10, 2)], 18)],
        });
        const report = buildProfitReport([s], {a: history});
        // 2 pieces and 1 pack kept: (20 + 100) at 90 %, cost 14 × 6.
        expect(report).toMatchObject({revenueWithCost: 108, cost: 84, profit: 24, revenue: 108});
        expect(report.margin).toBe(22.2);
    });

    it('keeps products without a cost price out of the profit', () => {
        const report = buildProfitReport([sale([line('a', 10, 1), line('x', 99, 1)])], {a: history});
        expect(report.profit).toBe(4);
        expect(report.withoutCost).toEqual([{productId: 'x', name: 'x', revenue: 99}]);
    });

    it('prefers the cost an old sale carries itself', () => {
        expect(buildProfitReport([sale([line('a', 10, 1, {purchasePrice: 9})])], {a: history}).profit).toBe(1);
    });
});

describe('quick cash amounts', () => {
    it('offers real notes for bigger totals and stays the same for small ones', () => {
        expect(getQuickCashAmounts(1374.5)).toEqual([1374.5, 1380, 1400, 1500, 2000]);
        expect(getQuickCashAmounts(23)).toEqual([23, 25, 30, 40, 50]);
    });
});
