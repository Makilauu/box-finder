import {
  getAllBoxes,
  addBox,
  importBoxesFromCsv,
  exportBoxesToCsv,
  reconcileExampleBoxes,
} from '../database.ts';
import { Box } from '../../types/index.ts';

const BOX_DATABASE_KEY = 'killian_box_database';

const mkBox = (id: string, o: Partial<Box> = {}): Box => ({
  id,
  name: `Box ${id}`,
  dimensions: { length: 12, width: 10, height: 8 },
  unit: 'in',
  ...o,
});

beforeEach(() => {
  localStorage.clear();
});

describe('getAllBoxes — robustesse localStorage', () => {
  test('JSON corrompu → [] sans throw', () => {
    localStorage.setItem(BOX_DATABASE_KEY, '{ pas du json ]');
    expect(() => getAllBoxes()).not.toThrow();
    expect(getAllBoxes()).toEqual([]);
  });

  test('valeur non-tableau → []', () => {
    localStorage.setItem(BOX_DATABASE_KEY, '"une chaine"');
    expect(getAllBoxes()).toEqual([]);
  });

  test('stockage bloqué (getItem jette) → [] sans throw', () => {
    const spy = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError: storage disabled');
    });
    try {
      expect(() => getAllBoxes()).not.toThrow();
      expect(getAllBoxes()).toEqual([]);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('reconcileExampleBoxes — mode démo', () => {
  test('base vide → seed les 2 boîtes d’exemple (visibles, marquées isExample)', () => {
    reconcileExampleBoxes();
    const boxes = getAllBoxes();
    expect(boxes).toHaveLength(2);
    expect(boxes.every((b) => b.isExample === true)).toBe(true);
    expect(boxes.every((b) => b.visible === true)).toBe(true);
    expect(boxes.map((b) => b.name).sort()).toEqual(['Grand carton', 'Petit carton']);

    const petit = boxes.find((b) => b.name === 'Petit carton');
    expect(petit?.dimensions).toEqual({ length: 20, width: 15, height: 10 });
    expect(petit?.unit).toBe('cm');
  });

  test('base ne contenant que des exemples → no-op (toujours 2, ids inchangés)', () => {
    reconcileExampleBoxes(); // seed
    const idsBefore = getAllBoxes().map((b) => b.id);
    reconcileExampleBoxes(); // ne doit rien reseeder
    expect(getAllBoxes().map((b) => b.id)).toEqual(idsBefore);
    expect(getAllBoxes()).toHaveLength(2);
  });

  test('1 exemple + 1 vraie boîte → les exemples sont supprimés, la vraie reste', () => {
    addBox(mkBox('real'));
    addBox(mkBox('ex', { isExample: true }));
    reconcileExampleBoxes();
    expect(getAllBoxes().map((b) => b.id)).toEqual(['real']);
  });

  test('base ne contenant que de vraies boîtes → no-op', () => {
    addBox(mkBox('r1'));
    addBox(mkBox('r2'));
    reconcileExampleBoxes();
    expect(getAllBoxes().map((b) => b.id).sort()).toEqual(['r1', 'r2']);
  });

  test('idempotence : re-appeler après prune ne réintroduit pas d’exemple', () => {
    addBox(mkBox('real'));
    addBox(mkBox('ex', { isExample: true }));
    reconcileExampleBoxes();
    reconcileExampleBoxes();
    expect(getAllBoxes().map((b) => b.id)).toEqual(['real']);
    expect(getAllBoxes().some((b) => b.isExample === true)).toBe(false);
  });
});

describe('import/export CSV', () => {
  test('round-trip export → import préserve la visibilité', () => {
    addBox(mkBox('a', { visible: false }));
    addBox(mkBox('b', { visible: true }));
    const csv = exportBoxesToCsv();

    localStorage.clear();
    importBoxesFromCsv(csv);

    const restored = getAllBoxes();
    expect(restored).toHaveLength(2);
    expect(restored.find((b) => b.id === 'a')?.visible).toBe(false);
    expect(restored.find((b) => b.id === 'b')?.visible).not.toBe(false);
  });

  test('décimale à virgule française importée correctement', () => {
    const csv = 'id,name,length,width,height,unit\nfr,Caisse FR,"12,5","10,25",8,cm';
    importBoxesFromCsv(csv);
    const b = getAllBoxes().find((x) => x.id === 'fr');
    expect(b?.dimensions.length).toBeCloseTo(12.5);
    expect(b?.dimensions.width).toBeCloseTo(10.25);
    expect(b?.unit).toBe('cm');
  });

  test('unité insensible à la casse (IN/CM)', () => {
    const csv = 'id,name,length,width,height,unit\nu,Caisse U,10,10,10,CM';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((x) => x.id === 'u')?.unit).toBe('cm');
  });

  test('lignes à dimensions ≤ 0 rejetées (pas de caisse 0×0×0)', () => {
    const csv =
      'id,name,length,width,height,unit\nx1,Zero,0,10,8,in\nx2,Neg,12,-5,8,in\nx3,OK,12,10,8,in';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().map((b) => b.id)).toEqual(['x3']);
  });

  test('une ligne malformée (colonnes en trop) ne fait pas échouer tout l’import', () => {
    const csv =
      'id,name,length,width,height,unit\nok1,Bonne,12,10,8,in\nbad,Cassée,12,10,8,in,extra,champs\nok2,Aussi bonne,6,5,4,cm';
    const imported = importBoxesFromCsv(csv);
    const ids = getAllBoxes().map((b) => b.id);
    expect(ids).toContain('ok1');
    expect(ids).toContain('ok2');
    expect(imported.length).toBeGreaterThanOrEqual(2);
  });

  test('visible en majuscules / français / avec espaces est reconnu (FALSE, FAUX, " false ")', () => {
    const csv =
      'id,name,length,width,height,unit,visible\nv1,Excel EN,12,10,8,in,FALSE\nv2,Excel FR,12,10,8,in,FAUX\nv3,Espaces,12,10,8,in, false \nv4,Visible,12,10,8,in,TRUE';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((b) => b.id === 'v1')?.visible).toBe(false);
    expect(getAllBoxes().find((b) => b.id === 'v2')?.visible).toBe(false);
    expect(getAllBoxes().find((b) => b.id === 'v3')?.visible).toBe(false);
    expect(getAllBoxes().find((b) => b.id === 'v4')?.visible).not.toBe(false);
  });

  test('en-têtes avec majuscules et espaces acceptés (ID, Name, Length…)', () => {
    const csv = 'ID, Name ,Length,Width,Height,Unit\nh1,Caisse H,12,10,8,in';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((b) => b.id === 'h1')?.dimensions.length).toBe(12);
  });

  test('séparateur de milliers rejeté au lieu d’être mutilé ("1,234.5" ≠ 1.234)', () => {
    const csv = 'id,name,length,width,height,unit\nth,Milliers,"1,234.5",10,8,in\nok,Bonne,12,10,8,in';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((b) => b.id === 'th')).toBeUndefined();
    expect(getAllBoxes().find((b) => b.id === 'ok')).toBeDefined();
  });

  test('la ligne exemple de l’export à vide n’est pas réimportée comme une vraie caisse', () => {
    const templateCsv = exportBoxesToCsv(); // base vide → gabarit avec ligne exemple
    expect(() => importBoxesFromCsv(templateCsv)).toThrow();
    expect(getAllBoxes()).toEqual([]);
  });

  test('ids dupliqués dans un même CSV : la dernière ligne gagne, sans doublon', () => {
    const csv =
      'id,name,length,width,height,unit\ndup,Première,12,10,8,in\ndup,Dernière,6,5,4,in';
    const imported = importBoxesFromCsv(csv);
    expect(imported).toHaveLength(1);
    const box = getAllBoxes().find((b) => b.id === 'dup');
    expect(box?.name).toBe('Dernière');
    expect(getAllBoxes().filter((b) => b.id === 'dup')).toHaveLength(1);
  });

  test('CSV délimité par des points-virgules toujours accepté', () => {
    const csv = 'id;name;length;width;height;unit\nsemi;Caisse SC;12;10;8;in';
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((b) => b.id === 'semi')?.dimensions.width).toBe(10);
  });

  test('nom commençant par "=" : export neutralisé (injection de formule), réimport intact', () => {
    addBox(mkBox('f1', { name: '=SUM(A1:A9)' }));
    const csv = exportBoxesToCsv();
    // La cellule exportée ne commence pas par "=" (garde anti-injection tableur).
    expect(csv).not.toMatch(/(^|\n|,)"?=SUM/);

    localStorage.clear();
    importBoxesFromCsv(csv);
    expect(getAllBoxes().find((b) => b.id === 'f1')?.name).toBe('=SUM(A1:A9)');
  });
});
