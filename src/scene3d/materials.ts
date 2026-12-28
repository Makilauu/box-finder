// How each thing is printed. All the materials share the same values: changing one here changes it everywhere.
import {
  AlwaysStencilFunc, DoubleSide, EqualStencilFunc, FrontSide, NotEqualStencilFunc, ReplaceStencilOp, ShaderMaterial,
  type ShaderMaterialParameters, type Texture, Vector2, Vector3,
} from 'three';
import { INK, PATTERN_KINDS, PATTERNS } from '../drawing/patterns.ts';
import { clamp } from '../drawing/maths.ts';
import {
  ARROW_FRAGMENT, ARROW_VERTEX, ITEM_FRAGMENT, ITEM_VERTEX, LINE_FRAGMENT, LINE_VERTEX, NUMBER_FRAGMENT, NUMBER_VERTEX,
  PANEL_FRAGMENT, PANEL_VERTEX, WORD_FRAGMENT, WORD_VERTEX,
} from './shaders.ts';

/** A colour as the programs read it, exactly as in the flat drawings. */
export const colorOf = (hex: string): Vector3 => {
  const value = Number.parseInt(hex.slice(1), 16);
  return new Vector3((value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255);
};

const WHITE = '#ffffff';

/** The print patterns, as lists the program of the items can read. */
const PRINTS = {
  defines: {
    PATTERN_COUNT: PATTERNS.length,
    STRIPES: PATTERN_KINDS.indexOf('stripes'),
    DOTS: PATTERN_KINDS.indexOf('dots'),
    GRID: PATTERN_KINDS.indexOf('grid'),
  },
  uniforms: {
    uPaper: { value: PATTERNS.flatMap(({ paper }) => paper.map(colorOf)) },
    uShare: { value: PATTERNS.flatMap(({ ink }) => ink) },
    uKind: { value: PATTERNS.map(({ kind }) => PATTERN_KINDS.indexOf(kind)) },
    uEdge: { value: PATTERNS.map(({ edge }) => colorOf(edge)) },
  },
};

interface LineLook {
  color?: string;
  opacity?: number;
  /** Moves with the items on their way. */
  follows?: boolean;
  /** Edges of the walls one sees through, and not of the others. */
  inFront?: boolean;
  part?: 'BOX' | 'FLAP';
}

export const createMaterials = () => {
  const values = {
    /** Size of the picture, in pixels of the screen. */
    uScreen: { value: new Vector2(1, 1) },
    /** Direction of the viewer. */
    uToCamera: { value: new Vector3(0, 0, 1) },
    /** The step on its way, and how high it is above its place. */
    uStep: { value: 0 },
    uLift: { value: 0 },
    /** How much of each flap is shown. */
    uFlaps: { value: [1, 1, 1, 1] },
    /** Distance between two marks of a pattern, and width of the bare rim around it. */
    uPitch: { value: 1 },
    uRim: { value: 0 },
    /** Half the thickness of the edges of an item, in pixels of the screen. */
    uHalfEdge: { value: 1 },
    uInk: { value: colorOf(INK) },
  };
  const flat = { transparent: true, depthTest: false, depthWrite: false, side: DoubleSide };

  // The items on their way leave a mark (a stencil), so that their outline is drawn around them, never over them.
  const items = (coming: boolean) => new ShaderMaterial({
    vertexShader: ITEM_VERTEX,
    fragmentShader: ITEM_FRAGMENT,
    defines: PRINTS.defines,
    uniforms: { ...values, ...PRINTS.uniforms, uComing: { value: Number(coming) } },
    transparent: true, // the drawing order below decides, not the distance
    ...(coming && { stencilWrite: true, stencilRef: 1, stencilFunc: AlwaysStencilFunc, stencilZPass: ReplaceStencilOp }),
  });
  const aroundItems = { stencilWrite: true, stencilRef: 1, stencilFunc: NotEqualStencilFunc, depthTest: true };
  const overItems = { stencilWrite: true, stencilRef: 1, stencilFunc: EqualStencilFunc, depthTest: true };

  const digits = { value: null as Texture | null };
  const digitCells = { value: 1 };
  const numbers = (coming: boolean) => new ShaderMaterial({
    ...flat,
    vertexShader: NUMBER_VERTEX,
    fragmentShader: NUMBER_FRAGMENT,
    uniforms: { ...values, uDigits: digits, uCells: digitCells, uComing: { value: Number(coming) }, uNearer: { value: 0 } },
    depthTest: true,
  });

  const lines = (look: LineLook, more?: ShaderMaterialParameters) => new ShaderMaterial({
    ...flat,
    vertexShader: LINE_VERTEX,
    fragmentShader: LINE_FRAGMENT,
    defines: look.part ? { [look.part]: '' } : {},
    uniforms: {
      ...values,
      uColor: { value: colorOf(look.color ?? INK) },
      uOpacity: { value: look.opacity ?? 1 },
      uWidth: { value: 1 },
      uDash: { value: new Vector2(0, 0) },
      uFollow: { value: Number(look.follows ?? false) },
      uFront: { value: Number(look.inFront ?? false) },
      uNearer: { value: 0 },
    },
    ...more,
  });

  const word = () => new ShaderMaterial({
    ...flat,
    vertexShader: WORD_VERTEX,
    fragmentShader: WORD_FRAGMENT,
    uniforms: { uWord: { value: null as Texture | null }, uInk: values.uInk, uOpacity: { value: 1 } },
  });
  const panels = (part?: 'FLAP') => new ShaderMaterial({
    ...flat,
    vertexShader: PANEL_VERTEX,
    fragmentShader: PANEL_FRAGMENT,
    defines: part ? { [part]: '' } : {},
    uniforms: values,
    side: part ? DoubleSide : FrontSide,
  });
  const arrows = new ShaderMaterial({
    ...flat,
    vertexShader: ARROW_VERTEX,
    fragmentShader: ARROW_FRAGMENT,
    uniforms: { ...values, uUnit: { value: 1 } },
  });

  /** In drawing order: each pass covers the ones before it. */
  const passes = {
    frontWord: word(),
    backWord: word(),
    flaps: panels('FLAP'),
    flapEdges: lines({ part: 'FLAP' }),
    walls: panels(),
    edgesBehind: lines({ part: 'BOX' }),
    packed: items(false),
    edgesInFront: lines({ part: 'BOX', inFront: true }),
    packedNumbers: numbers(false),
    // The place to fill: clear where it can be seen, pale where something already packed hides it. Under the white
    // lines, a shade keeps them visible on white items.
    placeHidden: lines({ color: WHITE, opacity: 0.32 }),
    place: lines({ color: WHITE }, { depthTest: true }),
    seamShade: lines({ opacity: 0.45 }, { depthTest: true }),
    seams: lines({ color: WHITE }, { depthTest: true }),
    placeDashes: lines({}, { depthTest: true }),
    arrows,
    coming: items(true),
    halo: lines({ color: WHITE, follows: true }, aroundItems),
    outline: lines({ follows: true }, aroundItems),
    // The front edges once more, over the items on their way, but only where they really are in front of them.
    edgesOver: lines({ part: 'BOX', inFront: true }, overItems),
    comingNumber: numbers(true),
  };

  const setWidth = (names: readonly (keyof typeof passes)[], width: number): void =>
    names.forEach((name) => {
      passes[name].uniforms.uWidth.value = width;
    });

  return {
    values,
    passes,
    /**
     * `unit`: 1 for a box about 620 pixels wide, less for a smaller one: its lines are thinner.
     * `ratio`: pixels of the screen in one of the page.
     */
    setThickness: (unit: number, ratio: number): void => {
      values.uHalfEdge.value = clamp(unit, 0.65, 1.1) * ratio;
      setWidth(['flapEdges', 'edgesBehind', 'edgesInFront', 'edgesOver'], clamp(3 * unit, 2.2, 3.2) * ratio);
      const size = unit * ratio;
      setWidth(['placeHidden'], 5 * size);
      setWidth(['place'], 8 * size);
      setWidth(['seamShade'], 4.6 * size);
      setWidth(['seams'], 2.4 * size);
      setWidth(['placeDashes'], 3.4 * size);
      passes.placeDashes.uniforms.uDash.value.set(10 * size, 7 * size);
      arrows.uniforms.uUnit.value = size;
    },
    /** Around the step on its way. `size`: pixels, from 0. */
    setOutline: (size: number): void => {
      setWidth(['halo'], 22 * size);
      setWidth(['outline'], 12 * size);
    },
    /**
     * Draws what lies on a face a little nearer than it is, so that the two do not flicker.
     * `near`: a share of the depth of the picture.
     */
    setNearer: (near: number): void => {
      for (const name of ['halo', 'outline'] as const) passes[name].uniforms.uNearer.value = near;
      for (const name of ['place', 'seamShade', 'seams', 'placeDashes'] as const) passes[name].uniforms.uNearer.value = near * 0.3;
      for (const name of ['packedNumbers', 'comingNumber'] as const) passes[name].uniforms.uNearer.value = near * 0.03;
    },
    setDigits: (texture: Texture, cells: number): void => {
      digits.value = texture;
      digitCells.value = cells;
    },
    dispose: (): void => Object.values(passes).forEach((material) => material.dispose()),
  };
};

export type Pass = keyof ReturnType<typeof createMaterials>['passes'];
