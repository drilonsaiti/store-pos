import type {Product} from '@/types/product';
import type {Sale} from '@/types/sale';
import {getRefundedQuantity} from './refund';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A product added two days ago says little about a normal week, so sales
 * speed is never worked out from fewer days than this. */
const MIN_DAYS = 7;

export interface OrderLine {
    product: Product;
    /** Average sold per day, in the product's own unit. */
    perDay: number;
    /** Days until it runs out at that speed. 0 when it is already gone. */
    daysLeft: number;
    /** How much to order to last `coverDays`. Whole packages where the product
     * has a package size. */
    amount: number;
    packages?: number;
}

export interface OrderList {
    lines: OrderLine[];
    /** Low on stock, but nobody bought it in the period. Maybe don't reorder. */
    notSelling: Product[];
}

interface Options {
    /** How many days the order should last. */
    coverDays: number;
    /** Days the given sales cover. */
    salesDays: number;
    lowStockThreshold: number;
    now?: Date;
}

/** Pieces (or kg) of each product sold, less what came back. */
export function getUnitsSold(sales: Sale[], products: Product[]): Map<string, number> {
    const packSize = new Map(products.map((p) => [p.id, p.packageOption?.piecesPerPackage]));
    const sold = new Map<string, number>();
    for (const sale of sales) {
        for (const line of sale.products) {
            const kept = line.quantity - getRefundedQuantity(sale, line.idProduct, line.mode);
            if (kept <= 0) continue;
            const pieces =
                line.mode === 'package' ? kept * (line.piecesPerPackage ?? packSize.get(line.idProduct) ?? 1) : kept;
            sold.set(line.idProduct, (sold.get(line.idProduct) ?? 0) + pieces);
        }
    }
    return sold;
}

/** Works out what to order from how fast each product sells. */
export function buildOrderList(
    products: Product[],
    sales: Sale[],
    {coverDays, salesDays, lowStockThreshold, now = new Date()}: Options
): OrderList {
    const sold = getUnitsSold(sales, products);
    const lines: OrderLine[] = [];
    const notSelling: Product[] = [];

    for (const product of products) {
        const units = sold.get(product.id) ?? 0;
        if (units <= 0) {
            if (product.quantity <= lowStockThreshold) notSelling.push(product);
            continue;
        }

        const age = product.createdAt ? (now.getTime() - new Date(product.createdAt).getTime()) / DAY_MS : salesDays;
        const days = Math.min(salesDays, Math.max(MIN_DAYS, Number.isFinite(age) ? age : salesDays));
        const perDay = units / days;
        // Below zero means more was sold than was counted in. Order as if empty.
        const stock = Math.max(0, product.quantity);
        const missing = perDay * coverDays - stock;
        if (missing <= 1e-9) continue;

        const pack = product.packageOption?.piecesPerPackage;
        const step = product.saleUnit === 'weight' && product.weightUnit === 'g' ? 100 : 1;
        const packages = pack ? Math.ceil(missing / pack - 1e-9) : undefined;
        lines.push({
            product,
            perDay,
            daysLeft: stock / perDay,
            amount: pack && packages ? packages * pack : Math.ceil(missing / step - 1e-9) * step,
            ...(packages ? {packages} : {}),
        });
    }

    return {
        lines: lines.sort((a, b) => a.daysLeft - b.daysLeft || b.perDay - a.perDay),
        notSelling: notSelling.sort((a, b) => a.quantity - b.quantity || a.name.localeCompare(b.name)),
    };
}

/** The list as plain text, ready for a message to a supplier. */
export function orderListToText(lines: {product: Product; amount: number}[]): string {
    return lines
        .filter((line) => line.amount > 0)
        .map(({product, amount}) => {
            const pack = product.packageOption?.piecesPerPackage;
            const unit = product.saleUnit === 'weight' ? ` ${product.weightUnit ?? 'kg'}` : '';
            const packs = pack && amount % pack === 0 ? ` (${amount / pack} × ${pack})` : '';
            return `${product.name}: ${amount}${unit}${packs}`;
        })
        .join('\n');
}
