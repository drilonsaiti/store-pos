import type {CartLineMode} from './cart';

export interface SaleLineItem {
    idProduct: string;
    name: string;
    barCode: string;
    price: number;
    purchasePrice: number;
    quantity: number;
    date: string;
    mode?: CartLineMode;
    unitLabel?: string;
    /** Package lines: pieces per package when sold (absent on older sales). */
    piecesPerPackage?: number;
}

export interface RefundLine {
    idProduct: string;
    name: string;
    quantity: number;
    price: number;
    mode?: CartLineMode;
    unitLabel?: string;
    piecesPerPackage?: number;
}

export interface Refund {
    id: string;
    date: string;
    lines: RefundLine[];
    amount: number;
    reason?: string;
    /** Stock changes this refund puts back, kept so they can be re-applied if
     * the first attempt fails. */
    stockDeltas?: {productId: string; delta: number}[];
    /** false while the refund is recorded but its stock has not been put back
     * yet; absent on refunds with nothing to restock (and on older refunds). */
    stockApplied?: boolean;
}

export interface Sale {
    id: string;
    date: string;
    products: SaleLineItem[];
    totalPrice: number;
    totalQuantity: number;
    employeeId?: string;
    employeeName?: string;
    amountReceived?: number;
    changeDue?: number;
    refunds?: Refund[];
}

export type SaleInput = Omit<Sale, 'id'>;

export type RawSale = Omit<Sale, 'id' | 'refunds'> & {
    refunds?: Record<string, Omit<Refund, 'id'>>;
};