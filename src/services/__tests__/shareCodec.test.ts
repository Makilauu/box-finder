import { encodeShareData, decodeShareData, sanitizeSharedPayload } from '../shareCodec.ts';

describe('shareCodec — lien de partage', () => {
  test('round-trip avec caractères accentués (btoa nu jetait InvalidCharacterError)', () => {
    const data = {
      products: [{ id: 'p1', name: 'Échantillon n°1 — été' }],
      solutions: [{ boxId: 'b1', boxName: 'Caisse « spéciale » à 12,50 €' }],
    };
    const encoded = encodeShareData(data);
    expect(typeof encoded).toBe('string');
    // Utilisable tel quel dans une query string (URL-safe).
    expect(encoded).toBe(encodeURIComponent(encoded));
    expect(decodeShareData(encoded)).toEqual(data);
  });

  test('nouveau format compressé : préfixe ~, URL-safe, round-trip', () => {
    // Objet volumineux et répétitif, représentatif d'une solution multi-boîtes.
    const solutions = Array.from({ length: 4 }, (_, s) => ({
      boxId: `box-${s}`,
      boxName: `Caisse ${s}`,
      boxInstances: Array.from({ length: 20 }, (_, i) => ({
        instanceIndex: i,
        productPlacements: Array.from({ length: 12 }, (_, p) => ({
          productIndex: p % 2,
          dimensions: { length: 2.362, width: 2.362, height: 2.362 },
          position: { x: -1.181, y: 1.181, z: -1.181 },
        })),
      })),
    }));
    const data = { products: [{ id: 'p1', quantity: 63 }], solutions };

    const encoded = encodeShareData(data);
    expect(encoded[0]).toBe('~');
    // Reste utilisable tel quel dans une query string.
    expect(encoded).toBe(encodeURIComponent(encoded));
    expect(decodeShareData(encoded)).toEqual(data);
  });

  test('compression : le lien est nettement plus court que le base64 non compressé', () => {
    // Beaucoup de placements identiques → deflate écrase la charge répétitive.
    const solutions = Array.from({ length: 5 }, (_, s) => ({
      boxId: `box-${s}`,
      boxInstances: Array.from({ length: 30 }, (_, i) => ({
        instanceIndex: i,
        productPlacements: Array.from({ length: 12 }, () => ({
          productIndex: 1,
          dimensions: { length: 2.362, width: 2.362, height: 2.362 },
          position: { x: -1.181, y: 1.181, z: -1.181 },
        })),
      })),
    }));
    const data = { products: [{ id: 'p1' }], solutions };

    const compressed = encodeShareData(data);
    // Référence : ancien schéma base64 URL-safe non compressé.
    // eslint-disable-next-line no-restricted-globals
    const legacyLen = btoa(unescape(encodeURIComponent(JSON.stringify(data)))).length;

    expect(compressed.length).toBeLessThan(0.5 * legacyLen);
  });

  test('décode les anciens liens (btoa de JSON ASCII) pour compatibilité', () => {
    const legacy = { products: [{ id: 'p1' }], solutions: [{ boxId: 'b1' }] };
    // eslint-disable-next-line no-restricted-globals
    const legacyEncoded = btoa(JSON.stringify(legacy));
    expect(decodeShareData(legacyEncoded)).toEqual(legacy);
  });

  test('données corrompues → null, sans exception', () => {
    expect(decodeShareData('%%%pas-du-base64%%%')).toBeNull();
    // eslint-disable-next-line no-restricted-globals
    expect(decodeShareData(btoa('pas du json'))).toBeNull();
    expect(decodeShareData('')).toBeNull();
  });

  test('format compressé corrompu (~) → null, sans exception', () => {
    expect(decodeShareData('~not!valid!base64')).toBeNull();
    expect(decodeShareData('~')).toBeNull();
    // base64url valide mais pas un flux deflate → inflateSync jette → null.
    // eslint-disable-next-line no-restricted-globals
    expect(decodeShareData('~' + btoa('plain').replace(/=+$/, ''))).toBeNull();
  });

  test('ancien lien btoa dont les "+" sont devenus des espaces (URLSearchParams) décode quand même', () => {
    // Payload choisi pour produire des '+' dans le base64 standard.
    const legacy = { products: [{ id: 'p~1', note: '>>>???' }], solutions: [{ boxId: 'b1' }] };
    // eslint-disable-next-line no-restricted-globals
    const encoded = btoa(JSON.stringify(legacy));
    expect(encoded).toContain('+'); // le scénario n'a de sens qu'avec un '+'
    const mangledByUrlSearchParams = encoded.replace(/\+/g, ' ');
    expect(decodeShareData(mangledByUrlSearchParams)).toEqual(legacy);
  });
});

