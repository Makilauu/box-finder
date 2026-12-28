import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { sceneContent } from './content.ts';
import { PackingCanvas } from './PackingCanvas.tsx';
import type { PackingScene } from './packingScene.ts';

const fake = vi.hoisted(() => ({
  loaded: 0,
  scene: { load: vi.fn<() => void>(), show: vi.fn<() => void>(), setLabels: vi.fn<() => void>(), dispose: vi.fn<() => void>() },
  create: vi.fn<(container: HTMLElement, options: object) => object>(),
}));
vi.mock('./packingScene.ts', () => {
  fake.loaded++;
  return { createPackingScene: fake.create };
});

/** What the device answers when it is asked for 3D. */
const answer = (context: object | null) =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as RenderingContext | null);

const empty = sceneContent({ length: 6e6, width: 4e6, height: 4e6 }, { items: [], steps: [] });
const props = { content: empty, start: 0.5, label: 'Open box', frontLabel: 'Front', backLabel: 'Back' };

beforeEach(() => {
  vi.clearAllMocks();
  fake.create.mockReturnValue(fake.scene);
});

describe('the 3D scene in the page', () => {
  test('without 3D, says so at once and downloads nothing', async () => {
    answer(null);
    const onUnavailable = vi.fn<() => void>();
    render(<PackingCanvas {...props} onScene={() => undefined} onUnavailable={onUnavailable} />);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fake.loaded).toBe(0);
  });

  test('with 3D, the test context goes back at once, then the scene comes, and leaves with the page', async () => {
    const loseContext = vi.fn<() => void>();
    answer({ getExtension: () => ({ loseContext }) });
    const scenes: (PackingScene | null)[] = [];
    const { unmount } = render(<PackingCanvas {...props} onScene={(scene) => scenes.push(scene)} onUnavailable={() => undefined} />);
    expect(loseContext).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(scenes).toEqual([fake.scene]));
    expect(fake.create.mock.lastCall?.[1]).toMatchObject({ frontLabel: 'Front', backLabel: 'Back' });
    expect(fake.scene.load).toHaveBeenCalledWith(empty);
    expect(fake.scene.show).toHaveBeenCalledWith(0.5);
    unmount();
    expect(fake.scene.dispose).toHaveBeenCalledTimes(1);
    expect(scenes).toEqual([fake.scene, null]);
  });

  test('in another language, the words on the ground follow; the box stays as it is', async () => {
    answer({ getExtension: () => null });
    const onScene = vi.fn<() => void>();
    const { rerender } = render(<PackingCanvas {...props} onScene={onScene} onUnavailable={() => undefined} />);
    await waitFor(() => expect(onScene).toHaveBeenCalled());
    rerender(<PackingCanvas {...props} frontLabel="Avant" backLabel="Arrière" onScene={onScene} onUnavailable={() => undefined} />);
    expect(fake.scene.setLabels).toHaveBeenLastCalledWith('Avant', 'Arrière');
    expect(fake.scene.load).toHaveBeenCalledTimes(1);
  });
});
