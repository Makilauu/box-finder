import { afterEach, expect, test, vi } from 'vitest';
import { Desk, rank, stopSearch, Superseded } from './client.ts';
import { toUnits } from './units.ts';

const cm = (value: number) => toUnits(value, 'cm');
const cube = { length: cm(10), width: cm(10), height: cm(10) };
const request = { order: [{ ...cube, quantity: 1, vertical: ['height' as const] }], boxes: [cube], margin: 0 };

/** A worker that never answers: the search lasts until it is stopped. */
class SlowWorker {
  static ended = 0;
  postMessage() {}
  terminate() {
    SlowWorker.ended++;
  }
}

afterEach(() => vi.unstubAllGlobals());

test('without a worker, the page answers by itself', async () => {
  vi.stubGlobal('Worker', undefined);
  expect(await rank(request)).toMatchObject([{ index: 0, boxes: 1, fill: 1 }]);
});

test('stopping a search ends the work, and the next one starts afresh', async () => {
  vi.stubGlobal('Worker', SlowWorker);
  const stopped = rank(request);
  stopSearch();
  await expect(stopped).rejects.toBeInstanceOf(Superseded);
  expect(SlowWorker.ended).toBe(1);

  vi.stubGlobal('Worker', undefined);
  expect(await rank(request)).toHaveLength(1);
});

test('stopping when nothing is running does nothing', () => {
  expect(stopSearch).not.toThrow();
});

/** A worker the test drives by hand. */
class FakeWorker {
  onmessage?: (event: { data: unknown }) => void;
  onerror?: (event: { message: string }) => void;
  postMessage() {}
  terminate() {}
}

test('a worker the browser refuses to run: the page answers instead, and does not try again', async () => {
  const workers: FakeWorker[] = [];
  const desk = new Desk(() => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  });
  const first = desk.ask({ kind: 'rank', request });
  workers[0].onerror?.({ message: '' });
  expect(await first).toMatchObject({ kind: 'rank', summaries: [{ boxes: 1 }] });
  expect(await desk.ask({ kind: 'rank', request })).toMatchObject({ kind: 'rank' });
  expect(workers).toHaveLength(1);
});

test('neither the worker nor the page can answer, as without a network: the next question tries the worker again', async () => {
  vi.doMock('./desk.ts', () => { throw new Error('No network.'); });
  const workers: FakeWorker[] = [];
  const desk = new Desk(() => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  });
  const first = desk.ask({ kind: 'rank', request });
  workers[0].onerror?.({ message: '' });
  await expect(first).rejects.toBeInstanceOf(Error);
  vi.doUnmock('./desk.ts');
  void desk.ask({ kind: 'rank', request });
  expect(workers).toHaveLength(2);
});

test('a worker that breaks down at work: the question fails, and the next one gets a new worker', async () => {
  const workers: FakeWorker[] = [];
  const desk = new Desk(() => {
    workers.push(new FakeWorker());
    return workers.at(-1) as unknown as Worker;
  });
  const first = desk.ask({ kind: 'rank', request });
  workers[0].onmessage?.({ data: 'ready' });
  workers[0].onerror?.({ message: 'out of memory' });
  await expect(first).rejects.toThrow('out of memory');
  void desk.ask({ kind: 'rank', request });
  expect(workers).toHaveLength(2);
});
