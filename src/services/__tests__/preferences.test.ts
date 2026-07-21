import { getPreferredUnit, setPreferredUnit, getMarginInches, setMarginInches } from '../preferences.ts';

beforeEach(() => localStorage.clear());

describe('preferences — unité préférée', () => {
  test('défaut = in quand rien n’est stocké', () => {
    expect(getPreferredUnit()).toBe('in');
  });

  test('setPreferredUnit persiste le choix', () => {
    setPreferredUnit('cm');
    expect(getPreferredUnit()).toBe('cm');
    setPreferredUnit('in');
    expect(getPreferredUnit()).toBe('in');
  });

  test('valeur stockée invalide → in', () => {
    localStorage.setItem('killian_preferred_unit', 'furlongs');
    expect(getPreferredUnit()).toBe('in');
  });

  test('valeur invalide passée à setPreferredUnit est ignorée', () => {
    setPreferredUnit('cm');
    // @ts-expect-error test d’une valeur hors type
    setPreferredUnit('xyz');
    expect(getPreferredUnit()).toBe('cm');
  });
});

describe('preferences — marge de sécurité', () => {
  test('défaut = 0 quand rien n’est stocké', () => {
    expect(getMarginInches()).toBe(0);
  });

  test('setMarginInches persiste la valeur', () => {
    setMarginInches(0.25);
    expect(getMarginInches()).toBeCloseTo(0.25);
  });

  test('valeur négative ou non finie ignorée', () => {
    setMarginInches(0.5);
    setMarginInches(-1);
    setMarginInches(NaN);
    expect(getMarginInches()).toBeCloseTo(0.5);
  });

  test('valeur stockée corrompue → 0', () => {
    localStorage.setItem('killian_margin_inches', 'abc');
    expect(getMarginInches()).toBe(0);
  });
});
