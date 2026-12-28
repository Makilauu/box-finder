// The open box, its items and the packing steps, in 3D. This file puts the parts together and draws the picture; it
// knows nothing about the page, the wording or React.
//
// Nothing runs while nothing moves: a picture is only drawn when something has changed.
import { type BufferGeometry, type CanvasTexture, Matrix4, Mesh, OrthographicCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { clamp, type Triple } from '../drawing/maths.ts';
import type { Eye } from '../drawing/badges.ts';
import { edgesOf, flapsOf, flapsShown, groundWords, panelsOf } from './boxShape.ts';
import type { SceneContent } from './content.ts';
import { arrowGeometry, boxLines, flapGeometry, flapLines, itemGeometry, panelGeometry, stepLines, wordGeometry } from './geometry.ts';
import { followGestures } from './gestures.ts';
import { writeWord } from './lettering.ts';
import { createMaterials, type Pass } from './materials.ts';
import { createNumbers, type Numbers } from './numbers.ts';
import { createPlayback } from './playback.ts';
import { liftsOf, shapeOf } from './stepShape.ts';
import { momentOf, restOf } from './timeline.ts';
import { createViewpoint } from './viewpoint.ts';
import { eyeOf, frameView, type Margins, type Picture, type SceneView, type Subject } from './camera.ts';

export type { SceneContent, SceneView };

export interface SceneOptions {
  /** Words written on the ground in front of the box and behind it, such as "Front" and "Back". */
  frontLabel?: string;
  backLabel?: string;
  fontFamily?: string;
  reducedMotion?: boolean;
  /** Pixels to keep free on each side, for buttons laid over the picture. 'free': the box has been turned by hand. */
  margins?: (view: SceneView | 'free') => Margins;
  /** Called each time the progress changes: see timeline.ts. */
  onProgress?: (progress: number) => void;
  /** Called when the reading started by play() has packed the last step. */
  onEnd?: () => void;
  onView?: (view: SceneView | 'free') => void;
}

/** Beyond this many pixels, a picture takes too long to draw: large screens get slightly softer ones. */
const MOST_PIXELS = 5e6;
const EMPTY: SceneContent = { box: { length: 1, width: 1, height: 1 }, items: [], steps: [], tallest: 0, numbered: false };

/** `middle`: what the camera turns around. `size`: how far from it something can be. */
const aim = (camera: OrthographicCamera, eye: Eye, middle: Triple, size: number): void => {
  const [right, up, toCamera] = [eye.right, eye.up, eye.toCamera].map((axis) => new Vector3(...axis));
  camera.right = eye.width / 2 / eye.scale;
  camera.left = -camera.right;
  camera.top = eye.height / 2 / eye.scale;
  camera.bottom = -camera.top;
  camera.near = size;
  camera.far = 7 * size;
  camera.updateProjectionMatrix();
  camera.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, toCamera));
  camera.position.copy(right).multiplyScalar(eye.x)
    .addScaledVector(up, eye.y)
    .addScaledVector(toCamera, new Vector3(...middle).dot(toCamera) + 4 * size);
};

