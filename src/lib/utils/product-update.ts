import type {Product, ProductInput, ProductUpdate} from '@/types/product';

/**
 * What actually changed between the product as it was when the edit form opened
 * and what the user saved. Sending only that means an edit can't undo what
 * others did meanwhile: stock goes out as a difference, and untouched fields
 * aren't sent at all.
 */
export function buildProductUpdate(initial: Product, values: ProductInput): ProductUpdate {
    const update: ProductUpdate = {};

    if (values.name !== initial.name) update.name = values.name;
    if (values.barCode !== initial.barCode) update.barCode = values.barCode;
    if (values.price !== initial.price) update.price = values.price;
    if (values.saleUnit !== initial.saleUnit) update.saleUnit = values.saleUnit;
    if (values.weightUnit && values.weightUnit !== (initial.weightUnit ?? 'kg')) update.weightUnit = values.weightUnit;
    if (values.purchasePrice !== undefined && values.purchasePrice !== (initial.purchasePrice ?? 0)) {
        update.purchasePrice = values.purchasePrice;
    }

    const before = initial.packageOption ?? null;
    const after = values.packageOption ?? null;
    if (before?.piecesPerPackage !== after?.piecesPerPackage || before?.packagePrice !== after?.packagePrice) {
        update.packageOption = after;
    }

    // Rounded, so 0.3 - 0.1 doesn't become a change of 0.19999999999999998.
    const quantityDelta = Math.round((values.quantity - initial.quantity) * 1000) / 1000;
    if (quantityDelta !== 0) update.quantityDelta = quantityDelta;

    return update;
}
