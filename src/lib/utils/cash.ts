export function getQuickCashAmounts(total: number): number[] {
    const exact = Math.round(total * 100) / 100;
    const amounts = new Set<number>([exact]);
    for (const step of [5, 10, 20, 50, 100, 500, 1000, 5000]) {
        // Nobody rounds 1,374 to 1,375. Offer the notes people really hand over.
        if (step < total / 200) continue;
        const rounded = Math.ceil(total / step) * step;
        if (rounded > total) amounts.add(rounded);
    }
    return Array.from(amounts)
        .sort((a, b) => a - b)
        .slice(0, 5);
}
