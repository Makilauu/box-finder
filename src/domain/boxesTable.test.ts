import { describe, expect, test } from 'vitest';
import { exampleBoxes } from './boxes.ts';
import { boxesOf, MOST_LINES, oldPrices, type ReadLine, readTable, writeTable } from './boxesTable.ts';
import { columnsOf, readHeading } from './headings.ts';
import type { Box } from './types.ts';

const CHF = { currency: 'CHF', vat: 'excluded' } as const;

const read = (text: string, existing: Box[] = [], unit: 'cm' | 'mm' | 'in' = 'cm'): ReadLine[] => {
  const reading = readTable(text, existing, unit);
  return reading.state === 'ok' ? reading.lines : [];
};
const sizes = (text: string) => boxesOf(read(text)).map(({ name, dimensions: { length, width, height }, unit }) => [name, length, width, height, unit]);
const box = (changes: Partial<Box> = {}): Box => ({ id: 'a', name: 'Ref 1', dimensions: { length: 60, width: 40, height: 40 }, unit: 'cm', visible: true, ...changes });

describe('files people really have', () => {
  test('the file of version 1', () => {
    expect(sizes('id,name,length,width,height,unit,visible\nx1,Small,12,10,8,in,true\nx2,Large,60,40,40,cm,false\n')).toEqual([['Small', 12, 10, 8, 'in'], ['Large', 60, 40, 40, 'cm']]);
  });
  test('French Excel: semicolons, decimal commas, accents, a sep= line', () => {
    expect(sizes('\uFEFFsep=;\r\nRéférence;Longueur (mm);Largeur (mm);Hauteur (mm);Prix\r\nA-1;600;400,5;400;3,90\r\n')).toEqual([['A-1', 600, 400.5, 400, 'mm']]);
    expect(boxesOf(read('Nom;Longueur;Largeur;Hauteur;Unité;Prix\nA;60;40;40;cm;3,90'))[0].price).toBe(3.9);
  });
  test('cells copied from a spreadsheet, with or without headings', () => {
    expect(sizes('Name\tLength\tWidth\tHeight\tUnit\nA\t60\t40\t40\tcm')).toEqual([['A', 60, 40, 40, 'cm']]);
    expect(sizes('A\t60\t40\t40\nB\t30\t20\t10')).toEqual([['A', 60, 40, 40, 'cm'], ['B', 30, 20, 10, 'cm']]);
    expect(sizes('60\t40\t40\tcm\tBox A')).toEqual([['Box A', 60, 40, 40, 'cm']]);
  });
  test('the size in one cell', () => {
    expect(sizes('Référence;Dimensions\nA;600 x 400 x 400 mm\nB;300x200x150')).toEqual([['A', 600, 400, 400, 'mm'], ['B', 300, 200, 150, 'cm']]);
  });
  test('titles above the headings', () => {
    expect(sizes('Tarif 2026;;;\n;;;\nNom;Longueur;Largeur;Hauteur\nA;60;40;40')).toEqual([['A', 60, 40, 40, 'cm']]);
  });
  test('a name on two lines in its cell', () => {
    expect(sizes('name;length;width;height;unit\n"Strong\nbox";60;40;40;cm')[0][0]).toBe('Strong box');
  });
  test('what version 1 wrote to protect cells is taken off', () => {
    expect(sizes("name,length,width,height,unit\n'=1+1,60,40,40,cm")[0][0]).toBe('=1+1');
  });
});

