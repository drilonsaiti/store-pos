'use client';

import {useState} from 'react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {normalizeSearchText} from '@/lib/utils/search';
import type {Customer, CustomerInput} from '@/types/customer';

interface Props {
    /** Set when editing. */
    customer?: Customer | undefined;
    /** Typed name to start from. */
    defaultName?: string;
    /** Everyone already in the list, to warn about adding someone twice. */
    existing: Customer[];
    submitLabel: string;
    isSaving: boolean;
    withNote?: boolean;
    onSubmit: (input: CustomerInput) => void;
    onCancel: () => void;
}

export function CustomerForm({
                                 customer,
                                 defaultName = '',
                                 existing,
                                 submitLabel,
                                 isSaving,
                                 withNote = false,
                                 onSubmit,
                                 onCancel,
                             }: Props) {
    const [name, setName] = useState(customer?.name ?? defaultName);
    const [phone, setPhone] = useState(customer?.phone ?? '');
    const [note, setNote] = useState(customer?.note ?? '');
    const sameName = name.trim() !== '' && existing.some(
        (c) => c.id !== customer?.id && normalizeSearchText(c.name) === normalizeSearchText(name.trim())
    );

    return (
        <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) onSubmit({name, phone, ...(withNote ? {note} : {note: customer?.note ?? ''})});
            }}
        >
            <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-name">Name</Label>
                <Input id="customer-name" value={name} maxLength={200} autoComplete="off"
                       onChange={(e) => setName(e.target.value)}/>
                {sameName && (
                    <p className="text-sm text-warning">
                        There is already a customer with this name. Add something to tell them apart.
                    </p>
                )}
            </div>
            <div className="flex flex-col gap-1.5">
                <Label htmlFor="customer-phone">Phone (optional)</Label>
                <Input id="customer-phone" type="tel" value={phone} maxLength={40} autoComplete="off"
                       onChange={(e) => setPhone(e.target.value)}/>
            </div>
            {withNote && (
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="customer-note">Note (optional)</Label>
                    <Input id="customer-note" value={note} maxLength={500} autoComplete="off"
                           onChange={(e) => setNote(e.target.value)}/>
                </div>
            )}
            <div className="flex gap-2">
                <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>Cancel</Button>
                <Button type="submit" className="flex-1" disabled={!name.trim() || isSaving}>
                    {isSaving ? 'Saving…' : submitLabel}
                </Button>
            </div>
        </form>
    );
}
