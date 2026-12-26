'use client';

import {useCurrency} from '@/hooks/use-currency';
import {formatCurrency, getPriceParts} from '@/lib/utils/currency';
import {cn} from '@/lib/utils/cn';

interface Props {
    amount: number;
    label: string;
    /** Short line under the label, e.g. "11 items". */
    note?: React.ReactNode;
    /** `bar` is compact on a phone and full size from tablet width. */
    size?: 'default' | 'compact' | 'bar';
    className?: string;
}

const SIZES = {
    default: {
        box: 'gap-3 px-4 py-3',
        digits: ['text-[3.75rem]', 'text-[3rem]', 'text-[2.25rem]'],
        decimals: 'text-[1.375rem]',
    },
    compact: {
        box: 'gap-3 px-3 py-2',
        digits: ['text-[2.75rem]', 'text-[2.25rem]', 'text-[1.75rem]'],
        decimals: 'text-[1.0625rem]',
    },
    bar: {
        box: 'gap-2 px-3 py-1.5 md:gap-3 md:px-4 md:py-3',
        digits: [
            'text-[2.375rem] md:text-[3.75rem]',
            'text-[1.875rem] md:text-[3rem]',
            'text-[1.5rem] md:text-[2.25rem]',
        ],
        decimals: 'text-[0.9375rem] md:text-[1.375rem]',
    },
} as const;

/** Long amounts step down in size instead of wrapping or being cut off. */
function digitsClass(length: number, size: keyof typeof SIZES): string {
    return SIZES[size].digits[length > 9 ? 2 : length > 6 ? 1 : 0];
}

/** The amount being paid, set like a supermarket shelf label. Nothing else on
 * these pages is yellow, so a cashier or customer finds it at a glance. */
export function PriceTag({amount, label, note, size = 'default', className}: Props) {
    const {currency} = useCurrency();
    const {before, whole, decimals, after} = getPriceParts(amount, currency);
    const unit = before || after;

    return (
        <div
            className={cn(
                'flex items-center justify-between rounded-md bg-tag text-tag-foreground',
                SIZES[size].box,
                className
            )}
        >
            <div className="min-w-0">
                <p className="text-sm font-semibold">{label}</p>
                {note && <p className="text-sm">{note}</p>}
            </div>
            <p className="shrink-0 whitespace-nowrap">
                <span className="sr-only">{formatCurrency(amount, currency)}</span>
                <span aria-hidden="true" className="price flex items-start font-extrabold leading-none">
                    <span className={cn('leading-[0.85]', digitsClass(whole.length, size))}>{whole}</span>
                    <span className={cn('ml-1 flex flex-col', SIZES[size].decimals)}>
                        <span className="leading-[0.9]">{decimals}</span>
                        <span className="mt-1 text-[0.8125rem] font-bold leading-none">{unit}</span>
                    </span>
                </span>
            </p>
        </div>
    );
}