describe('the headings each company has', () => {
  const columns = (line: string) => columnsOf(line.split(';').map(readHeading));
  test.each([
    ['Code article;Longueur;Largeur;Hauteur;Prix HT', ['name', 'length', 'width', 'height', 'price']],
    ['N° article;Longueur utile (mm);Largeur utile (mm);Hauteur utile (mm);Prix unitaire HT', ['name', 'length', 'width', 'height', 'price']],
    ['Réf.;L;l;H;Prix CHF', ['name', 'length', 'width', 'height', 'price']],
    ['Réf.;L ext.;l ext.;H ext.;L int.;l int.;H int.', ['name', null, null, null, 'length', 'width', 'height']],
    ['Désignation;Longueur;Profondeur;Hauteur;P.U.', ['name', 'length', 'width', 'height', 'price']],
    ['Item number;Box length;Box width;Box depth;Unit price', ['name', 'length', 'width', 'height', 'price']],
    ['Box;l;w;h;In use;Unit', ['name', 'length', 'width', 'height', 'visible', 'unit']],
    ['Longueur de la boîte;Largeur de la boîte;Hauteur de la boîte;Stock', ['length', 'width', 'height', null]],
    ['id;name;length;width;height;unit;visible;price (CHF, excl. VAT)', ['id', 'name', 'length', 'width', 'height', 'unit', 'visible', 'price']],
  ])('%s', (line, expected) => expect(columns(line)).toEqual(expected));
  test('what the seller pays is never taken for the price of a client', () => {
    const refused = ['Prix d’achat', 'Purchase price', 'Coût', 'Supplier price', 'Prix fournisseur HT', 'Prix coûtant', 'Prix de gros', 'Prix (achat)', 'Price (supplier)', 'Prix HT [fournisseur]', 'Prix HT - achat'];
    expect(refused.map((heading) => columns(heading)[0])).toEqual(refused.map(() => null));
    expect(columns('Prix d’achat;Prix de vente')).toEqual([null, 'price']);
    expect(readTable('Nom;L;l;H;Prix fournisseur\nA;60;40;40;1,10', [], 'cm')).toMatchObject({ unused: [{ heading: 'Prix fournisseur' }], lines: [{ box: { name: 'A' } }] });
    expect(boxesOf(read('Nom;L;l;H;Prix fournisseur\nA;60;40;40;1,10'))[0].price).toBeUndefined();
  });
  test('next to a price for sale, one that does not say so is left out: it may be what the seller pays', () => {
    const pairs = ['Prix HT;Marge;Prix de vente HT', 'Unit price;Margin;Selling price', 'Prix unitaire;Coef;Prix de vente', 'Tarif;Marge;PV HT', 'Prix unitaire HT;Marge;Prix public HT'];
    expect(pairs.filter((line) => columns(line).join() !== ',,price')).toEqual([]);
    // The price for sale is that of a hundred: the other one is no less suspect.
    expect(columns('Prix HT;Prix de vente par 100')).toEqual([null, null]);
    expect(boxesOf(read('Réf;Longueur (mm);Largeur (mm);Hauteur (mm);Prix HT;Marge;Prix de vente HT\nCA-604040;600;400;400;2,10;45%;3,95'))[0].price).toBe(3.95);
    for (const line of ['Prix HT;Marge;Prix de revente HT', 'Unit price;Margin;Retail price', 'Prix HT;Marge;Vente HT']) expect([line, ...columns(line)]).toEqual([line, null, null, 'price']);
    // A price one advises, or "PVC HT": what the seller asks is not sure, so nothing is read.
    for (const line of ['Prix HT;Prix conseillé', 'Prix HT;PVC HT']) expect([line, ...columns(line)]).toEqual([line, null, null]);
    // A client or a material is not a price.
    for (const line of ['Prix HT;Client', 'Prix HT;Matière PVC']) expect([line, ...columns(line)]).toEqual([line, 'price', null]);
    // Nothing tells them apart: the first one counts.
    expect(['Prix HT;Prix TTC', 'Prix de vente HT;Prix de vente TTC', 'Prix 2025;Prix 2026'].map(columns)).toEqual(Array(3).fill(['price', null]));
  });
  test('outside sizes are never taken for the inside', () => {
    expect(sizes('Réf;Dimensions extérieures (mm);Dimensions intérieures (mm)\nA;612 x 412 x 420;600 x 400 x 400')).toEqual([['A', 600, 400, 400, 'mm']]);
    expect(sizes('Ref,Length (outer),Width (outer),Height (outer),Length (inner),Width (inner),Height (inner),Unit\nA,612,412,420,600,400,400,mm')).toEqual([['A', 600, 400, 400, 'mm']]);
    expect(sizes('Réf;Extérieur (mm);Intérieur (mm)\nA;612 x 412 x 420;600 x 400 x 400')).toEqual([['A', 600, 400, 400, 'mm']]);
    const outside = ['Dimensions extérieures (mm)', 'Dimensions hors tout', 'Dim. ext. (mm)', 'External size', 'Dimensions (outside, mm)', 'Format palette', 'Cotes ext. (mm)'];
    expect(outside.filter((heading) => readTable(`Réf;${heading}\nA;612 x 412 x 420`, [], 'cm').state !== 'noColumns')).toEqual([]);
    expect(readTable('Ref,Length (outer),Width (outer),Height (outer)\nA,612,412,420', [], 'cm').state).toBe('noColumns');
    expect(columns('Réf. palette;Longueur;Largeur;Hauteur')).toEqual(['name', 'length', 'width', 'height']);
  });
  test('the unit is that of the sizes, not of another column', () => {
    expect(sizes('Réf;Dimensions extérieures (mm);Dimensions intérieures (cm)\nA;612 x 412 x 420;60 x 40 x 40')).toEqual([['A', 60, 40, 40, 'cm']]);
    expect(sizes('Réf;Épaisseur (mm);Longueur (cm);Largeur (cm);Hauteur (cm)\nA;3;60;40;40')).toEqual([['A', 60, 40, 40, 'cm']]);
    expect(sizes('Ref;Outside (in);;;Inside (mm);;\n;Length;Width;Height;Length;Width;Height\nA;24;16;16;600;400;400')).toEqual([['A', 600, 400, 400, 'mm']]);
  });
  test('how many boxes come in a bundle is not their size', () => {
    expect(columns('Code;Pack size;Inside dimensions (mm);Price')).toEqual(['name', null, 'size', 'price']);
    expect(columns('Code;Inside dimensions (mm);Taille du lot;Price')).toEqual(['name', 'size', null, 'price']);
    // The word alone proves nothing.
    expect(columns('Pack code;Pack dimensions (mm)')).toEqual(['name', 'size']);
    expect(columns('Code;Pack size (mm)')).toEqual(['name', 'size']);
  });
  test('"Intérieur" alone is the size, unless another heading is', () => {
    expect(sizes('Réf;Extérieur (mm);Intérieur (mm)\nA;612x412x420;600x400x400')).toEqual([['A', 600, 400, 400, 'mm']]);
    expect(columns('Réf;Intérieur;Dimensions (mm);Prix HT')).toEqual(['name', null, 'size', 'price']);
    expect(columns('Intérieur;Longueur;Largeur;Hauteur')).toEqual([null, 'length', 'width', 'height']);
  });
  test('the size in one cell has many names', () => {
    const names = ['L x l x H (mm)', 'LxlxH (mm)', 'L × W × H (mm)', 'Dim. int. (mm)', 'Longueur x largeur x hauteur (mm)', 'Dimensions (intérieures, en mm)', 'Cotes intérieures (mm)'];
    expect(names.filter((heading) => sizes(`Réf;${heading}\nA;600 x 400 x 300`).join() !== 'A,600,400,300,mm')).toEqual([]);
  });
  test('names written for a computer, and a depth in the place of the length', () => {
    expect(readTable('sku;length_mm;width_mm;height_mm;price_chf\nA;600;400;300;3.95', [], 'cm')).toMatchObject({ currency: 'CHF', lines: [{ box: { name: 'A', unit: 'mm', dimensions: { length: 600, width: 400, height: 300 }, price: 3.95 } }] });
    expect(sizes('SKU,Width (mm),Depth (mm),Height (mm)\nA,400,600,300')).toEqual([['A', 600, 400, 300, 'mm']]);
  });
  test('the price of a hundred boxes is not the price of one', () => {
    expect(['Prix par 100', 'Price / 1000', 'Prix x 1000', 'Prix au mille', 'Tarif 2026'].map((heading) => columns(heading)[0])).toEqual([null, null, null, null, 'price']);
  });
  test('sizes in three columns win over a column named "size"', () => {
    expect(sizes('Name;Size;Length;Width;Height;Unit\nA;Small;30;20;10;cm')).toEqual([['A', 30, 20, 10, 'cm']]);
  });
  test('columns that hold something and are not read are named', () => {
    expect(readTable('Nom;Longueur;Largeur;Hauteur;Stock;Vide\nA;60;40;40;12;', [], 'cm')).toMatchObject({ unused: [{ heading: 'Stock', position: 5 }] });
    expect(readTable('A\t60\t40\t40\t3.90', [], 'cm')).toMatchObject({ unused: [{ heading: '', position: 5 }] });
  });
});

