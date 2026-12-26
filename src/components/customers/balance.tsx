'use client';

import {useFormatCurrency} from '@/hooks/use-currency';
import {cn} from '@/lib/utils/cn';

/** Smaller than a cent is rounding, not money owed. */
export function isSettled(balance: number): boolean {
    return Math.abs(balance) < 0.005;
}

/** "owes 1,240.00", "paid up", or "50.00 in credit". */
export function Balance({value, className}: {value: number; className?: string}) {
    const fmt = useFormatCurrency();
    if (isSettled(value)) return <span className={cn('text-muted-foreground', className)}>Paid up</span>;
    return (
        <span className={cn('tabular whitespace-nowrap font-semibold', className)}>
            {value > 0 ? `Owes ${fmt(value)}` : `${fmt(-value)} in credit`}
        </span>
    );
}
