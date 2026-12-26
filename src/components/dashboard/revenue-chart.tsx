'use client';

import {useState} from 'react';
import type {DailyRevenuePoint} from '@/lib/utils/analytics';
import {useFormatCurrency} from '@/hooks/use-currency';
import {cn} from '@/lib/utils/cn';

/** Smallest round number at or above `value` that halves cleanly. */
export function niceMax(value: number): number {
    if (value <= 0) return 100;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const step = [1, 2, 3, 4, 5, 6, 8, 10].find((s) => s * magnitude >= value) ?? 10;
    return step * magnitude;
}

/** Revenue per day, oldest to newest; the last bar is today. Plain elements
 * instead of a chart library, so it adds nothing to load and fits any width. */
export function RevenueChart({data}: {data: DailyRevenuePoint[]}) {
    const fmt = useFormatCurrency();
    const [active, setActive] = useState<number | null>(null);
    const max = niceMax(Math.max(0, ...data.map((d) => d.revenue)));
    const last = data.length - 1;
    const point = active === null ? undefined : data[active];

    return (
        <figure className="m-0">
            <div className="flex gap-2" aria-hidden="true">
                <div className="tabular flex h-40 shrink-0 flex-col justify-between text-right text-xs text-muted-foreground sm:h-48">
                    {[max, max / 2, 0].map((tick) => (
                        <span key={tick} className="-my-2 h-4 leading-4">{tick.toLocaleString('en-IE')}</span>
                    ))}
                </div>

                <div className="min-w-0 flex-1" onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
                    <div className="relative h-40 sm:h-48">
                        <div className="absolute inset-0 flex flex-col justify-between">
                            <div className="border-t"/>
                            <div className="border-t"/>
                            <div className="border-t border-input"/>
                        </div>

                        <div className="absolute inset-0 flex">
                            {data.map((d, i) => (
                                // The whole column reacts, not just the bar. A mouse
                                // shows a day on hover; a tap keeps it open until the
                                // next tap.
                                <div
                                    key={d.date}
                                    className="flex min-w-0 flex-1 items-end justify-center px-[2px] sm:px-1"
                                    onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                                    onPointerDown={(e) =>
                                        e.pointerType !== 'mouse' && setActive((current) => (current === i ? null : i))
                                    }
                                >
                                    <div
                                        className={cn(
                                            'w-full max-w-9 rounded-t-[4px] bg-chart transition-opacity',
                                            active !== null && active !== i && 'opacity-50'
                                        )}
                                        style={{height: `${(d.revenue / max) * 100}%`}}
                                    />
                                </div>
                            ))}
                        </div>

                        {point && active !== null && (
                            <div
                                className="pointer-events-none absolute z-10 whitespace-nowrap rounded-md border bg-popover px-3 py-1.5 text-sm shadow-lg"
                                style={{
                                    left: `${((active + 0.5) / data.length) * 100}%`,
                                    bottom: `min(calc(${(point.revenue / max) * 100}% + 6px), calc(100% - 2.5rem))`,
                                    // Slides from left- to right-aligned, so it stays inside the chart.
                                    transform: `translateX(-${((active + 0.5) / data.length) * 100}%)`,
                                }}
                            >
                                <p className="text-xs text-muted-foreground">
                                    {active === last ? 'Today so far' : point.label}
                                </p>
                                <p className="tabular font-semibold">{fmt(point.revenue)}</p>
                            </div>
                        )}
                    </div>

                    <div className="mt-2 flex text-xs text-muted-foreground">
                        {data.map((d, i) => {
                            const fromEnd = last - i;
                            return (
                                <span key={d.date} className="relative h-4 min-w-0 flex-1">
                                    <span
                                        className={cn(
                                            'absolute left-1/2 -translate-x-1/2 whitespace-nowrap',
                                            fromEnd % 2 === 1 && 'hidden',
                                            fromEnd % 4 !== 0 && 'max-sm:hidden',
                                            i === last && 'left-auto right-0 translate-x-0 font-semibold text-foreground'
                                        )}
                                    >
                                        {i === last ? 'Today' : d.label}
                                    </span>
                                </span>
                            );
                        })}
                    </div>
                </div>
            </div>

            <table className="sr-only">
                <caption>Revenue per day, last {data.length} days</caption>
                <thead>
                    <tr><th scope="col">Day</th><th scope="col">Revenue</th></tr>
                </thead>
                <tbody>
                    {data.map((d) => (
                        <tr key={d.date}><th scope="row">{d.label}</th><td>{fmt(d.revenue)}</td></tr>
                    ))}
                </tbody>
            </table>
        </figure>
    );
}
