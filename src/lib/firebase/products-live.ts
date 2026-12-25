import {subscribeToProducts} from './products';
import {FirebaseUnavailableError} from './client';
import type {Product} from '@/types/product';

/**
 * One live product listener for the whole app.
 *
 * The Realtime Database SDK forgets everything it downloaded once the last
 * listener on a path goes away, so a listener that lives inside a page downloads
 * the entire catalog again on every page change. This one is started once and
 * kept until sign-out; after the first download only changes are sent.
 */
type Listener = (products: Product[]) => void;

/** How long the first load may take before the page reports an error. The
 * listener stays on, so the products still appear once the connection is back. */
const FIRST_LOAD_TIMEOUT_MS = 15_000;

let unsubscribe: (() => void) | null = null;
let latest: Product[] | null = null;
let failure: Error | null = null;
const listeners = new Set<Listener>();
const waiting = new Set<{resolve: (products: Product[]) => void; reject: (error: Error) => void}>();

export function startLiveProducts(): void {
    if (unsubscribe) return;
    failure = null;
    unsubscribe = subscribeToProducts(
        (products) => {
            latest = products;
            waiting.forEach((w) => w.resolve(products));
            waiting.clear();
            listeners.forEach((l) => l(products));
        },
        (error) => {
            // The server closed the listener (e.g. taken off the staff list).
            // The next getLiveProducts() call starts a new one.
            unsubscribe = null;
            latest = null;
            failure = error;
            waiting.forEach((w) => w.reject(error));
            waiting.clear();
        }
    );
}

/** The current product list, from memory if the listener already has it. */
export function getLiveProducts(): Promise<Product[]> {
    try {
        startLiveProducts();
    } catch (error) {
        return Promise.reject(new FirebaseUnavailableError(error));
    }
    if (latest) return Promise.resolve(latest);
    if (failure) return Promise.reject(failure);

    return new Promise((resolve, reject) => {
        const entry = {
            resolve: (products: Product[]) => {
                clearTimeout(timer);
                resolve(products);
            },
            reject: (error: Error) => {
                clearTimeout(timer);
                reject(error);
            },
        };
        const timer = setTimeout(() => {
            waiting.delete(entry);
            reject(new FirebaseUnavailableError());
        }, FIRST_LOAD_TIMEOUT_MS);
        waiting.add(entry);
    });
}

export function onLiveProducts(listener: Listener): () => void {
    listeners.add(listener);
    if (latest) listener(latest);
    return () => {
        listeners.delete(listener);
    };
}

/** On sign-out: stop listening and forget the products. */
export function stopLiveProducts(): void {
    unsubscribe?.();
    unsubscribe = null;
    latest = null;
    failure = null;
    waiting.forEach((w) => w.reject(new FirebaseUnavailableError()));
    waiting.clear();
}
