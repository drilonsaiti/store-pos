export type SaleUnit = 'piece' | 'weight';
export type WeightUnit = 'kg' | 'g';

export interface PackageOption {
    piecesPerPackage: number;
    packagePrice: number;
}

export interface Product {
    id: string;
    name: string;
    /** Always a string. Never coerce to number — barcodes can carry leading zeroes. */
    barCode: string;
    /** Price per piece, or price per weightUnit when saleUnit is 'weight'. */
    price: number;
    /** What the store pays. Owner-only, so it lives in `productCosts/`, not on
     * the product. Only set here on products saved by older versions of the app
     * that haven't been moved yet (Settings -> "Protect cost prices and PINs"). */
    purchasePrice?: number;
    /** Stock count (pieces) or stock amount (in weightUnit) depending on saleUnit. */
    quantity: number;
    saleUnit: SaleUnit;
    /** Always populated (defaults to 'kg'), even for piece-sold products — harmless when unused. */
    weightUnit?: WeightUnit;
    /** Only meaningful when saleUnit is 'piece'. Lets a product be sold both individually and as a full package at a different price. */
    packageOption?: PackageOption | null;
    createdAt?: string;
    updatedAt?: string;
}

export type ProductInput = Omit<Product, 'id' | 'createdAt' | 'updatedAt'>;

/** An edit to an existing product: only the fields that changed. Stock is a
 * difference, never an absolute number, so an edit can't undo sales made while
 * the form was open. */
export type ProductUpdate = Partial<Omit<ProductInput, 'quantity'>> & {
    quantityDelta?: number;
};

export type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock';

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;
/** @deprecated use useLowStockThreshold() — kept as the fallback default. */
export const LOW_STOCK_THRESHOLD = DEFAULT_LOW_STOCK_THRESHOLD;

export function getStockStatus(
    quantity: number,
    threshold: number = DEFAULT_LOW_STOCK_THRESHOLD
): StockStatus {
    if (quantity <= 0) return 'out-of-stock';
    if (quantity <= threshold) return 'low-stock';
    return 'in-stock';
}