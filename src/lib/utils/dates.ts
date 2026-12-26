const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
});

/** e.g. formatDateTime(iso) -> "09 Aug 2026, 11:32" */
export function formatDateTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return dateTimeFormatter.format(date).replace(',', ',');
}

export function formatDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return dateFormatter.format(date);
}

const timeFormatter = new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit'});
const dayFormatter = new Intl.DateTimeFormat('en-GB', {weekday: 'long', day: 'numeric', month: 'long'});

/** e.g. "11:32" */
export function formatTime(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '—' : timeFormatter.format(date);
}

/** Heading for a day in a list: "Today" or "Thursday 24 December". */
export function formatDayHeading(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return isToday(iso) ? 'Today' : dayFormatter.format(date);
}

export function isToday(iso: string): boolean {
    const date = new Date(iso);
    const now = new Date();
    return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate()
    );
}


/** Local midnight of the given day, moved by `offsetDays`. Uses calendar days,
 * so it stays right across daylight-saving changes. */
export function startOfDay(date: Date, offsetDays = 0): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offsetDays);
}

/** Local midnight of a yyyy-mm-dd key, or null if it isn't a valid date (e.g.
 * a date field the user has cleared). */
export function parseDateKey(key: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!match) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return Number.isNaN(date.getTime()) ? null : date;
}

/** yyyy-mm-dd in LOCAL time. This is the canonical "which calendar day does
 * this timestamp belong to" helper — every day-bucketing feature (dashboard
 * revenue chart, top products, end-of-day report) keys off this, not a
 * hand-rolled toISOString() slice, which is UTC and can silently disagree
 * with this by a day near midnight for any store not in UTC. */
export function toDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}