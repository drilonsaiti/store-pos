'use client';

import {useMemo, useState} from 'react';
import {UserPlus} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Skeleton} from '@/components/ui/skeleton';
import {useCreateCustomer, useCustomers} from '@/hooks/use-customers';
import {useFormatCurrency} from '@/hooks/use-currency';
import {searchablePhone, searchProducts} from '@/lib/utils/search';
import type {Customer} from '@/types/customer';
import {Balance} from './balance';
import {CustomerForm} from './customer-form';

const SHOWN = 5;

interface Props {
    selected: Customer | null;
    onSelect: (customer: Customer | null) => void;
    /** What this sale adds to their balance. */
    amount: number;
}

/** Whose balance a sale goes on. */
export function CustomerPicker({selected, onSelect, amount}: Props) {
    const {data: customers = [], isLoading, isError} = useCustomers();
    const createCustomer = useCreateCustomer();
    const fmt = useFormatCurrency();
    const [query, setQuery] = useState('');
    const [adding, setAdding] = useState(false);

    const matches = useMemo(() => {
        if (!query.trim()) {
            // Whoever already has a balance is the likeliest to add to it.
            return [...customers].sort((a, b) => b.balance - a.balance).slice(0, SHOWN);
        }
        // The product search also finds names written in the other alphabet.
        return searchProducts(customers.map((c) => ({...c, barCode: searchablePhone(c.phone)})), query, SHOWN);
    }, [customers, query]);

    if (selected) {
        // The list may have been refreshed since they were picked.
        const balance = customers.find((c) => c.id === selected.id)?.balance ?? selected.balance;
        return (
            <div className="rounded-md border border-primary bg-accent p-3">
                <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 break-words font-semibold">{selected.name}</p>
                    <Button type="button" variant="ghost" className="-my-1.5 px-3 text-primary" onClick={() => onSelect(null)}>
                        Change
                    </Button>
                </div>
                <dl className="tabular mt-1 flex justify-between gap-3 text-sm">
                    <div>
                        <dt className="text-muted-foreground">Owes now</dt>
                        <dd className="font-medium">{fmt(balance)}</dd>
                    </div>
                    <div className="text-right">
                        <dt className="text-muted-foreground">After this sale</dt>
                        <dd className="font-semibold">{fmt(balance + amount)}</dd>
                    </div>
                </dl>
            </div>
        );
    }

    if (adding) {
        return (
            <CustomerForm
                defaultName={query}
                existing={customers}
                submitLabel="Add customer"
                isSaving={createCustomer.isPending}
                onCancel={() => setAdding(false)}
                onSubmit={(input) =>
                    createCustomer.mutate(input, {
                        onSuccess: (customer) => {
                            setAdding(false);
                            onSelect(customer);
                        },
                    })
                }
            />
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search customers by name or phone"
                aria-label="Search customers"
                autoComplete="off"
            />
            {isLoading && <Skeleton className="h-11"/>}
            {isError && (
                <p className="text-sm text-destructive" role="alert">
                    Customers can’t be loaded without a connection. Take cash or card, or hold this sale.
                </p>
            )}
            {matches.length > 0 && (
                <ul className="divide-y overflow-hidden rounded-md border" aria-label="Customers">
                    {matches.map((customer) => (
                        <li key={customer.id}>
                            <button
                                type="button"
                                onClick={() => onSelect(customers.find((c) => c.id === customer.id) ?? null)}
                                className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-sm hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                            >
                                <span className="min-w-0">
                                    <span className="block break-words font-medium">{customer.name}</span>
                                    {customer.phone && <span className="tabular block text-xs text-muted-foreground">{customer.phone}</span>}
                                </span>
                                <Balance value={customer.balance} className="shrink-0 font-medium"/>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {!isLoading && !isError && query.trim() !== '' && matches.length === 0 && (
                <p className="text-sm text-muted-foreground">No customer matches “{query.trim()}”.</p>
            )}
            {!isError && (
                <Button type="button" variant="outline" onClick={() => setAdding(true)}>
                    <UserPlus className="h-4 w-4"/>
                    New customer
                </Button>
            )}
        </div>
    );
}
