import Papa from 'papaparse';
import type {Product, ProductInput, WeightUnit} from '@/types/product';
import type {Sale} from '@/types/sale';
import {BARCODE_PATTERN} from '@/lib/validation/product-schema';

export function downloadCsv(filename: string, csv: string) {
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

const PRODUCT_FIELDS = [
    'name',
    'barCode',
    'price',
    'purchasePrice',
    'quantity',
    'saleUnit',
    'weightUnit',
    'piecesPerPackage',
    'packagePrice',
] as const;

/** `costOf` is only given for owners; without it the cost column is left out. */
export function productsToCsv(
    products: Product[],
    costOf?: (product: Product) => number | undefined
): string {
    const fields = PRODUCT_FIELDS.filter((field) => costOf || field !== 'purchasePrice');
    const data = products.map((p) => [
        csvSafe(p.name),
        csvSafe(p.barCode),
        String(p.price),
        ...(costOf ? [String(costOf(p) ?? '')] : []),
        String(p.quantity),
        csvSafe(p.saleUnit),
        csvSafe(p.weightUnit ?? 'kg'),
        p.packageOption ? String(p.packageOption.piecesPerPackage) : '',
        p.packageOption ? String(p.packageOption.packagePrice) : '',
    ]);

    return Papa.unparse({fields, data});
}

/** A blank cell is missing, not zero: Number('') would quietly give 0. */
function parseCell(value: string | undefined): number {
    return value === undefined || value.trim() === '' ? NaN : Number(value);
}

export interface ProductCsvRow {
    row: number;
    data: ProductInput;
}

export interface ProductCsvError {
    row: number;
    message: string;
}

export interface ParseProductsCsvResult {
    rows: ProductCsvRow[];
    errors: ProductCsvError[];
}

/**
 * Parses a product import CSV. Required columns: name, barCode, price,
 * quantity, and purchasePrice when `withCost` is set (owners). Optional: saleUnit ("piece"/"weight", defaults
 * to piece), weightUnit ("kg"/"g", defaults to kg), piecesPerPackage +
 * packagePrice (both required together to enable package pricing).
 */
export function parseProductsCsv(
    text: string,
    existingBarcodes: Set<string> = new Set(),
    {withCost = true}: {withCost?: boolean} = {}
): ParseProductsCsvResult {
    const parsed = Papa.parse<Record<string, string>>(text, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h) => h.trim().toLowerCase(),
    });

    const rows: ProductCsvRow[] = [];
    const errors: ProductCsvError[] = [];
    const seenInFile = new Set<string>();

    parsed.data.forEach((raw, i) => {
        const rowNumber = i + 2;
        const name = (raw.name ?? '').trim();
        const barCode = (raw.barcode ?? '').trim();
        const price = parseCell(raw.price);
        const purchasePrice = parseCell(raw.purchaseprice ?? raw['purchase price']);
        const quantity = parseCell(raw.quantity);

        if (!name) {
            errors.push({row: rowNumber, message: 'Missing product name'});
            return;
        }
        if (!barCode) {
            errors.push({row: rowNumber, message: 'Missing barcode'});
            return;
        }
        if (!BARCODE_PATTERN.test(barCode)) {
            errors.push({
                row: rowNumber,
                message: `Barcode "${barCode}" can only have letters, numbers and hyphens (up to 64)`,
            });
            return;
        }
        if (seenInFile.has(barCode)) {
            errors.push({row: rowNumber, message: `Duplicate barcode "${barCode}" (also used earlier in this file)`});
            return;
        }
        if (existingBarcodes.has(barCode)) {
            errors.push({row: rowNumber, message: `Barcode "${barCode}" already exists in your catalog`});
            return;
        }
        seenInFile.add(barCode);
        if (!Number.isFinite(price) || price < 0) {
            errors.push({row: rowNumber, message: raw.price?.trim() ? `Invalid price "${raw.price}"` : 'Missing price'});
            return;
        }
        if (withCost && (!Number.isFinite(purchasePrice) || purchasePrice < 0)) {
            errors.push({row: rowNumber, message: 'Invalid purchase price'});
            return;
        }
        if (!Number.isFinite(quantity) || quantity < 0) {
            errors.push({row: rowNumber, message: raw.quantity?.trim() ? `Invalid quantity "${raw.quantity}"` : 'Missing quantity'});
            return;
        }

        const saleUnit =
            (raw.saleunit ?? 'piece').trim().toLowerCase() === 'weight'
                ? 'weight'
                : 'piece';

        const weightUnit: WeightUnit =
            (raw.weightunit ?? 'kg').trim().toLowerCase() === 'g'
                ? 'g'
                : 'kg';

        const piecesPerPackage = Number(raw.piecesperpackage);
        const packagePrice = Number(raw.packageprice);

        const packageOption =
            Number.isFinite(piecesPerPackage) &&
            piecesPerPackage > 0 &&
            Number.isFinite(packagePrice) &&
            packagePrice > 0
                ? {piecesPerPackage, packagePrice}
                : null;

        rows.push({
            row: rowNumber,
            data: {
                name,
                barCode,
                price,
                ...(withCost ? {purchasePrice} : {}),
                quantity,
                saleUnit,
                weightUnit,
                packageOption,
            },
        });
    });

    return {rows, errors};
}

export function salesToCsv(sales: Sale[]): string {
    const fields = [
        'saleId',
        'date',
        'product',
        'barCode',
        'unit',
        'unitPrice',
        'quantity',
        'subtotal',
        'saleTotal',
        // New columns go last, so spreadsheets made for the old ones still fit.
        'saleDiscount',
        'paidWith',
        'customer',
    ];

    const data = sales.flatMap((sale) =>
        sale.products.map((line) => [
            csvSafe(sale.id),
            csvSafe(sale.date),
            csvSafe(line.name),
            csvSafe(line.barCode),
            csvSafe(
                line.unitLabel ??
                    (line.mode === 'package' ? 'package' : 'pc')
            ),
            String(line.price),
            String(line.quantity),
            String(line.price * line.quantity),
            String(sale.totalPrice),
            String(sale.discount ?? 0),
            sale.paymentMethod === 'later' ? 'pay later' : (sale.paymentMethod ?? 'cash'),
            csvSafe(sale.customerName ?? ''),
        ])
    );

    return Papa.unparse({fields, data});
}

function csvSafe(value: string): string {
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}
