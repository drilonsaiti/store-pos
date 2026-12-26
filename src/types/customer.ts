/** Someone who may take goods now and pay later. */
export interface Customer {
    id: string;
    name: string;
    phone?: string;
    note?: string;
    /** What they owe. Below zero, the store owes them. Always the sum of their
     * tab entries: the database rules refuse any other change. */
    balance: number;
    lastEntryId?: string;
    createdAt?: string;
}

export interface CustomerInput {
    name: string;
    phone?: string;
    note?: string;
}

export type TabEntryType = 'sale' | 'refund' | 'payment' | 'correction';

/** One change to a customer's balance. Entries are never edited or removed. */
export interface TabEntry {
    id: string;
    customerId: string;
    date: string;
    type: TabEntryType;
    /** Above zero they owe more, below zero they owe less. */
    amount: number;
    /** The sale this came from, for sales and refunds. */
    saleId?: string;
    /** How a payment was made. */
    method?: 'cash' | 'card';
    employeeId?: string;
    employeeName?: string;
    note?: string;
}
