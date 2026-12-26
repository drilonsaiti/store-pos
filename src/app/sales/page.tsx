'use client';

import {useMemo, useState} from 'react';
import {Download, Receipt, Search} from 'lucide-react';
import {AppShell} from '@/components/layout/app-shell';
import {SalesTable} from '@/components/sales/sales-table';
import {EmptyState} from '@/components/ui/empty-state';
import {Skeleton} from '@/components/ui/skeleton';
import {Input} from '@/components/ui/input';
import {Segmented, type Segment} from '@/components/ui/segmented';
import {Button} from '@/components/ui/button';
import {ConfirmDialog} from '@/components/ui/confirm-dialog';
import {useDeleteSale, useRecentSales, useSale, useSales} from '@/hooks/use-sales';
import {useCanManage} from '@/hooks/use-staff-role';
import {useDebouncedValue} from '@/hooks/use-debounced-value';
import {useInfiniteList} from '@/hooks/use-infinite-list';
import {downloadCsv, salesToCsv} from '@/lib/utils/csv';
import type {Sale} from '@/types/sale';

type Period = 'today' | '7-days' | '30-days' | 'all';

const PERIODS: (Segment<Period> & {days?: number})[] = [
    {value: 'today', label: 'Today', days: 1},
    {value: '7-days', label: '7 days', days: 7},
    {value: '30-days', label: '30 days', days: 30},
    // Downloads the whole history, so only on request.
    {value: 'all', label: 'All time'},
];

/** Looks like a complete sale ID, so it can be fetched directly. */
const SALE_ID_PATTERN = /^[\w-]{15,}$/;

export default function SalesPage() {
    const [period, setPeriod] = useState<Period>('7-days');
    const days = PERIODS.find((p) => p.value === period)?.days;
    const recent = useRecentSales(days ?? 1, {enabled: days !== undefined});
    const all = useSales({enabled: days === undefined});
    const {data: sales, isLoading, isError} = days === undefined ? all : recent;

    const deleteSale = useDeleteSale();
    const canManage = useCanManage();
    const [queryInput, setQueryInput] = useState('');
    const query = useDebouncedValue(queryInput, 200).trim();
    const [pendingDelete, setPendingDelete] = useState<Sale | null>(null);

    const matches = useMemo(
        () => (sales ?? []).filter((s) => s.id.toLowerCase().includes(query.toLowerCase())),
        [sales, query]
    );
    // A complete ID outside the chosen period is looked up on its own instead of
    // downloading everything to search through it.
    const lookupId = !isLoading && matches.length === 0 && SALE_ID_PATTERN.test(query) ? query : undefined;
    const {data: found} = useSale(lookupId);
    const filtered = useMemo(() => (lookupId && found ? [found] : matches), [lookupId, found, matches]);

    const {visible, hasMore, loadMore, sentinelRef} = useInfiniteList(filtered, 20);

    return (
        <AppShell title="Sales">
            <div className="p-4 md:p-6">
                <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
                    <Segmented
                        label="Period"
                        className="w-full sm:w-fit"
                        segments={PERIODS}
                        value={period}
                        onChange={setPeriod}
                    />
                    <div className="flex gap-2 lg:ml-auto">
                        <div className="relative min-w-0 flex-1 lg:w-72">
                            <Search
                                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground"
                                aria-hidden="true"
                            />
                            <Input
                                value={queryInput}
                                onChange={(e) => setQueryInput(e.target.value)}
                                placeholder="Search by sale ID"
                                aria-label="Search by sale ID"
                                className="pl-11"
                            />
                        </div>
                        <Button
                            variant="outline"
                            className="shrink-0 px-3 sm:px-4"
                            aria-label="Export CSV"
                            onClick={() => downloadCsv('sales.csv', salesToCsv(filtered))}
                            disabled={filtered.length === 0}
                        >
                            <Download className="h-4 w-4"/>
                            <span className="hidden sm:inline">Export CSV</span>
                        </Button>
                    </div>
                </div>

                {isLoading && (
                    <div className="flex flex-col gap-3">
                        {Array.from({length: 6}).map((_, i) => (
                            <Skeleton key={i} className="h-14 w-full"/>
                        ))}
                    </div>
                )}

                {isError && <EmptyState icon={Receipt} title="Could not load sales"
                                        description="Check your connection and try again."/>}

                {!isLoading && !isError && filtered.length === 0 && (
                    query ? (
                        <EmptyState
                            icon={Receipt}
                            title="No matches"
                            description="Choose a longer period, or paste the complete sale ID to find it in all sales."
                        />
                    ) : (
                        <EmptyState
                            icon={Receipt}
                            title={period === 'all' ? 'No sales yet' : 'No sales in this period'}
                            description="Completed sales will appear here."
                        />
                    )
                )}

                {visible.length > 0 && (
                    <>
                        <SalesTable sales={visible} onDelete={canManage ? setPendingDelete : undefined}/>
                        <div ref={sentinelRef} className="h-1"/>
                        {hasMore && (
                            <div className="mt-4 flex justify-center">
                                <Button variant="outline" onClick={loadMore}>
                                    Load more ({filtered.length - visible.length} remaining)
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <ConfirmDialog
                open={Boolean(pendingDelete)}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title="Delete sale?"
                description={`Sale #${pendingDelete?.id.slice(-6).toUpperCase() ?? ''} will be permanently removed. This does not restore any stock quantities.`}
                confirmLabel="Delete"
                onConfirm={() => pendingDelete && deleteSale.mutate(pendingDelete)}
            />
        </AppShell>
    );
}
