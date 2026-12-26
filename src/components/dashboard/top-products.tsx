import type {TopProductPoint} from '@/lib/utils/analytics';

/** Best sellers with a bar each, so long product names keep their full width. */
export function TopProducts({data}: {data: TopProductPoint[]}) {
    const max = data[0]?.quantity ?? 0;

    return (
        <ol className="flex flex-col gap-3.5">
            {data.map((product) => (
                <li key={product.name}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="min-w-0 break-words font-medium">{product.name}</span>
                        <span className="tabular shrink-0 text-muted-foreground">
                            {product.quantity.toLocaleString('en-IE', {maximumFractionDigits: 1})} sold
                        </span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-r-[4px] bg-chart" style={{width: `${(product.quantity / max) * 100}%`}}/>
                </li>
            ))}
        </ol>
    );
}
