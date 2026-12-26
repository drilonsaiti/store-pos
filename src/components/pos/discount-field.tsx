'use client';

import {useState} from 'react';
import {Tag} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {useCurrency} from '@/hooks/use-currency';
import {getPercentDiscount} from '@/lib/utils/discount';

const PERCENTAGES = [5, 10, 15, 20];

interface Props {
    /** Sum of the lines, before the discount. */
    subtotal: number;
    /** The discount as typed or picked, in money. */
    value: string;
    onChange: (value: string) => void;
    invalid: boolean;
}

/** Closed until needed, since most sales have no discount. */
export function DiscountField({subtotal, value, onChange, invalid}: Props) {
    const {currency} = useCurrency();
    const [open, setOpen] = useState(false);

    if (!open) {
        return (
            <Button type="button" variant="ghost" className="-my-1 self-start px-2 text-primary" onClick={() => setOpen(true)}>
                <Tag className="h-4 w-4"/>
                Add discount
            </Button>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
                <label htmlFor="discount" className="text-sm font-medium">Discount</label>
                <Button
                    type="button"
                    variant="ghost"
                    className="-my-2 px-2 text-primary"
                    onClick={() => {
                        onChange('');
                        setOpen(false);
                    }}
                >
                    Remove
                </Button>
            </div>
            <div className="flex flex-wrap gap-2">
                <div className="flex min-w-[12rem] flex-1 gap-2">
                    {PERCENTAGES.map((percent) => {
                        const amount = String(getPercentDiscount(subtotal, percent, currency));
                        return (
                            <Button
                                key={percent}
                                type="button"
                                variant="outline"
                                aria-pressed={value === amount}
                                className="min-w-0 flex-1 px-1 aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                                onClick={() => onChange(amount)}
                            >
                                {percent}%
                            </Button>
                        );
                    })}
                </div>
                <Input
                    id="discount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    placeholder="Amount"
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    aria-invalid={invalid}
                    className="tabular w-28 flex-1 sm:flex-none"
                />
            </div>
            {invalid && <p className="text-sm text-destructive">The discount can’t be more than the total.</p>}
        </div>
    );
}
