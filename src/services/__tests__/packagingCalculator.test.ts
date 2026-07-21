import {
  findBestPackagingSolutions,
  findMultiProductPackagingSolutions,
  convertDimensions,
} from '../packagingCalculator.ts';
import { Box, Product } from '../../types/index.ts';

// The calculator logs heavily; keep the test output readable.
beforeAll(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => {
  jest.restoreAllMocks();
});

const mkBox = (
  d: { length: number; width: number; height: number },
  o: Partial<Box> = {}
): Box => ({ id: 'b1', name: 'B', unit: 'in', dimensions: d, visible: true, ...o });

const mkProduct = (
  d: { length: number; width: number; height: number },
  o: Partial<Product> = {}
): Product => ({ id: 'p1', quantity: 1, unit: 'in', dimensions: d, rotationOptions: [], ...o });

describe('convertDimensions — symétrie in↔cm', () => {
  test('cm→in→cm redonne la valeur d’origine', () => {
    const original = { length: 100, width: 50, height: 25 };
    const back = convertDimensions(convertDimensions(original, 'cm', 'in'), 'in', 'cm');
    expect(back.length).toBeCloseTo(100, 2);
    expect(back.width).toBeCloseTo(50, 2);
    expect(back.height).toBeCloseTo(25, 2);
  });

  test('100 cm vaut exactement 100/2.54 pouces (facteur réciproque)', () => {
    const inches = convertDimensions({ length: 100, width: 100, height: 100 }, 'cm', 'in');
    expect(inches.length).toBeCloseTo(100 / 2.54, 3);
  });
});

describe('orientations / rotations', () => {
  test('orientation standard place > 0 quand le produit rentre', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 4, width: 4, height: 4 }), [
      mkBox({ length: 10, width: 10, height: 10 }),
    ]);
    expect(sol).toHaveLength(1);
    expect(sol[0].orientation).toBe('standard');
    expect(sol[0].productsPerBox).toBeGreaterThan(0);
  });

  test('un produit exactement de la taille de la boîte rentre (1 par boîte)', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 12, width: 12, height: 12 }), [
      mkBox({ length: 12, width: 12, height: 12 }),
    ]);
    expect(sol).toHaveLength(1);
    expect(sol[0].productsPerBox).toBe(1);
    expect(sol[0].totalBoxesNeeded).toBe(1);
  });

  test('un produit plus grand que la boîte ne rentre pas', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 12.5, width: 12, height: 12 }), [
      mkBox({ length: 12, width: 12, height: 12 }),
    ]);
    expect(sol).toEqual([]);
  });

  test('la marge de sécurité est appliquée PAR CÔTÉ (2× par dimension)', () => {
    const box = [mkBox({ length: 12, width: 12, height: 12 })];
    // Sans marge : le produit 12³ rentre pile.
    expect(findBestPackagingSolutions(mkProduct({ length: 12, width: 12, height: 12 }), box, 0)).toHaveLength(1);
    // Marge 0,5 par côté → espace utile 12 − 2×0,5 = 11 par dimension.
    // Un produit 11³ rentre pile…
    expect(findBestPackagingSolutions(mkProduct({ length: 11, width: 11, height: 11 }), box, 0.5)).toHaveLength(1);
    // … mais 11,4³ ne rentre plus (11,4 > 11). C'est ce qui distingue « par côté »
    // de « par dimension » : avec 1× on aurait eu 11,5 d'utile et 11,4 passerait.
    expect(findBestPackagingSolutions(mkProduct({ length: 11.4, width: 11.4, height: 11.4 }), box, 0.5)).toEqual([]);
    // Marge 1,5 par côté → utile 12 − 3 = 9 : un produit 11³ ne rentre pas.
    expect(findBestPackagingSolutions(mkProduct({ length: 11, width: 11, height: 11 }), box, 1.5)).toEqual([]);
  });

  test('la marge est laissée sur les 6 faces : aucun produit ne touche une paroi', () => {
    // Caisse 12³, produit 4³, marge 1 par côté → placements insérés à ≥ 1 des parois.
    const half = 6; // demi-côté de la caisse (les positions sont centrées sur 0)
    const sol = findBestPackagingSolutions(mkProduct({ length: 4, width: 4, height: 4 }), [
      mkBox({ length: 12, width: 12, height: 12 }),
    ], 1);
    for (const p of sol[0].productPlacements) {
      const d = p.dimensions;
      expect(p.position.x - d.width / 2).toBeGreaterThanOrEqual(-half + 1 - 1e-6);
      expect(p.position.x + d.width / 2).toBeLessThanOrEqual(half - 1 + 1e-6);
      expect(p.position.y - d.height / 2).toBeGreaterThanOrEqual(-half + 1 - 1e-6);
      expect(p.position.y + d.height / 2).toBeLessThanOrEqual(half - 1 + 1e-6);
      expect(p.position.z - d.length / 2).toBeGreaterThanOrEqual(-half + 1 - 1e-6);
      expect(p.position.z + d.length / 2).toBeLessThanOrEqual(half - 1 + 1e-6);
    }
  });

  test('la marge s’applique aussi au multi-produits', () => {
    const box = [mkBox({ length: 12, width: 12, height: 12 })];
    const req = {
      products: [
        mkProduct({ length: 12, width: 6, height: 6 }, { id: 'A' }),
        mkProduct({ length: 6, width: 6, height: 6 }, { id: 'B' }),
      ],
    };
    // Produit A fait 12 de long : avec 0,5" de marge il ne rentre plus → pas de solution.
    expect(findMultiProductPackagingSolutions(req, box, 0.5)).toEqual([]);
    // Sans marge, une solution existe.
    expect(findMultiProductPackagingSolutions(req, box, 0).length).toBeGreaterThanOrEqual(1);
  });

  test('un produit qui ne rentre QUE via combined-rotation obtient une capacité > 0', () => {
    // Produit 10(L)×2(l)×3(h) dans une caisse 4(L)×11(l)×3(h) :
    // standard/length/width/flipped échouent ; seule la double rotation (h→L, L→l, l→h) rentre.
    const sol = findBestPackagingSolutions(
      mkProduct({ length: 10, width: 2, height: 3 }, { rotationOptions: ['length', 'width'] }),
      [mkBox({ length: 4, width: 11, height: 3 })]
    );
    expect(sol).toHaveLength(1);
    expect(sol[0].orientation).toBe('combined-rotation');
    expect(sol[0].productsPerBox).toBeGreaterThanOrEqual(1);
  });
});