describe('headings on two lines', () => {
  const both = 'Réf;Dimensions extérieures (mm);;;Dimensions intérieures (mm);;;Prix HT\n;Longueur;Largeur;Hauteur;Longueur;Largeur;Hauteur;\n';
  test('are read as one: the unit and the inside come from the first, the reference and the price too', () => {
    const reading = readTable(`${both}CA-604040;612;412;420;600;400;400;3,95`, [], 'cm');
    expect(reading).toMatchObject({
      state: 'ok', assumedUnit: null, vat: 'excluded',
      lines: [{ line: 3, box: { name: 'CA-604040', unit: 'mm', dimensions: { length: 600, width: 400, height: 400 }, price: 3.95 } }],
      unused: [{ heading: 'Longueur (Dimensions extérieures (mm))' }, { position: 3 }, { position: 4 }],
    });
  });
  test('the first may only name the sizes', () => {
    const lines = read('Cartons 2026;;;;\n;Dimensions intérieures;;;\nRéf;Longueur (mm);Largeur (mm);Hauteur (mm);Prix HT\nA;600;400;300;3,95');
    expect(lines).toMatchObject([{ line: 4, box: { name: 'A', unit: 'mm', dimensions: { length: 600, width: 400, height: 300 }, price: 3.95 } }]);
  });
  test('the first may say no more than outside and inside', () => {
    const list = 'Réf;Extérieur (mm);;;Intérieur (mm);;;Prix HT\n;L;l;H;L;l;H;\nA;612;412;420;600;400;400;3,95';
    expect(sizes(list)).toEqual([['A', 600, 400, 400, 'mm']]);
    expect(boxesOf(read(list))[0].price).toBe(3.95);
  });
  test('a title says it too, with an empty line or another one before the headings', () => {
    const sheet = (...title: string[]) => readTable(`${title.join('\n')}\nRéf;Longueur;Largeur;Hauteur;Prix HT\nA;600;400;300;3,95`, [], 'cm');
    for (const title of [['Dimensions extérieures en mm', ';;;;'], ['Dimensions extérieures en mm', 'Valable dès janvier 2026'], ['Tarif 2026, dimensions extérieures en mm']]) {
      expect([title, sheet(...title).state]).toEqual([title, 'noColumns']);
    }
    const right = { name: 'A', unit: 'mm', dimensions: { length: 600, width: 400, height: 300 }, price: 3.95 };
    expect(sheet('Dimensions intérieures en mm', ';;;;')).toMatchObject({ assumedUnit: null, lines: [{ line: 4, box: right }] });
    expect(sheet('Tarif 2026 en EUR TTC, dimensions intérieures en mm', 'Valable dès janvier')).toMatchObject({ currency: 'EUR', vat: 'excluded', lines: [{ box: right }] });
  });
  test('outside sizes alone are refused', () => {
    expect(readTable('Réf;Hors tout (mm);;;Prix HT\n;Longueur;Largeur;Hauteur;\nA;612;412;420;3,95', [], 'cm').state).toBe('noColumns');
    expect(readTable('Réf;Dimensions extérieures (mm);;;Prix HT\n;Longueur;Largeur;Hauteur;\nA;612;412;420;3,95', [], 'cm').state).toBe('noColumns');
  });
  test('what the seller pays is not read there either', () => {
    expect(boxesOf(read('Réf;Dimensions (mm);;;Achat;Vente\n;L;l;H;Prix HT;Prix HT\nA;600;400;300;2,10;3,95'))[0].price).toBe(3.95);
    expect(boxesOf(read('Réf;Dimensions (mm);;;Achat\n;L;l;H;Prix HT\nA;600;400;300;2,10'))[0].price).toBeUndefined();
  });
});

