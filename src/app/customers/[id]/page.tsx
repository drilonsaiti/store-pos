'use client';

import {useState} from 'react';
import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {Banknote, Ellipsis, Pencil, Scale, Trash2} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {isSettled} from '@/components/customers/balance';
import {CustomerForm} from '@/components/customers/customer-form';
import {TabEntryDialog} from '@/components/customers/tab-entry-dialog';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {Dialog, DialogContent, DialogHeader, DialogTitle} from '@/components/ui/dialog';
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu';
import {Skeleton} from '@/components/ui/skeleton';
import {useCustomer, useCustomers, useDeleteCustomer, useTabEntries, useUpdateCustomer} from '@/hooks/use-customers';
import {useFormatCurrency} from '@/hooks/use-currency';
import {useCanManage} from '@/hooks/use-staff-role';
import {formatDateTime} from '@/lib/utils/dates';
import type {TabEntry} from '@/types/customer';

function describe(entry: TabEntry): string {
    switch (entry.type) {
        case 'sale':
            return 'Bought on balance';
        case 'refund':
            return 'Goods returned';
        case 'payment':
            return entry.method === 'card' ? 'Paid by card' : 'Paid in cash';
        case 'correction':
            return 'Balance corrected';
    }
}

export default function CustomerPage() {
    const {id} = useParams<{id: string}>();
    const router = useRouter();
    const {data: customer, isLoading, isError} = useCustomer(id);
    const {data: entries, isLoading: entriesLoading, isError: entriesError} = useTabEntries(id);
    const {data: customers = []} = useCustomers();
    const updateCustomer = useUpdateCustomer(id);
    const deleteCustomer = useDeleteCustomer();
    const canManage = useCanManage();
    const fmt = useFormatCurrency();
    const [dialog, setDialog] = useState<'payment' | 'correction' | 'edit' | 'delete' | null>(null);

    return (
        <AppShell title="Customer">
            <div className="mx-auto flex max-w-3xl flex-col gap-4 p-4 md:p-6">
                {isLoading && <Skeleton className="h-48"/>}
                {isError && (
                    <p className="text-sm text-destructive" role="alert">
                        Could not load this customer. Check your connection and reload.
                    </p>
                )}
                {!isLoading && !isError && !customer && <p className="text-muted-foreground">Customer not found.</p>}

                {customer && (
                    <Card>
                        <CardContent className="p-4 sm:p-6">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <h2 className="break-words text-xl font-bold">{customer.name}</h2>
                                    {customer.phone && (
                                        <a href={`tel:${customer.phone.replace(/[^+\d]/g, '')}`}
                                           className="tabular inline-flex min-h-8 items-center text-sm text-primary hover:underline">
                                            {customer.phone}
                                        </a>
                                    )}
                                    {customer.note && <p className="break-words text-sm text-muted-foreground">{customer.note}</p>}
                                </div>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <Button variant="outline" size="icon" aria-label="More actions" className="shrink-0">
                                            <Ellipsis className="h-5 w-5"/>
                                        </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={() => setDialog('edit')}>
                                            <Pencil className="h-4 w-4 text-muted-foreground"/>
                                            Edit
                                        </DropdownMenuItem>
                                        {canManage && (
                                            <>
                                                <DropdownMenuItem onClick={() => setDialog('correction')}>
                                                    <Scale className="h-4 w-4 text-muted-foreground"/>
                                                    Correct balance
                                                </DropdownMenuItem>
                                                <DropdownMenuItem disabled={!isSettled(customer.balance)}
                                                                  onClick={() => setDialog('delete')}>
                                                    <Trash2 className="h-4 w-4 text-muted-foreground"/>
                                                    {isSettled(customer.balance) ? 'Delete' : 'Delete (settle the balance first)'}
                                                </DropdownMenuItem>
                                            </>
                                        )}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </div>

                            <div className="mt-5 flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-end sm:justify-between">
                                <div>
                                    <p className="text-sm text-muted-foreground">
                                        {isSettled(customer.balance) ? 'Nothing to pay' : customer.balance > 0 ? 'Owes' : 'In credit'}
                                    </p>
                                    <p className="price whitespace-nowrap text-[2.5rem] font-extrabold leading-none">
                                        {fmt(isSettled(customer.balance) ? 0 : Math.abs(customer.balance))}
                                    </p>
                                </div>
                                <Button size="lg" onClick={() => setDialog('payment')}>
                                    <Banknote className="h-5 w-5"/>
                                    Take payment
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                )}

                {customer && (
                    <Card>
                        <CardHeader>
                            <CardTitle>History</CardTitle>
                        </CardHeader>
                        <CardContent className="px-0 pb-1 sm:px-0 sm:pb-1">
                            {entriesLoading && <Skeleton className="mx-4 mb-4 h-24 sm:mx-5"/>}
                            {entriesError && (
                                <p className="px-4 pb-4 text-sm text-destructive sm:px-5">Could not load the history.</p>
                            )}
                            {entries?.length === 0 && (
                                <p className="px-4 pb-4 text-sm text-muted-foreground sm:px-5">
                                    Purchases with “Pay later” and payments appear here.
                                </p>
                            )}
                            <ul className="divide-y border-t empty:hidden">
                                {entries?.map((entry) => (
                                    <li key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
                                        <div className="min-w-0 text-sm">
                                            {entry.saleId ? (
                                                <Link href={`/sales/${entry.saleId}`}
                                                      className="inline-flex min-h-6 items-center font-medium hover:underline">
                                                    {describe(entry)}
                                                </Link>
                                            ) : (
                                                <p className="font-medium">{describe(entry)}</p>
                                            )}
                                            <p className="tabular text-muted-foreground">
                                                {formatDateTime(entry.date)}
                                                {entry.employeeName && <span className="ml-3">{entry.employeeName}</span>}
                                            </p>
                                            {entry.note && <p className="break-words text-muted-foreground">{entry.note}</p>}
                                        </div>
                                        <span className={`tabular shrink-0 font-semibold ${entry.amount < 0 ? 'text-success' : ''}`}>
                                            {entry.amount < 0 ? '−' : '+'}{fmt(Math.abs(entry.amount))}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </CardContent>
                    </Card>
                )}
            </div>

            {customer && (dialog === 'payment' || dialog === 'correction') && (
                <TabEntryDialog customer={customer} kind={dialog} onClose={() => setDialog(null)}/>
            )}

            {customer && (
                <Dialog open={dialog === 'edit'} onOpenChange={(open) => !open && setDialog(null)}>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Edit customer</DialogTitle>
                        </DialogHeader>
                        <CustomerForm
                            customer={customer}
                            existing={customers}
                            submitLabel="Save"
                            isSaving={updateCustomer.isPending}
                            withNote
                            onCancel={() => setDialog(null)}
                            onSubmit={(input) => updateCustomer.mutate(input, {onSuccess: () => setDialog(null)})}
                        />
                    </DialogContent>
                </Dialog>
            )}

            <ConfirmDialog
                open={dialog === 'delete'}
                onOpenChange={(open) => !open && setDialog(null)}
                title="Delete customer?"
                description={`${customer?.name ?? ''} will be removed. Past sales stay as they are.`}
                confirmLabel="Delete"
                onConfirm={() => deleteCustomer.mutate(id, {onSuccess: () => router.push('/customers')})}
            />
        </AppShell>
    );
}
