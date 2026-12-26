'use client';

import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Choice} from '@/components/ui/choice';
import {Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {useAddTabEntry} from '@/hooks/use-customers';
import {useCurrentEmployee} from '@/hooks/use-current-employee';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useOnlineStatus} from '@/hooks/use-online-status';
import {newTabEntryId} from '@/lib/firebase/customers';
import type {Customer} from '@/types/customer';
import {isSettled} from './balance';

interface Props {
    customer: Customer;
    kind: 'payment' | 'correction';
    onClose: () => void;
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Mount only while open, so every payment starts with a fresh form and id. */
export function TabEntryDialog({customer, kind, onClose}: Props) {
    const fmt = useFormatCurrency();
    const isOnline = useOnlineStatus();
    const {employee} = useCurrentEmployee();
    const addEntry = useAddTabEntry();
    // The same id for every try, so a payment that got through on a bad
    // connection isn't saved a second time.
    const [entryId] = useState(newTabEntryId);
    const isPayment = kind === 'payment';
    const [input, setInput] = useState(isPayment && customer.balance > 0 ? String(round(customer.balance)) : '');
    const [method, setMethod] = useState<'cash' | 'card'>('cash');
    const [note, setNote] = useState('');

    const typed = input.trim() === '' ? NaN : round(Number(input));
    // Payment: money in. Correction: what the balance should be instead.
    const after = isPayment ? round(customer.balance - typed) : typed;
    const amount = round(after - customer.balance);
    const valid = Number.isFinite(typed) && (isPayment ? typed > 0 : !isSettled(amount) && note.trim() !== '');

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{isPayment ? `Payment from ${customer.name}` : 'Correct the balance'}</DialogTitle>
                    <DialogDescription>
                        {customer.balance < 0
                            ? `${customer.name} has ${fmt(-customer.balance)} in credit.`
                            : `${customer.name} owes ${fmt(customer.balance)}.`}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="entry-amount">{isPayment ? 'Amount paid' : 'New balance'}</Label>
                    <Input
                        id="entry-amount"
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        value={input}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setInput(e.target.value)}
                        className="tabular h-12 text-lg font-semibold md:text-lg"
                    />
                </div>

                {isPayment && (
                    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Paid with">
                        <Choice name="method" checked={method === 'cash'} onChange={() => setMethod('cash')}>Cash</Choice>
                        <Choice name="method" checked={method === 'card'} onChange={() => setMethod('card')}>Card</Choice>
                    </div>
                )}

                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="entry-note">{isPayment ? 'Note (optional)' : 'Reason'}</Label>
                    <Input id="entry-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)}/>
                </div>

                {Number.isFinite(after) && (
                    <div className="flex items-center justify-between gap-3 rounded-md bg-secondary px-4 py-2">
                        <span className="text-sm font-semibold">{after < 0 ? 'Left in credit' : 'Still owes'}</span>
                        <span className="price whitespace-nowrap text-2xl font-bold">{fmt(Math.abs(after))}</span>
                    </div>
                )}

                {!isOnline && (
                    <p className="text-sm text-warning" role="status">This needs a connection, so the balance stays right.</p>
                )}

                <DialogFooter>
                    <Button variant="outline" size="lg" onClick={onClose} disabled={addEntry.isPending}>Cancel</Button>
                    <Button
                        size="lg"
                        className="sm:flex-1"
                        disabled={!valid || !isOnline || addEntry.isPending}
                        onClick={() =>
                            addEntry.mutate(
                                {
                                    entryId,
                                    entry: {
                                        customerId: customer.id,
                                        date: new Date().toISOString(),
                                        type: kind,
                                        amount,
                                        ...(isPayment ? {method} : {}),
                                        ...(note.trim() ? {note: note.trim()} : {}),
                                        ...(employee ? {employeeId: employee.id, employeeName: employee.name} : {}),
                                    },
                                },
                                {onSuccess: onClose}
                            )
                        }
                    >
                        {addEntry.isPending ? 'Saving…' : isPayment ? 'Save payment' : 'Correct balance'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
