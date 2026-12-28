// Words and numbers, written once on a canvas. Only the shape of the letters counts: the programs of the graphics
// card give them their colour.
import { CanvasTexture, LinearFilter } from 'three';

const WEIGHT = 800;

const createBoard = (): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } => {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot write on a canvas.');
  return { canvas, context };
};

/** One word, with the length it needs. `ratio`: its length compared with its height. */
export const writeWord = (word: string, fontFamily: string): { texture: CanvasTexture; ratio: number } => {
  const { canvas, context } = createBoard();
  const font = `${WEIGHT} 128px ${fontFamily}`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(word).width) + 8;
  canvas.height = 160;
  // A canvas forgets its font when its size changes.
  context.font = font;
  context.textBaseline = 'middle';
  context.fillText(word, 4, 84);
  return { texture: new CanvasTexture(canvas), ratio: canvas.width / canvas.height };
};

/**
 * Numbers in the cells of a square grid, from left to right and from bottom to top. `size`: of a cell, in pixels.
 * Written at the largest size they are shown, they stay sharp.
 */
export const writeNumbers = (numbers: readonly number[], size: number, fontFamily: string): { texture: CanvasTexture; cells: number } => {
  const { canvas, context } = createBoard();
  const cells = Math.max(1, Math.ceil(Math.sqrt(numbers.length)));
  canvas.width = cells * size;
  canvas.height = cells * size;
  context.textAlign = 'center';
  numbers.forEach((number, i) => {
    const height = size * (number < 100 ? 0.55 : 0.42);
    context.font = `${WEIGHT} ${height}px ${fontFamily}`;
    // A capital is about 0.7 times as high as its font: this puts its middle in the middle of the cell.
    context.fillText(String(number), ((i % cells) + 0.5) * size, (cells - Math.floor(i / cells) - 0.5) * size + height * 0.35);
  });
  const texture = new CanvasTexture(canvas);
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  return { texture, cells };
};