describe('the money of a file', () => {
  const money = (text: string) => {
    const { currency, vat, lines } = readTable(text, [], 'cm') as Extract<ReturnType<typeof readTable>, { state: 'ok' }>;
    return [currency, vat, ...boxesOf(lines).map(({ price }) => price)];
  };
  test('is read in the heading or in the cells', () => {
    expect(money('Nom;L;l;H;Prix TTC en EUR\nA;60;40;40;3,90')).toEqual(['EUR', 'included', 3.9]);
    expect(money('Nom;L;l;H;Prix\nA;60;40;40;3,90 €')).toEqual(['EUR', null, 3.9]);
    expect(money('Name;L;W;H;Price\nA;60;40;40;3.90')).toEqual([null, null, 3.9]);
  });
  test('is read in a column of its own', () => {
    expect(money('Nom;L;l;H;Prix HT;Devise\nA;60;40;40;3,95;EUR')).toEqual(['EUR', 'excluded', 3.95]);
    expect(read('Nom;L;l;H;Prix;Currency\nA;60;40;40;;USD\nB;50;40;40;3,95;EUR\nC;30;20;10;2,00;SEK')).toMatchObject([{ state: 'new' }, { box: { price: 3.95 } }, { badPrice: '2,00 SEK' }]);
    expect(money('Nom;L;l;H;Prix;Currency\nA;60;40;40;;USD\nB;50;40;40;3,95;EUR')[0]).toBe('EUR');
  });
  test('that column has several names, and is not the price', () => {
    for (const heading of ['Code devise', 'Devise du prix', 'Monnaie', 'Currency code', 'Price currency']) {
      expect([heading, ...columnsOf(['Prix HT', heading].map(readHeading))]).toEqual([heading, 'price', 'currency']);
    }
  });
  test('is read above the headings, in whole words, when nothing else says it', () => {
    const under = (title: string, heading = 'Prix', price = '3,95') => money(`${title}\nNom;L;l;H;${heading}\nA;60;40;40;${price}`).slice(0, 2);
    expect(under('Tarif 2026, prix en EUR TTC')).toEqual(['EUR', 'included']);
    expect(under('Prix en euros, hors TVA')).toEqual(['EUR', 'excluded']);
    expect(under('Price list, $, excl. VAT')).toEqual(['USD', 'excluded']);
    expect(under('Prices in GBP, VAT included')).toEqual(['GBP', 'included']);
    const silent = ['Tarif revendeur 2026', 'Liste fournisseurs', 'Cartonnerie Fleury', 'Tarif FR 2026', 'Prix en CHF ou EUR, HT ou TTC'];
    expect(silent.filter((title) => under(title).some(Boolean))).toEqual([]);
    expect(under('Prix en EUR TTC', 'Prix HT CHF')).toEqual(['CHF', 'excluded']);
    expect(under('Prix en EUR', 'Prix', '$3.95')).toEqual(['USD', null]);
  });
  test('zero is how software writes that there is no price', () => {
    expect(read('Nom;L;l;H;Prix\nA;60;40;40;0,00')).toMatchObject([{ state: 'new', badPrice: '0,00' }]);
    expect(boxesOf(read('Nom;L;l;H;Prix\nA;60;40;40;0,00'))[0].price).toBeUndefined();
  });
  test('the prices of the list that a file leaves as they were are counted', () => {
    const list = [box({ price: 2 }), box({ id: 'b', name: 'B', price: 3 }), box({ id: 'c', name: 'C', price: 4 }), box({ id: 'd', name: 'D' }), ...exampleBoxes('cm')];
    expect(oldPrices(list, read('id;L;l;H;Prix\na;60;40;40;5\nb;60;40;40;cheap\nd;60;40;40;6', list)).map(({ id }) => id)).toEqual(['b', 'c']);
  });
  test('one list, one currency: a price in another is not a price', () => {
    expect(read('Nom;L;l;H;Prix\nA;60;40;40;3,90 €\nB;30;20;10;CHF 2.00')).toMatchObject([{ box: { price: 3.9 } }, { badPrice: 'CHF 2.00' }]);
  });
});

