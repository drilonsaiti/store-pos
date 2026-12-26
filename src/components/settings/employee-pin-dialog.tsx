'use client';

import {useState} from 'react';
import {Delete} from 'lucide-react';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {cn} from '@/lib/utils/cn';
import type {PinCheck} from '@/lib/firebase/pins';

interface Props {
    open: boolean;
    employeeName: string;
    onOpenChange: (open: boolean) => void;
    /** Checks the PIN — the dialog handles clearing and the error text. */
    onSubmit: (pin: string) => Promise<PinCheck>;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'];

/** Simple 4-digit touch keypad. The database limits how fast PINs can be tried
 * (see lib/firebase/pins.ts); this is still shift attribution, not a login. */
export function EmployeePinDialog({
    open,
    employeeName,
    onOpenChange,
    onSubmit,
}: Props) {
    const [pin, setPin] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [checking, setChecking] = useState(false);

    const handleDigit = async (digit: string) => {
        if (checking || pin.length >= 4) return;

        const nextPin = `${pin}${digit}`;

        setError(null);

        if (nextPin.length < 4) {
            setPin(nextPin);
            return;
        }

        setPin(nextPin);
        setChecking(true);
        const result = await onSubmit(nextPin);
        setChecking(false);

        if (result !== 'correct') {
            setError(
                result === 'wrong'
                    ? 'Incorrect PIN, try again'
                    : 'Could not check the PIN. A connection is needed.'
            );
            setPin('');
        }
    };

    const handleBackspace = () => {
        if (checking) return;
        setPin((current) => current.slice(0, -1));
        setError(null);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-xs">
                <DialogHeader>
                    <DialogTitle>Enter PIN for {employeeName}</DialogTitle>
                </DialogHeader>

                <p className="text-sm text-muted-foreground">
                    This marks who is at the register. It is not a login.
                </p>

                <div className="flex justify-center gap-3 py-2">
                    {[0, 1, 2, 3].map((i) => (
                        <span
                            key={i}
                            className={cn(
                                'h-3 w-3 rounded-full border-2',
                                i < pin.length
                                    ? error
                                        ? 'border-destructive bg-destructive'
                                        : 'border-primary bg-primary'
                                    : 'border-input'
                            )}
                        />
                    ))}
                </div>

                <p className="min-h-5 text-center text-sm text-destructive" role="alert">
                    {error}
                </p>
                <span className="sr-only" role="status">
                    {checking ? 'Checking PIN…' : ''}
                </span>

                <div className="grid grid-cols-3 gap-2">
                    {KEYS.map((key, i) =>
                        key === 'back' ? (
                            <button
                                key={i}
                                type="button"
                                onClick={handleBackspace}
                                className="flex h-14 items-center justify-center rounded-md bg-card text-muted-foreground transition-colors hover:bg-secondary active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                aria-label="Backspace"
                            >
                                <Delete className="h-5 w-5" />
                            </button>
                        ) : key === '' ? (
                            <div key={i} />
                        ) : (
                            <button
                                key={i}
                                type="button"
                                onClick={() => void handleDigit(key)}
                                className="flex h-14 items-center justify-center rounded-md border bg-card text-xl font-semibold transition-colors hover:bg-secondary active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                {key}
                            </button>
                        )
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}
