/**
 * Cyrillic characters that are visually identical or near-identical to a
 * Latin letter, mapped to that Latin letter. Lets "с" (Cyrillic es) match
 * a search for "c", covering accidental keyboard-layout typing or text
 * copy-pasted from a Cyrillic source.
 */
const CYRILLIC_TO_LATIN: Record<string, string> = {
    а: 'a', в: 'v', е: 'e', ё: 'e', з: '3', и: 'i', й: 'i', к: 'k', м: 'm',
    н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x', ь: '',
    А: 'a', В: 'v', Е: 'e', Ё: 'e', З: '3', И: 'i', Й: 'i', К: 'k', М: 'm',
    Н: 'h', О: 'o', Р: 'p', С: 'c', Т: 't', У: 'y', Х: 'x', Ь: '',
};

/**
 * Normalizes text for fuzzy search: lowercases, strips diacritics via
 * Unicode NFD decomposition (ë -> e, ç -> c, etc.), maps look-alike
 * Cyrillic letters to Latin, and collapses whitespace. Two strings that
 * "look the same" to someone typing on a phone should match.
 */
export function normalizeSearchText(text: string): string {
    return text
        .split('')
        .map((ch) => CYRILLIC_TO_LATIN[ch] ?? ch)
        .join('')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') // strip combining diacritical marks
        .toLowerCase()
        .trim()
        .replace(/\s+/g, ' ');
}

/** How Macedonian and Serbian letters sound in Latin, so "mleko" finds "млеко"
 * and "goran" finds "Горан". Letters with a hat or accent (ч = č, ш = š) lose
 * it, as they do in Latin names. */
const CYRILLIC_SOUNDS: Record<string, string> = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ѓ: 'g', ђ: 'd', е: 'e', ж: 'z', з: 'z', ѕ: 'dz', и: 'i', ј: 'j',
    к: 'k', л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ќ: 'k', ћ: 'c',
    у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'c', џ: 'dz', ш: 's',
};

/** Text by its sound: the same for "Шампо", "šampo" and "shampo". */
function normalizeBySound(text: string): string {
    return text
        .toLowerCase()
        .replace(/[\u0400-\u045f]/g, (letter) => CYRILLIC_SOUNDS[letter] ?? letter)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        // The other ways to write those sounds without accents.
        .replace(/([scz])h/g, '$1')
        .replace(/([gk])j/g, '$1')
        .trim()
        .replace(/\s+/g, ' ');
}

/** Normalizing is by far the slowest part of a search, and product names hardly
 * ever change, so each name is only normalized once. */
const MAX_REMEMBERED_NAMES = 50_000;

function remember(normalize: (name: string) => string): (name: string) => string {
    const known = new Map<string, string>();
    return (name) => {
        let normalized = known.get(name);
        if (normalized === undefined) {
            if (known.size >= MAX_REMEMBERED_NAMES) known.clear();
            normalized = normalize(name);
            known.set(name, normalized);
        }
        return normalized;
    };
}

const normalizeOnce = remember(normalizeSearchText);
const soundOnce = remember(normalizeBySound);

/** Products whose name contains every word of the query, or whose barcode
 * contains the query. Stops as soon as `limit` matches are found. Names that
 * only match by sound, in the other alphabet, come after the direct matches. */
export function searchProducts<T extends {name: string; barCode: string}>(
    products: T[],
    query: string,
    limit = Infinity
): T[] {
    const barcode = query.trim().toLowerCase();
    if (!barcode) return products.slice(0, limit);
    const words = normalizeSearchText(query).split(' ');

    const matches: T[] = [];
    for (const product of products) {
        if (matches.length >= limit) break;
        const name = normalizeOnce(product.name);
        if (words.every((word) => name.includes(word)) || product.barCode.toLowerCase().includes(barcode)) {
            matches.push(product);
        }
    }

    const sounds = normalizeBySound(query).split(' ');
    if (matches.length < limit && sounds[0]) {
        const found = new Set(matches);
        for (const product of products) {
            if (matches.length >= limit) break;
            const name = soundOnce(product.name);
            if (!found.has(product) && sounds.every((word) => name.includes(word))) matches.push(product);
        }
    }
    return matches;
}

/**
 * True if every word in the query appears somewhere in the target, after
 * normalization — so "eks 250" matches "Eks Pjeshkë 250 ml" even though
 * "pjeshkë" sits between the two query words, and "pjeshke" matches
 * "pjeshkë" because the diacritic is stripped on both sides.
 */
export function matchesSearchQuery(target: string, query: string): boolean {
    const normalizedQuery = normalizeSearchText(query);
    if (!normalizedQuery) return true;
    const normalizedTarget = normalizeSearchText(target);
    if (normalizedQuery.split(' ').every((word) => normalizedTarget.includes(word))) return true;
    const sound = normalizeBySound(target);
    return normalizeBySound(query).split(' ').every((word) => sound.includes(word));
}

/** A phone number as saved and without spaces, so both ways of typing it work. */
export function searchablePhone(phone: string | undefined): string {
    return phone ? `${phone} ${phone.replace(/[^+\d]/g, '')}` : '';
}