export const createPackingScene = (container: HTMLElement, options: SceneOptions = {}) => {
  const { fontFamily = 'sans-serif', margins = () => ({}), onProgress, onEnd, onView } = options;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, stencil: true });
  const canvas = renderer.domElement;
  // One finger up or down scrolls the page, even over the box.
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', touchAction: 'pan-y', cursor: 'grab' });
  canvas.setAttribute('aria-hidden', 'true');
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new OrthographicCamera();
  const { values, passes, ...materials } = createMaterials();
  const drawingOrder = Object.keys(passes);
  const meshes = new Map<Pass, Mesh>();

  let content = EMPTY;
  let lifts = liftsOf(EMPTY);
  let numbers: Numbers | null = null;
  /** Of the patterns, before any zoom: distance between two marks, and width of the bare rim. */
  let pitch = 1;
  let rim = 0;
  /** Of the lines around the step on its way. */
  let thickness = 1;

  const picture: Picture = { width: 1, height: 1, margins };
  /** Length of each word, compared with its height. 0: not written. */
  const wordLengths = { front: 0, back: 0 };
  const subject = (): Subject => ({ box: content.box, top: lifts.top, words: wordLengths });

  let frame = 0;
  let last = 0;
  let disposed = false;
  const redraw = (): void => {
    if (!frame && !disposed) frame = requestAnimationFrame(moveOn);
  };
  const viewpoint = createViewpoint({ picture, onView });
  const playback = createPlayback({ onProgress, onEnd, redraw });
  const setReducedMotion = (on: boolean): void => {
    viewpoint.setReducedMotion(on);
    playback.setReducedMotion(on);
  };
  setReducedMotion(options.reducedMotion ?? false);

  function moveOn(now: number): void {
    frame = 0;
    // The time spent at rest does not count, nor that of a page left in the background.
    const seconds = last ? clamp((now - last) / 1000, 0, 0.1) : 1 / 60;
    last = now;
    const moving = [viewpoint.advance(seconds), playback.advance(seconds)].includes(true);
    draw();
    if (moving) redraw();
    else last = 0;
  }

  const setVisible = (names: readonly Pass[], visible: boolean): void => {
    for (const name of names) {
      const mesh = meshes.get(name);
      if (mesh) mesh.visible = visible;
    }
  };

  const placeWords = (toCamera: Triple): void => {
    const words = groundWords(content.box, toCamera);
    for (const side of ['front', 'back'] as const) {
      const pass = `${side}Word` as const;
      const mesh = meshes.get(pass);
      if (!mesh) continue;
      const { center, size, shown } = words[side];
      const direction = side === 'front' ? 1 : -1; // each one is read from its own side
      mesh.matrix.makeTranslation(...center).scale(new Vector3(direction * size * wordLengths[side], 1, direction * size));
      mesh.matrixWorldNeedsUpdate = true;
      mesh.visible = shown > 0 && wordLengths[side] > 0;
      passes[pass].uniforms.uOpacity.value = shown;
    }
  };

  const placeSteps = (eye: Eye): void => {
    const { step, finished, height, coming, landed, outline } = momentOf(playback.progress(), content.steps.length);
    const waiting = finished ? 0 : lifts.waiting[step];
    values.uStep.value = step;
    values.uLift.value = finished ? 0 : waiting * height + lifts.coming[step] * coming;
    materials.setOutline(thickness * outline);
    setVisible(['coming', 'comingNumber', 'edgesOver'], !finished);
    setVisible(['placeHidden', 'place', 'seamShade', 'seams', 'placeDashes', 'arrows'], !finished && !landed);
    setVisible(['halo', 'outline'], !finished && outline > 0.02);
    numbers?.place(step, waiting, eye, renderer.getPixelRatio());
  };

  function draw(): void {
    const { box } = content;
    const look = viewpoint.look();
    const eye = eyeOf(look, look, box, picture);
    aim(camera, eye, [box.length / 2, box.height / 2, box.width / 2], Math.hypot(box.length, box.width, lifts.top));
    values.uToCamera.value.set(...eye.toCamera);
    values.uFlaps.value = [...flapsShown(eye.toCamera)];
    // The closer one looks, the finer the pattern: small items become readable.
    values.uPitch.value = pitch / look.zoom;
    values.uRim.value = rim / look.zoom;
    placeWords(eye.toCamera);
    placeSteps(eye);
    renderer.render(scene, camera);
  }

  /** Lines and patterns are measured in pixels, for the whole box in the picture: thinner when it is small. */
  const measure = (): void => {
    const { box } = content;
    const ratio = renderer.getPixelRatio();
    // Length on the screen of one unit along an edge of the box, seen from its corner.
    const scale = frameView(subject(), '3d', picture).scale * Math.sqrt(2 / 3);
    const unit = clamp(((box.length + box.width) * scale) / 620, 0.6, 1.15);
    pitch = (5 + 3 * unit) / scale;
    rim = (6 * clamp(unit, 0.65, 1.1)) / scale;
    thickness = unit * ratio;
    values.uScreen.value.set(picture.width * ratio, picture.height * ratio);
    materials.setThickness(unit, ratio);
  };

  const add = (geometry: BufferGeometry, ...names: Pass[]): void => {
    for (const name of names) {
      const mesh = new Mesh(geometry, passes[name]);
      mesh.renderOrder = drawingOrder.indexOf(name);
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      meshes.set(name, mesh);
      scene.add(mesh);
    }
  };
  const clear = (): void => {
    for (const mesh of meshes.values()) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    meshes.clear();
    numbers?.dispose();
    numbers = null;
  };

  let labels = { front: options.frontLabel, back: options.backLabel };
  const written: CanvasTexture[] = [];
  const writeWords = (): void => {
    written.splice(0).forEach((texture) => texture.dispose());
    for (const side of ['front', 'back'] as const) {
      wordLengths[side] = 0;
      const label = labels[side];
      if (!label) continue;
      const { texture, ratio } = writeWord(label, fontFamily);
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      written.push(texture);
      wordLengths[side] = ratio;
      passes[`${side}Word`].uniforms.uWord.value = texture;
    }
  };

  const load = (next: SceneContent): void => {
    clear();
    content = next;
    lifts = liftsOf(next);
    const { box, items, steps, numbered } = next;

    add(wordGeometry(), 'frontWord', 'backWord');
    // The cardboard stands a little outside, so that its lines and those of the items do not mix.
    const around = 0.004 * (box.length + box.width);
    const flaps = flapsOf(box, around);
    add(flapGeometry(flaps), 'flaps');
    add(flapLines(flaps), 'flapEdges');
    add(panelGeometry(panelsOf(box, around)), 'walls');
    add(boxLines(edgesOf(box, around)), 'edgesBehind', 'edgesInFront', 'edgesOver');

    const shapes = steps.map((step) => shapeOf(step.map((item) => items[item])));
    add(itemGeometry(next), 'packed', 'coming');
    add(stepLines(shapes.map(({ base }) => base)), 'placeHidden', 'place', 'placeDashes');
    add(stepLines(shapes.map(({ seams }) => seams)), 'seamShade', 'seams');
    add(arrowGeometry(shapes.map(({ feet }) => feet)), 'arrows');
    add(stepLines(shapes.map(({ edges }) => edges)), 'halo', 'outline');
    if (numbered) {
      numbers = createNumbers(next, { fontFamily, onDigits: materials.setDigits });
      add(numbers.geometry, 'packedNumbers', 'comingNumber');
    }

    materials.setNearer((0.05 * box.length) / (3 * Math.hypot(box.length, box.width, lifts.top)));
    playback.load(steps.length);
    viewpoint.load(subject());
    measure();
    redraw();
  };

  const resize = (): void => {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight || (clientWidth === picture.width && clientHeight === picture.height)) return;
    picture.width = clientWidth;
    picture.height = clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MOST_PIXELS / (clientWidth * clientHeight))));
    renderer.setSize(clientWidth, clientHeight);
    viewpoint.resize();
    measure();
    draw(); // at once, so that the picture is never seen stretched or empty
  };

  writeWords();
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  const letGo = followGestures(canvas, viewpoint, redraw);
  canvas.addEventListener('webglcontextrestored', redraw);
  void document.fonts.ready.then(() => {
    if (disposed) return;
    writeWords();
    numbers?.forget();
    redraw();
  });

  return {
    /** Another box, empty. The angle chosen by hand is kept. */
    load,
    /** Goes to some progress at once: 0 for the empty box, the number of steps for the full one. */
    show: playback.show,
    /** Goes there with one movement. Can be called again while it is moving. */
    goTo: playback.goTo,
    /** Progress at which step n, from 1, waits above its place. One more than the last step gives the end. */
    restOf: (n: number): number => restOf(n, content.steps.length),
    /** Reads from where it is to the end; starts again when everything is packed. */
    play: playback.play,
    pause: playback.pause,
    isPlaying: playback.isPlaying,
    setSpeed: playback.setSpeed,
    setView: (view: SceneView): void => {
      viewpoint.setView(view);
      redraw();
    },
    /** Turns the box in one smooth move, in radians. Clicks add up. */
    turnBy: (azimuth: number): void => {
      viewpoint.turnBy(azimuth);
      redraw();
    },
    zoomBy: (factor: number): void => {
      viewpoint.zoomBy(factor);
      redraw();
    },
    /** The words on the ground, in another language. */
    setLabels: (front?: string, back?: string): void => {
      labels = { front, back };
      writeWords();
      redraw();
    },
    setReducedMotion,
    dispose: (): void => {
      if (disposed) return;
      disposed = true;
      playback.stop();
      cancelAnimationFrame(frame);
      observer.disconnect();
      letGo();
      canvas.removeEventListener('webglcontextrestored', redraw);
      clear();
      written.forEach((texture) => texture.dispose());
      materials.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
};

export type PackingScene = ReturnType<typeof createPackingScene>;