describe('capacité honnête', () => {
  test('la capacité annoncée n’excède jamais les placements réellement générés', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 4, width: 1, height: 4 }, { quantity: 4 }), [
      mkBox({ length: 4.5, width: 4.5, height: 4.5 }),
    ]);
    expect(sol).toHaveLength(1);
    const placed = sol[0].boxInstances?.[0]?.productPlacements.length ?? 0;
    expect(sol[0].productsPerBox).toBeLessThanOrEqual(placed);
  });

  test('totalBoxesNeeded cohérent (quantité 10, capacité 8 → 2)', () => {
    const sol = findBestPackagingSolutions(
      mkProduct({ length: 4.99, width: 4.99, height: 4.99 }, { quantity: 10 }),
      [mkBox({ length: 10, width: 10, height: 10 })]
    );
    expect(sol[0].productsPerBox).toBe(8);
    expect(sol[0].totalBoxesNeeded).toBe(2);
  });

  test('la solution porte les dimensions de la caisse (pour la page partagée)', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 2, width: 2, height: 2 }), [
      mkBox({ length: 10, width: 10, height: 10 }),
    ]);
    expect(sol[0].boxDimensions).toEqual({ length: 10, width: 10, height: 10 });
  });
});

describe('validation des entrées — jamais d’Infinity/NaN', () => {
  test.each([
    ['nulle', { length: 0, width: 5, height: 5 }],
    ['négative', { length: -3, width: 5, height: 5 }],
    ['NaN', { length: NaN, width: 5, height: 5 }],
  ])('dimension %s → aucune solution', (_label, dims) => {
    const sol = findBestPackagingSolutions(mkProduct(dims), [mkBox({ length: 10, width: 10, height: 10 })]);
    expect(sol).toEqual([]);
  });

  test('caisse à dimension nulle → jamais proposée', () => {
    const sol = findBestPackagingSolutions(mkProduct({ length: 2, width: 2, height: 2 }), [
      mkBox({ length: 0, width: 10, height: 10 }),
    ]);
    expect(sol).toEqual([]);
  });
});

