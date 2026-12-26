import type {Sale, SaleLineItem} from '@/types/sale';
import {getRefundedQuantity, getSaleNetTotal, getSaleSubtotal} from './refund';

/** Cost prices of one product over time. */
export interface CostHistory {
    current: number;
    /** Every change, oldest first. */
    changes: {at: number; cost: number}[];
}

export interface ProfitLine {
    productId: string;
    name: string;
    revenue: number;
    cost: number;
    profit: number;
}

export interface ProfitReport {
    /** Everything taken in the period, after discounts and refunds. */
    revenue: number;
    /** The part of `revenue` whose cost price is known. */
    revenueWithCost: number;
    cost: number;
    profit: number;
    /** Profit as a share of `revenueWithCost`, 0-100. */
    margin: number;
    products: ProfitLine[];
    /** Sold products without a cost price, by revenue. Not part of the profit. */
    withoutCost: {productId: string; name: string; revenue: number}[];
}

const round = (value: number) => Math.round(value * 100) / 100;

/** What a unit cost when it was sold, so a later price rise doesn't change the
 * profit of past sales. */
export function costAt(history: CostHistory | undefined, at: number): number | undefined {
    if (!history) return undefined;
    let found: number | undefined;
    for (const change of history.changes) {
        if (change.at > at) break;
        found = change.cost;
    }
    // Sold before the first recorded cost: that first one is the best guess.
    return found ?? history.changes[0]?.cost ?? history.current;
}

function unitsOf(line: SaleLineItem, quantity: number): number {
    return line.mode === 'package' ? quantity * (line.piecesPerPackage ?? 1) : quantity;
}

export function buildProfitReport(sales: Sale[], costs: Record<string, CostHistory>): ProfitReport {
    const known = new Map<string, ProfitLine>();
    const unknown = new Map<string, {productId: string; name: string; revenue: number}>();

    for (const sale of sales) {
        const at = new Date(sale.date).getTime();
        const kept = sale.products.map((line) => ({
            line,
            quantity: Math.max(0, line.quantity - getRefundedQuantity(sale, line.idProduct, line.mode)),
        }));
        const subtotal = getSaleSubtotal(sale);
        const share = subtotal > 0 ? sale.totalPrice / subtotal : 1;

        for (const {line, quantity} of kept) {
            if (quantity <= 0) continue;
            const revenue = line.price * quantity * share;
            // Sales from older versions carry their own cost price.
            const unitCost = line.purchasePrice ?? costAt(costs[line.idProduct], at);
            if (unitCost === undefined) {
                const entry = unknown.get(line.idProduct) ?? {productId: line.idProduct, name: line.name, revenue: 0};
                entry.revenue += revenue;
                unknown.set(line.idProduct, entry);
                continue;
            }
            const cost = unitCost * unitsOf(line, quantity);
            const entry = known.get(line.idProduct) ?? {productId: line.idProduct, name: line.name, revenue: 0, cost: 0, profit: 0};
            entry.revenue += revenue;
            entry.cost += cost;
            entry.profit += revenue - cost;
            known.set(line.idProduct, entry);
        }
    }

    const products = [...known.values()];
    const revenueWithCost = products.reduce((sum, p) => sum + p.revenue, 0);
    const cost = products.reduce((sum, p) => sum + p.cost, 0);
    const profit = revenueWithCost - cost;

    return {
        revenue: round(sales.reduce((sum, sale) => sum + getSaleNetTotal(sale), 0)),
        revenueWithCost: round(revenueWithCost),
        cost: round(cost),
        profit: round(profit),
        margin: revenueWithCost > 0 ? Math.round((profit / revenueWithCost) * 1000) / 10 : 0,
        products: products
            .map((p) => ({...p, revenue: round(p.revenue), cost: round(p.cost), profit: round(p.profit)}))
            .sort((a, b) => b.profit - a.profit),
        withoutCost: [...unknown.values()]
            .map((p) => ({...p, revenue: round(p.revenue)}))
            .sort((a, b) => b.revenue - a.revenue),
    };
}