describe('nothing is guessed', () => {
  test('four numbers without headings: the first may be an article number, or the last a price', () => {
    expect(readTable('1001\t60\t40\t40\t3,95\n1002\t40\t40\t30\t2,15', [], 'cm').state).toBe('noColumns');
    expect(sizes('CA-1001\t60\t40\t40\t3,95')).toEqual([['CA-1001', 60, 40, 40, 'cm']]);
  });
  test('without a unit, the one that was assumed is said', () => {
    expect(readTable('name,length,width,height\nA,60,40,40', [], 'mm')).toMatchObject({ state: 'ok', assumedUnit: 'mm' });
    expect(readTable('name,length,width,height\nA,60,40,40', [], 'mm', true)).toMatchObject({ assumedUnit: null });
    expect(readTable('name,length,width,height,unit\nA,60,40,40,cm', [], 'mm')).toMatchObject({ assumedUnit: null });
  });
  test('an unknown unit refuses the line, not the file', () => {
    expect(read('name,length,width,height,unit\nA,60,40,40,feet\nB,60,40,40,cm')).toMatchObject([
      { line: 2, state: 'refused', name: 'A', refusal: { why: 'unit', cell: 'feet' } }, { line: 3, state: 'new' },
    ]);
  });
  test('a size that cannot be read says which one', () => {
    expect(read('name,length,width,height,unit\nA,60,,40,cm\nB,60,40,"1,234.5",cm\nC,-60,40,40,cm')).toMatchObject([
      { refusal: { why: 'size', column: 'width', cell: '' } }, { refusal: { column: 'height', cell: '1,234.5' } }, { refusal: { column: 'length' } },
    ]);
  });
  test('decimal commas between commas: too many values', () => {
    expect(read('name,length,width,height,unit\nA,50,3,35,7,49,1,cm')).toMatchObject([{ refusal: { why: 'tooMany' } }]);
  });
  test('empty cells at the end of a line are nothing', () => {
    expect(sizes('name,length,width,height,unit\nA,60,40,40,cm,,,')).toHaveLength(1);
  });
  test('a price that cannot be read is told, and the box still comes', () => {
    expect(read('name,length,width,height,unit,price\nA,60,40,40,cm,cheap')).toMatchObject([{ state: 'new', badPrice: 'cheap' }]);
  });
  test('files that are not tables', () => {
    expect(readTable('PK\u0003\u0004…', [], 'cm').state).toBe('notText');
    expect(readTable(' \n\n', [], 'cm').state).toBe('empty');
    expect(readTable('hello\nworld', [], 'cm').state).toBe('noColumns');
    expect(readTable('name,length,width,height', [], 'cm').state).toBe('empty');
  });
});