describe('multi-produits — pas de gel ni d’Infinity', () => {
  test(
    'produits aux meilleures orientations divergentes ne gèlent pas et ne renvoient pas Infinity',
    () => {
      const box = mkBox({ length: 10, width: 8, height: 6 });
      const A = mkProduct({ length: 5, width: 12, height: 3 }, { id: 'A', quantity: 4, rotationOptions: ['length'] });
      const B = mkProduct({ length: 3, width: 5, height: 12 }, { id: 'B', quantity: 4, rotationOptions: ['width'] });
      const sol = findMultiProductPackagingSolutions({ products: [A, B] }, [box]);
      sol.forEach((s) => expect(Number.isFinite(s.totalBoxesNeeded)).toBe(true));
    },
    5000
  );

  test('deux produits simples se répartissent dans un nombre fini de caisses', () => {
    const sol = findMultiProductPackagingSolutions(
      { products: [mkProduct({ length: 4, width: 4, height: 4 }, { id: 'A', quantity: 2 }), mkProduct({ length: 2, width: 2, height: 2 }, { id: 'B', quantity: 4 })] },
      [mkBox({ length: 10, width: 10, height: 10 })]
    );
    expect(sol.length).toBeGreaterThanOrEqual(1);
    expect(Number.isFinite(sol[0].totalBoxesNeeded)).toBe(true);
    expect(sol[0].spaceUtilization).toBeGreaterThan(0);
    expect(sol[0].spaceUtilization).toBeLessThanOrEqual(100);
  });
});

// Vérifie qu'aucun placement ne sort de la caisse et qu'aucune paire ne se chevauche.
const assertPlacementsSane = (
  placements: { position: { x: number; y: number; z: number }; dimensions: { length: number; width: number; height: number } }[],
  box: { length: number; width: number; height: number },
  margin = 0
) => {
  const eps = 1e-4;
  for (const p of placements) {
    expect(Math.abs(p.position.x) + p.dimensions.width / 2).toBeLessThanOrEqual(box.width / 2 - margin + eps);
    expect(Math.abs(p.position.y) + p.dimensions.height / 2).toBeLessThanOrEqual(box.height / 2 - margin + eps);
    expect(Math.abs(p.position.z) + p.dimensions.length / 2).toBeLessThanOrEqual(box.length / 2 - margin + eps);
  }
  for (let i = 0; i < placements.length; i++) {
    for (let j = i + 1; j < placements.length; j++) {
      const a = placements[i];
      const b = placements[j];
      const overlapX = Math.abs(a.position.x - b.position.x) < (a.dimensions.width + b.dimensions.width) / 2 - eps;
      const overlapY = Math.abs(a.position.y - b.position.y) < (a.dimensions.height + b.dimensions.height) / 2 - eps;
      const overlapZ = Math.abs(a.position.z - b.position.z) < (a.dimensions.length + b.dimensions.length) / 2 - eps;
      expect(overlapX && overlapY && overlapZ).toBe(false);
    }
  }
};

