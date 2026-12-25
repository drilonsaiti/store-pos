import type {CartLineMode} from './cart';

export interface SaleLineItem {
    idProduct: string;
    name: string;
    barCode: string;
    price: number;
    /** Only on sales made with older versions; cost prices are owner-only now. */
    purchasePrice?: number;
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
    /** The refund that came before this one on the same sale. The database
     * rules use it to accept only one refund at a time. */
    prevRefundId?: string;
    /** Only on refunds saved by an earlier version, which put stock back in a
     * second step. `stockApplied: false` means that step never finished. */
    stockDeltas?: {productId: string; delta: number}[];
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
    /** Running total and latest refund, kept so the database rules can cap
     * refunds at what the customer paid. */
    refundedTotal?: number;
    lastRefundId?: string;
};