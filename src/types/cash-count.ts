/** Counting the drawer at the end of a day or shift. */
export interface CashCount {
    id: string;
    /** Local day it belongs to, e.g. "2026-12-25". */
    day: string;
    at: string;
    /** Cash that was in the drawer in the morning. */
    start: number;
    /** What should have been there when it was counted. */
    expected: number;
    counted: number;
    /** What stays in the drawer for the next day. */
    left?: number;
    note?: string;
    employeeId?: string;
    employeeName?: string;
}

export type CashCountInput = Omit<CashCount, 'id'>;