describe('sanitizeSharedPayload — données non fiables de l’URL', () => {
  const validProduct = {
    id: 'p1',
    quantity: 2,
    dimensions: { length: 4, width: 3, height: 2 },
    unit: 'in',
    rotationOptions: [],
  };
  const validSolution = {
    boxId: 'b1',
    boxName: 'Caisse',
    boxDimensions: { length: 10, width: 10, height: 10 },
    boxUnit: 'in',
    productsPerBox: 8,
    totalBoxesNeeded: 1,
    orientation: 'standard',
    spaceUtilization: 42,
  };

  test('payload valide → accepté et normalisé en tableaux', () => {
    const out = sanitizeSharedPayload({ products: validProduct, solutions: [validSolution] });
    expect(out).not.toBeNull();
    expect(Array.isArray(out!.products)).toBe(true);
    expect(out!.products[0].id).toBe('p1');
    expect(out!.solutions[0].boxId).toBe('b1');
  });

  test('produit sans dimensions → payload rejeté (null), pas de crash au rendu', () => {
    const out = sanitizeSharedPayload({ products: [{ id: 'p1' }], solutions: [validSolution] });
    expect(out).toBeNull();
  });

  test('solution sans productsPerBox / avec NaN → écartée', () => {
    const out = sanitizeSharedPayload({
      products: [validProduct],
      solutions: [{ ...validSolution, productsPerBox: NaN }, validSolution],
    });
    expect(out).not.toBeNull();
    expect(out!.solutions).toHaveLength(1);
  });

  test('valeurs absurdes bornées : utilization clampée à 0..100, tableaux plafonnés', () => {
    const hugePlacements = Array.from({ length: 5000 }, () => ({
      productIndex: 0,
      dimensions: { length: 1, width: 1, height: 1 },
      position: { x: 0, y: 0, z: 0 },
    }));
    const out = sanitizeSharedPayload({
      products: [validProduct],
      solutions: [
        {
          ...validSolution,
          spaceUtilization: 1e308,
          productPlacements: hugePlacements,
          boxInstances: Array.from({ length: 500 }, (_, i) => ({
            instanceIndex: i,
            productPlacements: hugePlacements,
          })),
        },
      ],
    });
    expect(out).not.toBeNull();
    const s = out!.solutions[0];
    expect(s.spaceUtilization).toBeLessThanOrEqual(100);
    expect((s.productPlacements ?? []).length).toBeLessThanOrEqual(500);
    expect((s.boxInstances ?? []).length).toBeLessThanOrEqual(50);
    (s.boxInstances ?? []).forEach((i) => expect(i.productPlacements.length).toBeLessThanOrEqual(500));
  });

  test('placements invalides (position non finie) écartés sans rejeter la solution', () => {
    const out = sanitizeSharedPayload({
      products: [validProduct],
      solutions: [
        {
          ...validSolution,
          productPlacements: [
            { productIndex: 0, dimensions: { length: 1, width: 1, height: 1 }, position: { x: Infinity, y: 0, z: 0 } },
            { productIndex: 0, dimensions: { length: 1, width: 1, height: 1 }, position: { x: 0, y: 0, z: 0 } },
          ],
        },
      ],
    });
    expect(out).not.toBeNull();
    expect(out!.solutions[0].productPlacements).toHaveLength(1);
  });

  test('scalaires et null → null', () => {
    expect(sanitizeSharedPayload(null)).toBeNull();
    expect(sanitizeSharedPayload('texte')).toBeNull();
    expect(sanitizeSharedPayload({ products: [], solutions: [] })).toBeNull();
  });
});
