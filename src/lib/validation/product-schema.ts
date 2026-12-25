import {z} from 'zod';

export const BARCODE_PATTERN = /^[0-9A-Za-z-]{1,64}$/;

/** A number the user has to fill in. Without this, an emptied field would count
 * as 0: a free product, or a stock count wiped out. */
const requiredNumber = (message: string) =>
    z.preprocess(
        (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
        z.coerce.number({error: message})
    );

/** `editing`: an existing product may already have negative stock (sold more than
 * was counted), and must stay editable. */
const makeProductSchema = ({editing}: {editing: boolean}) => z
    .object({
        name: z.string().trim().min(1, 'Product name is required').max(200, 'Use 200 characters or fewer'),
        barCode: z
            .string()
            .trim()
            .min(1, 'Barcode is required')
            .regex(BARCODE_PATTERN, 'Use up to 64 letters, numbers and hyphens'),
        price: requiredNumber('Enter a selling price').refine((n) => n >= 0, 'Selling price must be 0 or more'),
        // Left out for cashiers, who can't see or set it.
        purchasePrice: z.coerce.number().min(0, 'Purchase price must be 0 or more').optional(),
        // Not an integer check anymore — weight-tracked stock can be fractional (e.g. 12.5 kg on hand).
        quantity: requiredNumber('Enter a quantity').refine((n) => editing || n >= 0, 'Quantity must be 0 or more'),
        saleUnit: z.enum(['piece', 'weight']),
        weightUnit: z.enum(['kg', 'g']).optional(),
        packageEnabled: z.boolean().optional(),
        piecesPerPackage: z.coerce.number().optional(),
        packagePrice: z.coerce.number().optional(),
    })
    .superRefine((data, ctx) => {
        if (data.saleUnit === 'weight' && !data.weightUnit) {
            ctx.addIssue({code: 'custom', path: ['weightUnit'], message: 'Choose kg or g'});
        }
        if (data.saleUnit === 'piece' && data.packageEnabled) {
            if (!data.piecesPerPackage || data.piecesPerPackage <= 0) {
                ctx.addIssue({
                    code: 'custom',
                    path: ['piecesPerPackage'],
                    message: 'Enter pieces per package'
                });
            }
            if (!data.packagePrice || data.packagePrice <= 0) {
                ctx.addIssue({code: 'custom', path: ['packagePrice'], message: 'Enter package price'});
            }
        }
    });

export const productSchema = makeProductSchema({editing: false});
export const editProductSchema = makeProductSchema({editing: true});

/** Validated values (numbers coerced). */
export type ProductFormValues = z.output<typeof productSchema>;
/** What the form fields hold before validation. */
export type ProductFormInput = z.input<typeof productSchema>;