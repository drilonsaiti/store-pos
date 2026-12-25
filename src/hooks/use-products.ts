'use client';

import {useMemo} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import * as api from '@/lib/firebase/products';
import {getLiveProducts} from '@/lib/firebase/products-live';
import type {Product, ProductInput, ProductUpdate} from '@/types/product';
import {buildBarcodeIndex} from '@/lib/utils/barcode';
import {PRODUCT_COSTS_KEY} from './use-product-costs';
import {toast} from 'sonner';

const PRODUCTS_KEY = ['products'] as const;


export function useProducts() {
    return useQuery({
        queryKey: PRODUCTS_KEY,
        // Answered from the app-wide live listener, not a separate download.
        queryFn: getLiveProducts,
        staleTime: 30_000,
    });
}

export function useProduct(id: string | undefined) {
    return useQuery({
        queryKey: ['products', id],
        queryFn: () => api.getProduct(id as string),
        enabled: Boolean(id),
    });
}

/** O(1) barcode -> product map, memoized off the live products query. */
export function useBarcodeIndex() {
    const {data: products} = useProducts();
    return useMemo(() => buildBarcodeIndex(products ?? []), [products]);
}

export function useCreateProduct() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (product: ProductInput) => api.createProduct(product),
        onSuccess: (created) => {
            // The live listener may have delivered it already.
            queryClient.setQueryData<Product[]>(PRODUCTS_KEY, (old) =>
                old?.some((p) => p.id === created.id) ? old : [created, ...(old ?? [])]
            );
            queryClient.invalidateQueries({queryKey: PRODUCT_COSTS_KEY});
            toast.success('Product added');
        },
        onError: (error) =>
            toast.error(
                error instanceof api.DuplicateBarcodeError || error instanceof api.ProductWriteRejectedError
                    ? error.message
                    : 'Could not add the product. Try again.'
            ),
    });
}

export function useBulkCreateProducts() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (products: ProductInput[]) => api.bulkCreateProducts(products),
        onSuccess: (created) => {
            queryClient.setQueryData<Product[]>(PRODUCTS_KEY, (old) => {
                const known = new Set(old?.map((p) => p.id));
                return [...created.filter((p) => !known.has(p.id)), ...(old ?? [])];
            });
            queryClient.invalidateQueries({queryKey: PRODUCT_COSTS_KEY});
            toast.success(`Imported ${created.length} product${created.length === 1 ? '' : 's'}`);
        },
        onError: (error) =>
            toast.error(
                error instanceof api.DuplicateBarcodeError || error instanceof api.ProductWriteRejectedError
                    ? `Import failed — ${error.message}`
                    : 'Import failed. No products were saved.'
            ),
    });
}

export function useUpdateProduct() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({id, changes}: { id: string; changes: ProductUpdate }) =>
            api.updateProduct(id, changes),
        onSuccess: () => {
            queryClient.invalidateQueries({queryKey: PRODUCTS_KEY});
            queryClient.invalidateQueries({queryKey: PRODUCT_COSTS_KEY});
            toast.success('Product updated');
        },
        onError: (error) =>
            toast.error(
                error instanceof api.DuplicateBarcodeError || error instanceof api.ProductWriteRejectedError
                    ? error.message
                    : 'Could not update the product. Try again.'
            ),
    });
}

export function useDeleteProduct() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.deleteProduct(id),
        onMutate: async (id) => {
            await queryClient.cancelQueries({queryKey: PRODUCTS_KEY});
            const previous = queryClient.getQueryData<Product[]>(PRODUCTS_KEY);
            queryClient.setQueryData<Product[]>(PRODUCTS_KEY, (old) => old?.filter((p) => p.id !== id));
            return {previous};
        },
        onError: (err, _id, context) => {
            queryClient.setQueryData(PRODUCTS_KEY, context?.previous);
            toast.error(
                err instanceof api.ProductWriteRejectedError
                    ? 'Only the store owner can delete products.'
                    : 'Could not delete the product. Try again.'
            );
        },
        onSuccess: () => toast.success('Product deleted'),
        onSettled: () => queryClient.invalidateQueries({queryKey: PRODUCTS_KEY}),
    });
}

export function useIncrementProductQuantity() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, delta }: { id: string; delta: number }) => api.incrementProductQuantity(id, delta),
        onSuccess: (newQuantity, { id }) => {
            queryClient.setQueryData<Product[]>(PRODUCTS_KEY, (old) =>
                old?.map((p) => (p.id === id ? { ...p, quantity: newQuantity } : p))
            );
            queryClient.invalidateQueries({ queryKey: ['products', id] });
        },
        onError: () => toast.error('Could not update stock. Try again.'),
    });
}