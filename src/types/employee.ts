export interface Employee {
    id: string;
    name: string;
    active: boolean;
    /** Whether a PIN is set. The PIN's hash lives in `employeePins/`, which no
     * account can read — see lib/firebase/pins.ts. */
    hasPin?: boolean;
    /** Plain-text PIN / hash written by older versions of the app, readable by
     * every staff account until they are moved (Settings -> "Protect cost prices
     * and PINs") or the employee is saved again. */
    pin?: string | null;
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
