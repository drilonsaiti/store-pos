'use client';

import {useState} from 'react';
import {useForm, useWatch} from 'react-hook-form';
import {zodResolver} from '@hookform/resolvers/zod';
import {useRouter} from 'next/navigation';
import {
    type ProductFormInput,
    type ProductFormValues,
    editProductSchema,
    productSchema,
} from '@/lib/validation/product-schema';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Card, CardContent} from '@/components/ui/card';
import {useCanManage} from '@/hooks/use-staff-role';
import {useFormatCurrency} from '@/hooks/use-currency';
import type {Product, ProductInput} from '@/types/product';

interface Props {
    /** The product to edit, or just prefilled fields for a new one (no id).
     * For owners, `purchasePrice` holds the current cost. */
    product?: Product;
    /** Show the cost price field. Owners only. */
    showCost: boolean;
    /** `initial` is the product as it was when the form opened. */
    onSubmit: (values: ProductInput, initial: Product | undefined) => Promise<void>;
    submitLabel: string;
}

export function ProductForm({product, showCost, onSubmit, submitLabel}: Props) {
    const router = useRouter();
    const fmt = useFormatCurrency();
    const canManage = useCanManage();
    const isEditing = Boolean(product?.id);
    // Cashiers can rename a product and correct its stock. What it costs and how
    // it is scanned is the owner's to change; the database enforces this too.
    const pricingLocked = isEditing && !canManage;
    // Stock can change while the form is open, so compare with what was shown.
    const [initial] = useState(product);

    const {
        register,
        handleSubmit,
        control,
        formState: {errors, isSubmitting},
    } = useForm<ProductFormInput, unknown, ProductFormValues>({
        resolver: zodResolver(isEditing ? editProductSchema : productSchema),
        defaultValues: {
            name: product?.name ?? '',
            barCode: product?.barCode ?? '',
            price: product?.price ?? 0,
            purchasePrice: showCost ? (product?.purchasePrice ?? 0) : undefined,
            quantity: product?.quantity ?? 0,
            saleUnit: product?.saleUnit ?? 'piece',
            weightUnit: product?.weightUnit ?? 'kg',
            packageEnabled: Boolean(product?.packageOption),
            piecesPerPackage: product?.packageOption?.piecesPerPackage,
            packagePrice: product?.packageOption?.packagePrice,
        },
    });

    const saleUnit = useWatch({
        control,
        name: 'saleUnit',
    });

    const weightUnit = useWatch({
        control,
        name: 'weightUnit',
    });

    const packageEnabled = useWatch({
        control,
        name: 'packageEnabled',
    });

    const submit = handleSubmit(async (values) => {
        const productInput: ProductInput = {
            name: values.name,
            barCode: values.barCode,
            price: values.price,
            ...(showCost && values.purchasePrice !== undefined ? {purchasePrice: values.purchasePrice} : {}),
            quantity: values.quantity,
            saleUnit: values.saleUnit,
            weightUnit: values.weightUnit ?? 'kg',
            packageOption:
                values.saleUnit === 'piece' &&
                values.packageEnabled &&
                values.piecesPerPackage &&
                values.packagePrice
                    ? {
                          piecesPerPackage: values.piecesPerPackage,
                          packagePrice: values.packagePrice,
                      }
                    : null,
        };

        await onSubmit(productInput, initial);
    });

    return (
        <Card className="mx-auto max-w-xl">
            <CardContent className="pt-5">
                <form
                    onSubmit={submit}
                    className="flex flex-col gap-5"
                    noValidate
                >
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="name">Product name</Label>
                        <Input
                            id="name"
                            autoFocus
                            {...register('name')}
                            aria-invalid={Boolean(errors.name)}
                        />
                        {errors.name && (
                            <p className="text-sm text-destructive">
                                {errors.name.message}
                            </p>
                        )}
                    </div>

                    {pricingLocked ? (
                        <div className="rounded-md bg-secondary p-3 text-sm">
                            <p className="tabular">Barcode: {product?.barCode}</p>
                            <p className="tabular">
                                Price: {fmt(product?.price ?? 0)}
                                {product?.saleUnit === 'weight' && ` per ${product.weightUnit ?? 'kg'}`}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Only the store owner can change these.
                            </p>
                        </div>
                    ) : (
                        <>
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="barCode">Barcode</Label>
                        <Input
                            id="barCode"
                            // Text, not numeric: barcodes may contain letters
                            // and hyphens, which a number pad can't type.
                            inputMode="text"
                            autoCapitalize="characters"
                            autoComplete="off"
                            spellCheck={false}
                            className="tabular"
                            {...register('barCode')}
                            aria-invalid={Boolean(errors.barCode)}
                        />
                        <p className="text-xs text-muted-foreground">
                            Stored as text — leading zeroes are preserved.
                        </p>
                        {errors.barCode && (
                            <p className="text-sm text-destructive">
                                {errors.barCode.message}
                            </p>
                        )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label>Sold by</Label>

                        <div className="flex gap-2">
                            <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:text-primary">
                                <input
                                    type="radio"
                                    value="piece"
                                    className="sr-only"
                                    {...register('saleUnit')}
                                />
                                Piece
                            </label>

                            <label className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm has-[:checked]:border-primary has-[:checked]:text-primary">
                                <input
                                    type="radio"
                                    value="weight"
                                    className="sr-only"
                                    {...register('saleUnit')}
                                />
                                Weight (kg/g)
                            </label>
                        </div>
                    </div>

                    {saleUnit === 'weight' && (
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="weightUnit">
                                Weight unit
                            </Label>

                            <select
                                id="weightUnit"
                                {...register('weightUnit')}
                                className="h-11 rounded-md border border-input bg-background px-3 text-sm"
                            >
                                <option value="kg">Kilograms (kg)</option>
                                <option value="g">Grams (g)</option>
                            </select>

                            <p className="text-xs text-muted-foreground">
                                Selling price below is per{' '}
                                {weightUnit ?? 'kg'}.
                            </p>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                            <Label htmlFor="price">
                                {saleUnit === 'weight'
                                    ? `Price per ${weightUnit ?? 'kg'}`
                                    : 'Selling price'}
                            </Label>

                            <Input
                                id="price"
                                type="number"
                                step="0.01"
                                min="0"
                                {...register('price')}
                                aria-invalid={Boolean(errors.price)}
                            />

                            {errors.price && (
                                <p className="text-sm text-destructive">
                                    {errors.price.message}
                                </p>
                            )}
                        </div>

                        {showCost && (<div className="flex flex-col gap-1.5">
                            <Label htmlFor="purchasePrice">
                                Purchase price
                            </Label>

                            <Input
                                id="purchasePrice"
                                type="number"
                                step="0.01"
                                min="0"
                                {...register('purchasePrice')}
                                aria-invalid={Boolean(errors.purchasePrice)}
                            />

                            {errors.purchasePrice && (
                                <p className="text-sm text-destructive">
                                    {errors.purchasePrice.message}
                                </p>
                            )}
                        </div>)}
                    </div>
                        </>
                    )}

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="quantity">
                            {saleUnit === 'weight'
                                ? `Stock (${weightUnit ?? 'kg'})`
                                : 'Quantity'}
                        </Label>

                        <Input
                            id="quantity"
                            type="number"
                            step={saleUnit === 'weight' ? '0.01' : '1'}
                            {...(isEditing ? {} : {min: 0})}
                            {...register('quantity')}
                            aria-invalid={Boolean(errors.quantity)}
                        />

                        {errors.quantity && (
                            <p className="text-sm text-destructive">
                                {errors.quantity.message}
                            </p>
                        )}
                    </div>

                    {saleUnit === 'piece' && !pricingLocked && (
                        <div className="flex flex-col gap-3 rounded-md border p-3">
                            <label className="flex items-center gap-2 text-sm font-medium">
                                <input
                                    type="checkbox"
                                    {...register('packageEnabled')}
                                    className="h-4 w-4"
                                />
                                Also sell as a full package
                            </label>

                            {packageEnabled && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="flex flex-col gap-1.5">
                                        <Label htmlFor="piecesPerPackage">
                                            Pieces per package
                                        </Label>

                                        <Input
                                            id="piecesPerPackage"
                                            type="number"
                                            step="1"
                                            min="1"
                                            {...register('piecesPerPackage')}
                                        />

                                        {errors.piecesPerPackage && (
                                            <p className="text-sm text-destructive">
                                                {
                                                    errors.piecesPerPackage
                                                        .message
                                                }
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-col gap-1.5">
                                        <Label htmlFor="packagePrice">
                                            Package price
                                        </Label>

                                        <Input
                                            id="packagePrice"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            {...register('packagePrice')}
                                        />

                                        {errors.packagePrice && (
                                            <p className="text-sm text-destructive">
                                                {
                                                    errors.packagePrice
                                                        .message
                                                }
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex gap-3 pt-2">
                        <Button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1"
                        >
                            {isSubmitting ? 'Saving…' : submitLabel}
                        </Button>

                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => router.back()}
                        >
                            Cancel
                        </Button>
                    </div>
                </form>
            </CardContent>
        </Card>
    );
}