describe('boxes already there', () => {
  test('are replaced by their id, or by the same name and size', () => {
    expect(read('id,name,length,width,height,unit\na,New name,60,40,40,cm', [box()])).toMatchObject([{ state: 'replaces', box: { id: 'a', name: 'New name' } }]);
    expect(read('name,length,width,height,unit,price\nRef 1,600,400,400,mm,5', [box()])).toMatchObject([{ state: 'replaces', box: { id: 'a', price: 5 } }]);
    expect(read('name,length,width,height,unit\nRef 1,30,20,10,cm', [box()])).toMatchObject([{ state: 'new' }]);
  });
  test('keep what the file does not say, and lose what it empties', () => {
    const old = [box({ price: 3.9, visible: false })];
    expect(boxesOf(read('Nom;Longueur;Largeur;Hauteur\nRef 1;60;40;40', old))).toEqual(old);
    expect(boxesOf(read('id;Longueur;Largeur;Hauteur\na;50;40;40', old))).toMatchObject([{ name: 'Ref 1', price: 3.9, visible: false, dimensions: { length: 50 } }]);
    expect(boxesOf(read('Nom;Longueur;Largeur;Hauteur;Prix\nRef 1;60;40;40;sur demande', old))[0].price).toBe(3.9);
    expect(boxesOf(read('Nom;Longueur;Largeur;Hauteur;Prix;Actif\nRef 1;60;40;40;;oui', old))[0]).toEqual(box());
  });
  test('the same box twice in a file: the last one wins, and it is said', () => {
    expect(read('id,name,length,width,height,unit\nz,A,60,40,40,cm\nz,A,50,40,40,cm')).toMatchObject([{ state: 'refused', refusal: { why: 'twice', line: 3 } }, { state: 'new' }]);
  });
  test('the examples of the app never come back as real boxes', () => {
    expect(readTable('id,name,length,width,height,unit\nq,Petit carton,20,15,10,cm\nexample-C-4330,C-4330,40,30,30,cm', [], 'cm').state).toBe('empty');
  });
});

test('a list that is too long is cut, and it is said', () => {
  const lines = Array.from({ length: MOST_LINES + 1 }, (_, i) => `B${i};60;40;40`);
  const long = readTable(['Nom;L;l;H', ...lines].join('\n'), [], 'cm');
  expect(long).toMatchObject({ state: 'ok', cut: true });
  expect(read(['Nom;L;l;H', ...lines].join('\n'))).toHaveLength(MOST_LINES);
  expect(readTable(['Nom;L;l;H', ...lines.slice(1)].join('\n'), [], 'cm')).toMatchObject({ cut: false });
});

describe('writing', () => {
  const list = [box({ price: 0.625, name: '=cmd()' }), box({ id: 'b', name: 'É;"x"', dimensions: { length: 50.3, width: 35.7, height: 49.1 }, visible: false })];
  test.each(['en-GB', 'fr-FR', 'de-CH'])('what is written for %s is read back the same', (locale) => {
    expect(boxesOf(read(writeTable(list, locale, CHF), list))).toEqual(list);
  });
  test('each country gets the separator its spreadsheet expects', () => {
    expect(writeTable(list, 'fr-FR', CHF)).toContain('"50,3";"35,7";"49,1";"cm";"false"');
    expect(writeTable(list, 'en-US', CHF)).toContain('"50.3","35.7","49.1","cm","false"');
    expect(writeTable(list, 'de-CH', CHF)).toContain('"50.3";"35.7";"49.1";"cm";"false"');
  });
  test('the examples stay out', () => {
    expect(writeTable(exampleBoxes('cm'), 'en-US', CHF).trim().split('\n')).toHaveLength(1);
  });
});
