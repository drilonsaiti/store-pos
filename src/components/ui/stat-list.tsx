import {cn} from '@/lib/utils/cn';

export interface Stat {
    label: string;
    value: string;
}

/** A row of figures that belong together, split by lines. Wraps to two columns
 * on a phone. */
export function StatList({stats, className}: {stats: Stat[]; className?: string}) {
    return (
        <dl
            className={cn(
                'grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none',
                className
            )}
        >
            {stats.map(({label, value}, index) => (
                <div
                    key={label}
                    className={cn(
                        'flex flex-col gap-0.5 bg-card px-4 py-3 sm:px-5 sm:py-4',
                        // An odd last figure fills its row on a phone.
                        stats.length % 2 === 1 && index === 0 && 'col-span-2 sm:col-span-1'
                    )}
                >
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="price whitespace-nowrap text-2xl font-bold">{value}</dd>
                </div>
            ))}
        </dl>
    );
}
