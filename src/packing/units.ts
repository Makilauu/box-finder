// Every length is a WHOLE number of units inside the engine, never a decimal.
// 1 cm = 100 000 units, 1 mm = 10 000 and 1 inch = 254 000: the three systems
// fall on whole numbers, so "it fits exactly" survives any conversion.
export type LengthUnit = 'cm' | 'mm' | 'in';

export const UNITS_PER: Record<LengthUnit, number> = { cm: 100_000, mm: 10_000, in: 254_000 };

export const toUnits = (value: number, unit: LengthUnit): number => Math.round(value * UNITS_PER[unit]);
export const fromUnits = (units: number, unit: LengthUnit): number => units / UNITS_PER[unit];
