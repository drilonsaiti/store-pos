'use client';

import {useState} from 'react';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Skeleton} from '@/components/ui/skeleton';
import {useCashCountsUntil, useSaveCashCount} from '@/hooks/use-cash-counts';
import {useCurrentEmployee} from '@/hooks/use-current-employee';
import {useTabEntriesOnDay} from '@/hooks/use-customers';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useRefundsOnDay} from '@/hooks/use-sales';
import {getCashMovements, type CashMovements} from '@/lib/utils/cash-drawer';
import {formatDateTime, toDateKey} from '@/lib/utils/dates';
import type {CashCount} from '@/types/cash-count';
import type {Sale} from '@/types/sale';

const round = (value: number) => Math.round(value * 100) / 100;

/** Amount typed in a box: null while it is empty or not a usable amount. */
function parse(input: string): number | null {
    if (input.trim() === '') return null;
    const value = round(Number(input));
    return Number.isFinite(value) && value >= 0 ? value : null;
}

function Difference({value}: {value: number}) {
    const fmt = useFormatCurrency();
    if (Math.abs(value) < 0.005) return <Badge variant="success">Matches</Badge>;
    return (
        <Badge variant={value < 0 ? 'destructive' : 'warning'}>
            {value < 0 ? `${fmt(-value)} missing` : `${fmt(value)} too much`}
        </Badge>
    );
}

interface Props {
    day: Date;
    /** That day's sales, or undefined while they load or if that failed. */
    sales: Sale[] | undefined;
}

/** Compares the money in the drawer with what the day's sales say. */
export function CashCountCard({day, sales}: Props) {
    const dayKey = toDateKey(day);
    const refunds = useRefundsOnDay(day);
    const entries = useTabEntriesOnDay(day);
    const counts = useCashCountsUntil(dayKey);

    const failed = refunds.isError || entries.isError || counts.isError;
    const movements =
        sales && refunds.data && entries.data ? getCashMovements(sales, refunds.data, entries.data) : null;

    return (
        <Card>
            <CardHeader>
                <CardTitle>Cash in the drawer</CardTitle>
            </CardHeader>
            <CardContent>
                {failed ? (
                    <p className="text-sm text-destructive" role="alert">
                        Could not load everything needed to count the drawer. Check your connection and reload.
                    </p>
                ) : !movements || !counts.data ? (
                    <Skeleton className="h-40"/>
                ) : (
                    <CashCountForm key={dayKey} dayKey={dayKey} movements={movements} counts={counts.data}/>
                )}
            </CardContent>
        </Card>
    );
}

function CashCountForm({dayKey, movements, counts}: {dayKey: string; movements: CashMovements; counts: CashCount[]}) {
    const fmt = useFormatCurrency();
    const {employee} = useCurrentEmployee();
    const save = useSaveCashCount();
    const today = counts.filter((c) => c.day === dayKey);
    const before = counts.find((c) => c.day < dayKey);

    const [start, setStart] = useState(() => {
        const known = today[0]?.start ?? before?.left;
        return known === undefined ? '' : String(known);
    });
    const [counted, setCounted] = useState('');
    const [left, setLeft] = useState('');
    const [note, setNote] = useState('');

    const startAmount = start.trim() === '' ? 0 : parse(start);
    const countedAmount = parse(counted);
    const leftAmount = parse(left);
    const expected = startAmount === null ? null : round(startAmount + movements.total);
    const canSave = startAmount !== null && countedAmount !== null && expected !== null && (left.trim() === '' || leftAmount !== null);

    return (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-8">
            <div>
                <div className="flex items-center justify-between gap-4">
                    <Label htmlFor="cash-start">Cash at the start of the day</Label>
                    <Input id="cash-start" type="number" inputMode="decimal" min="0" step="0.01" placeholder="0"
                           value={start} onFocus={(e) => e.target.select()} onChange={(e) => setStart(e.target.value)}
                           aria-invalid={startAmount === null} className="tabular w-32 shrink-0 text-right"/>
                </div>
                <dl className="tabular mt-2 divide-y text-sm">
                    <Row label="Cash sales" value={fmt(movements.sales)}/>
                    <Row label="Paid by customers who owed" value={fmt(movements.balancePayments)}/>
                    <Row label="Refunds given in cash" value={movements.refunds > 0 ? `−${fmt(movements.refunds)}` : fmt(0)}/>
                    <Row label="Should be in the drawer" value={expected === null ? '—' : fmt(expected)} strong/>
                </dl>
            </div>

            <form
                className="flex flex-col gap-3"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!canSave || save.isPending) return;
                    save.mutate(
                        {
                            day: dayKey,
                            at: new Date().toISOString(),
                            start: startAmount,
                            expected,
                            counted: countedAmount,
                            ...(leftAmount !== null ? {left: leftAmount} : {}),
                            ...(note.trim() ? {note: note.trim()} : {}),
                            ...(employee ? {employeeId: employee.id, employeeName: employee.name} : {}),
                        },
                        {
                            onSuccess: () => {
                                setCounted('');
                                setLeft('');
                                setNote('');
                            },
                        }
                    );
                }}
            >
                <div className="grid grid-cols-2 items-end gap-3">
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="cash-counted">Counted</Label>
                        <Input id="cash-counted" type="number" inputMode="decimal" min="0" step="0.01" value={counted}
                               onChange={(e) => setCounted(e.target.value)} className="tabular font-semibold"/>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="cash-left">Left for tomorrow</Label>
                        <Input id="cash-left" type="number" inputMode="decimal" min="0" step="0.01" value={left}
                               onChange={(e) => setLeft(e.target.value)} className="tabular"/>
                    </div>
                </div>
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="cash-note">Note (optional)</Label>
                    <Input id="cash-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)}/>
                </div>
                <div className="flex min-h-11 items-center justify-between gap-3" aria-live="polite">
                    {countedAmount !== null && expected !== null ? <Difference value={round(countedAmount - expected)}/> : <span/>}
                    <Button type="submit" disabled={!canSave || save.isPending}>
                        {save.isPending ? 'Saving…' : 'Save count'}
                    </Button>
                </div>
            </form>

            {today.length > 0 && (
                <ul className="divide-y border-t lg:col-span-2">
                    {today.map((count) => (
                        <li key={count.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                            <span className="tabular text-muted-foreground">
                                {formatDateTime(count.at)}
                                {count.employeeName && <span className="ml-3">{count.employeeName}</span>}
                                {count.note && <span className="ml-3 break-words">{count.note}</span>}
                            </span>
                            <span className="tabular flex items-center gap-3">
                                {fmt(count.counted)} of {fmt(count.expected)}
                                <Difference value={round(count.counted - count.expected)}/>
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function Row({label, value, strong = false}: {label: string; value: string; strong?: boolean}) {
    return (
        <div className={`flex items-baseline justify-between gap-4 py-2 ${strong ? 'font-semibold' : ''}`}>
            <dt className={strong ? undefined : 'text-muted-foreground'}>{label}</dt>
            <dd className="whitespace-nowrap">{value}</dd>
        </div>
    );
}