describe('multi-produits — exactitude du nombre de caisses', () => {
  test('l’épuisement d’un produit ne dope pas les caisses suivantes (40×A + 9×B → 10 caisses)', () => {
    // Caisse 10³. A 4×4×10 : 4 par caisse seul (empreinte 8×8, toute la hauteur).
    // B 2×2×10 : rentre dans la bande restante (9 colonnes exactement).
    // Caisse 1 = 4A + 9B, puis il reste 36 A → 9 caisses de 4 → 10 caisses.
    // (L'ancienne formule agrégée annonçait ceil(49/13) = 4 caisses.)
    const sol = findMultiProductPackagingSolutions(
      {
        products: [
          mkProduct({ length: 10, width: 4, height: 4 }, { id: 'A', quantity: 40 }),
          mkProduct({ length: 10, width: 2, height: 2 }, { id: 'B', quantity: 9 }),
        ],
      },
      [mkBox({ length: 10, width: 10, height: 10 })]
    );
    expect(sol).toHaveLength(1);
    expect(sol[0].totalBoxesNeeded).toBe(10);
    // Les instances 3D générées racontent la même histoire que le compte affiché.
    expect(sol[0].boxInstances).toHaveLength(10);
    const placedTotal = (sol[0].boxInstances ?? []).reduce((s, i) => s + i.productPlacements.length, 0);
    expect(placedTotal).toBe(49);
  });

  test('un produit qui ne rentre que pivoté est réellement placé (orientation par produit)', () => {
    // Caisse 10(L)×8(l)×6(h). A 4³ rentre en standard ; B 6×4×9 ne rentre que
    // « flipped » (→ 9×4×6). L'ancien code forçait l'orientation globale
    // 'standard' et B disparaissait silencieusement de tous les placements.
    const sol = findMultiProductPackagingSolutions(
      {
        products: [
          mkProduct({ length: 4, width: 4, height: 4 }, { id: 'A', quantity: 2 }),
          mkProduct({ length: 6, width: 4, height: 9 }, { id: 'B', quantity: 2, rotationOptions: ['flipped'] }),
        ],
      },
      [mkBox({ length: 10, width: 8, height: 6 })]
    );
    expect(sol).toHaveLength(1);
    const allPlacements = (sol[0].boxInstances ?? []).flatMap((i) => i.productPlacements);
    // Tous les produits sont placés, y compris B (index 1).
    expect(allPlacements).toHaveLength(4);
    expect(allPlacements.some((p) => p.productIndex === 1)).toBe(true);
    // B est placé dans ses dimensions pivotées (9×4×6), pas les dimensions brutes.
    allPlacements
      .filter((p) => p.productIndex === 1)
      .forEach((p) => expect(p.dimensions).toEqual({ length: 9, width: 4, height: 6 }));
    expect(sol[0].totalBoxesNeeded).toBe(sol[0].boxInstances?.length);
    (sol[0].boxInstances ?? []).forEach((i) =>
      assertPlacementsSane(i.productPlacements, { length: 10, width: 8, height: 6 })
    );
  });

  test('placements multi-produits : jamais hors caisse, jamais superposés (avec marge)', () => {
    const sol = findMultiProductPackagingSolutions(
      {
        products: [
          mkProduct({ length: 4, width: 4, height: 4 }, { id: 'A', quantity: 3 }),
          mkProduct({ length: 2, width: 2, height: 2 }, { id: 'B', quantity: 10 }),
        ],
      },
      [mkBox({ length: 12, width: 12, height: 12 })],
      0.5
    );
    expect(sol.length).toBeGreaterThanOrEqual(1);
    (sol[0].boxInstances ?? []).forEach((i) =>
      assertPlacementsSane(i.productPlacements, { length: 12, width: 12, height: 12 }, 0.5)
    );
  });
});

describe('multi-produits — quantités énormes bornées (pas de gel)', () => {
  test(
    '40 000 petits produits : rapide, placements ≤ 500 par caisse, comptage sain',
    () => {
      const start = Date.now();
      const sol = findMultiProductPackagingSolutions(
        {
          products: [
            mkProduct({ length: 1, width: 1, height: 1 }, { id: 'A', quantity: 20000 }),
            mkProduct({ length: 1, width: 1, height: 1 }, { id: 'B', quantity: 20000 }),
          ],
        },
        [mkBox({ length: 10, width: 10, height: 10 })]
      );
      expect(Date.now() - start).toBeLessThan(3000);
      expect(sol).toHaveLength(1);
      // 1 000 unités par caisse → 40 caisses.
      expect(sol[0].totalBoxesNeeded).toBe(40);
      expect(sol[0].boxInstances?.length).toBeLessThanOrEqual(50);
      expect((sol[0].productPlacements ?? []).length).toBeLessThanOrEqual(500);
      (sol[0].boxInstances ?? []).forEach((i) =>
        expect(i.productPlacements.length).toBeLessThanOrEqual(500)
      );
    },
    10000
  );
});

describe('tri des solutions', () => {
  test('moins de caisses d’abord, puis utilisation décroissante', () => {
    const product = mkProduct({ length: 2, width: 2, height: 2 }, { quantity: 8 });
    const sol = findBestPackagingSolutions(product, [
      mkBox({ length: 10, width: 10, height: 10 }, { id: 'big', name: 'Big' }),
      mkBox({ length: 4, width: 4, height: 4 }, { id: 'small', name: 'Small' }),
    ]);
    for (let i = 1; i < sol.length; i++) {
      expect(sol[i - 1].totalBoxesNeeded).toBeLessThanOrEqual(sol[i].totalBoxesNeeded);
    }
  });
});
