import {describe, expect, it} from 'vitest';
import {searchProducts, searchablePhone} from '../search';

const products = [
    {name: 'Eks Pjeshkë 250 ml', barCode: '5300001'},
    {name: 'Qumësht 1L', barCode: 'ABC-12'},
    {name: 'Pjeshkë e freskët', barCode: '5300002'},
];
const names = (query: string, limit?: number) => searchProducts(products, query, limit).map((p) => p.name);

describe('searchProducts', () => {
    it('matches all words in any place, ignoring accents and case', () => {
        expect(names('eks 250')).toEqual(['Eks Pjeshkë 250 ml']);
        expect(names('PJESHKE')).toHaveLength(2);
    });

    it('matches part of a barcode, ignoring case', () => {
        expect(names('00002')).toEqual(['Pjeshkë e freskët']);
        expect(names('abc')).toEqual(['Qumësht 1L']);
    });

    it('stops at the limit and returns everything for an empty query', () => {
        expect(names('pjeshke', 1)).toHaveLength(1);
        expect(names('  ')).toHaveLength(3);
    });

    it('sees a renamed product', () => {
        expect(searchProducts([{name: 'Ujë', barCode: '1'}], 'uje')).toHaveLength(1);
        expect(searchProducts([{name: 'Lëng', barCode: '1'}], 'uje')).toHaveLength(0);
    });
});

describe('searching across alphabets', () => {
    const items = ['Кисело млеко', 'Шампо', 'Shampo 400 ml', 'Горан Петров', 'Марија Стојановска', 'Ќирил Ѓорѓиев', 'Čokolino', 'Леб ’ржан', 'Çakmak'].map(
        (name, i) => ({name, barCode: String(i)})
    );
    const find = (query: string) => searchProducts(items, query).map((item) => item.name);

    it('finds Macedonian names typed in Latin letters', () => {
        expect(find('mleko')).toEqual(['Кисело млеко']);
        expect(find('goran')).toEqual(['Горан Петров']);
        expect(find('stojanovska marija')).toEqual(['Марија Стојановска']);
        expect(find('kiril gorgiev')).toEqual(['Ќирил Ѓорѓиев']);
        expect(find('kjiril')).toEqual(['Ќирил Ѓорѓиев']);
        expect(find('rzan')).toEqual(['Леб ’ржан']);
    });

    it('finds Latin names typed in Cyrillic', () => {
        expect(find('чоколино')).toEqual(['Čokolino']);
        expect(find('чакмак')).toEqual(['Çakmak']);
    });

    it('puts direct matches before matches by sound', () => {
        expect(find('shampo')).toEqual(['Shampo 400 ml', 'Шампо']);
        expect(find('шампо')).toEqual(['Шампо', 'Shampo 400 ml']);
        expect(searchProducts(items, 'shampo', 1)).toHaveLength(1);
    });

    it('finds a phone number with or without spaces', () => {
        const people = [{name: 'Teuta', barCode: searchablePhone('+383 44 120 330')}];
        for (const query of ['44 120', '44120', '+38344', '120330']) expect(searchProducts(people, query)).toHaveLength(1);
        expect(searchProducts(people, '999')).toHaveLength(0);
        expect(searchablePhone(undefined)).toBe('');
    });
});
