export interface Employee {
    id: string;
    name: string;
    active: boolean;
    /** Plain-text PIN written by older versions of the app. New PINs are
     * stored only as `pinHash`; the plain value is cleared on the next save. */
    pin?: string | null;
    /** SHA-256 of the PIN — see lib/utils/pin.ts. */
    pinHash?: string | null;
    createdAt?: string;
}

/** What the employee form sends: `pin` is the plain PIN typed in the form
 * (hashed before it is stored), `null` to remove it, or absent to keep the
 * current one. */
export interface EmployeeInput {
    name: string;
    active: boolean;
    pin?: string | null;
}