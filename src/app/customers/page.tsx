'use client';

import {useMemo, useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {BookUser, ChevronRight, Search, UserPlus} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {Balance, isSettled} from '@/components/customers/balance';
import {CustomerForm} from '@/components/customers/customer-form';
import {Button} from '@/components/ui/button';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {EmptyState} from '@/components/ui/empty-state';
import {Input} from '@/components/ui/input';
import {Segmented} from '@/components/ui/segmented';
import {Skeleton} from '@/components/ui/skeleton';
import {StatList} from '@/components/ui/stat-list';
import {useCreateCustomer, useCustomers} from '@/hooks/use-customers';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useInfiniteList} from '@/hooks/use-infinite-list';
import {searchablePhone, searchProducts} from '@/lib/utils/search';

type Filter = 'owes' | 'all';

export default function CustomersPage() {
    const router = useRouter();
    const {data: customers, isLoading, isError} = useCustomers();
    const createCustomer = useCreateCustomer();
    const fmt = useFormatCurrency();
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState<Filter>('all');
    const [adding, setAdding] = useState(false);

    const owing = useMemo(() => (customers ?? []).filter((c) => !isSettled(c.balance) && c.balance > 0), [customers]);
    const totalOwed = owing.reduce((sum, c) => sum + c.balance, 0);

    const filtered = useMemo(() => {
        const base = filter === 'owes' ? [...owing].sort((a, b) => b.balance - a.balance) : (customers ?? []);
        if (!query.trim()) return base;
        // The product search also finds names written in the other alphabet.
        const ids = new Set(searchProducts(base.map((c) => ({...c, barCode: searchablePhone(c.phone)})), query, 200).map((c) => c.id));
        return base.filter((c) => ids.has(c.id));
    }, [customers, owing, filter, query]);
    const {visible, hasMore, sentinelRef, loadMore} = useInfiniteList(filtered);

    return (
        <AppShell title="Customers">
            <div className="mx-auto flex max-w-4xl flex-col gap-4 p-4 md:p-6">
                {isError && (
                    <p className="text-sm text-destructive" role="alert">
                        Could not load the customers. Check your connection and reload.
                    </p>
                )}

                {customers && customers.length > 0 && (
                    <StatList
                        stats={[
                            {label: 'Owed to you', value: fmt(totalOwed)},
                            {label: 'Customers who owe', value: String(owing.length)},
                        ]}
                    />
                )}

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="relative min-w-0 flex-1">
                        <Search
                            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <Input
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search by name or phone"
                            aria-label="Search customers"
                            className="pl-11"
                        />
                    </div>
                    <div className="flex gap-2">
                        <Segmented
                            label="Show"
                            className="flex-1 sm:flex-none"
                            segments={[
                                {value: 'all', label: 'All'},
                                {value: 'owes', label: 'Owes money', count: owing.length},
                            ]}
                            value={filter}
                            onChange={setFilter}
                        />
                        <Button className="shrink-0" onClick={() => setAdding(true)}>
                            <UserPlus className="h-4 w-4"/>
                            <span>Add<span className="hidden sm:inline"> customer</span></span>
                        </Button>
                    </div>
                </div>

                {isLoading && <Skeleton className="h-64"/>}

                {!isLoading && !isError && filtered.length === 0 && (
                    <EmptyState
                        className="rounded-lg border bg-card"
                        icon={BookUser}
                        title={customers?.length ? 'Nobody here' : 'No customers yet'}
                        description={
                            customers?.length
                                ? 'No customer matches this search or filter.'
                                : 'Add the people who may take goods now and pay later. Then choose “Pay later” when taking payment.'
                        }
                    />
                )}

                {filtered.length > 0 && (
                    <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                        {visible.map((customer) => (
                            <li key={customer.id}>
                                <Link
                                    href={`/customers/${customer.id}`}
                                    className="flex min-h-[3.75rem] items-center gap-3 px-4 py-2.5 hover:bg-secondary active:bg-secondary"
                                >
                                    <span className="min-w-0 flex-1">
                                        <span className="block break-words font-medium">{customer.name}</span>
                                        {customer.phone && (
                                            <span className="tabular block text-sm text-muted-foreground">{customer.phone}</span>
                                        )}
                                    </span>
                                    <Balance value={customer.balance} className="shrink-0"/>
                                    <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true"/>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                <div ref={sentinelRef} className="h-1"/>
                {hasMore && (
                    <Button variant="outline" className="self-center" onClick={loadMore}>
                        Load more ({filtered.length - visible.length} remaining)
                    </Button>
                )}
            </div>

            <Dialog open={adding} onOpenChange={setAdding}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Add customer</DialogTitle>
                    </DialogHeader>
                    <CustomerForm
                        existing={customers ?? []}
                        submitLabel="Add customer"
                        isSaving={createCustomer.isPending}
                        withNote
                        onCancel={() => setAdding(false)}
                        onSubmit={(input) =>
                            createCustomer.mutate(input, {onSuccess: ({id}) => router.push(`/customers/${id}`)})
                        }
                    />
                </DialogContent>
            </Dialog>
        </AppShell>
    );
}
