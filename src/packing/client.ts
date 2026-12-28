// The way the app talks to the engine: every call is a promise.
import type { Answer, PackingRequest, PlanSummary, Question, Ready } from './desk.ts';
import type { BoxSize, OrderLine, PackingPlan } from './types.ts';

/** The search was stopped, by hand or because a newer one replaced it. Not a failure. */
export class Superseded extends Error {
  constructor() {
    super('A newer search replaced this one.');
    this.name = 'Superseded';
  }
}

/** Without a worker, the page does the work itself. The engine is loaded here only then. */
const answerHere = async (question: Question): Promise<Answer> => (await import('./desk.ts')).answer(question);

type Waiting = { question: Question; resolve: (answer: Answer) => void; reject: (error: Error) => void };
type Asked<T> = T extends { id: number } ? Omit<T, 'id'> : never;

/** One engine at work, in its own worker. `start` gives the worker, or null where there is none. */
export class Desk {
  private worker: Worker | null = null;
  private waiting = new Map<number, Waiting>();
  private lastId = 0;
  /** The browser cannot run the worker, and the page can do its work: no need to try again. */
  private alone = false;

  constructor(private readonly start: () => Worker | null) {}

  ask(question: Asked<Question>): Promise<Answer> {
    const asked = { ...question, id: ++this.lastId } as Question;
    const worker = this.open();
    if (!worker) return answerHere(asked);
    return new Promise((resolve, reject) => {
      this.waiting.set(asked.id, { question: asked, resolve, reject });
      worker.postMessage(asked);
    });
  }

  /** Drops what is being computed. The next question starts a fresh worker. */
  stop(): void {
    if (this.waiting.size === 0) return;
    this.worker?.terminate();
    this.worker = null;
    const dropped = [...this.waiting.values()];
    this.waiting.clear();
    dropped.forEach(({ reject }) => reject(new Superseded()));
  }

  private open(): Worker | null {
    if (this.worker || this.alone) return this.worker;
    const worker = this.start();
    if (!worker) return null;
    let started = false;
    worker.onmessage = ({ data }: MessageEvent<Answer | Ready>) => {
      started = true;
      if (data === 'ready') return;
      this.waiting.get(data.id)?.resolve(data);
      this.waiting.delete(data.id);
    };
    worker.onerror = (event) => {
      this.worker = null;
      const left = [...this.waiting.values()];
      this.waiting.clear();
      if (started) {
        left.forEach(({ reject }) => reject(new Error(event.message || 'The engine stopped.')));
        return;
      }
      // Its file is blocked or missing: nothing was even tried. When the page cannot answer either, the network
      // is down: the next question tries the worker again.
      left.forEach(({ question, resolve, reject }) => answerHere(question).then((answer) => {
        this.alone = true;
        resolve(answer);
      }, reject));
    };
    this.worker = worker;
    return worker;
  }
}

const startWorker = (): Worker | null => {
  try {
    return typeof Worker === 'undefined' ? null : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  } catch {
    return null; // blocked by the browser: the page does the work itself
  }
};

// Two desks: looking at the plan of a box never waits for a search, nor stops it.
const searches = new Desk(startWorker);
const plans = new Desk(startWorker);

/** Every box that works, best first. A newer call stops the previous one, which then rejects with Superseded. */
export const rank = async (request: PackingRequest): Promise<PlanSummary[]> => {
  searches.stop();
  const reply = await searches.ask({ kind: 'rank', request });
  if (reply.kind !== 'rank') throw new Error(reply.kind === 'error' ? reply.message : 'Unexpected answer.');
  return reply.summaries;
};

/** Drops the search that is running, if there is one: it rejects with Superseded. */
export const stopSearch = (): void => searches.stop();

const remembered = new Map<string, Promise<PackingPlan | null>>();
const MAX_REMEMBERED = 60;

/** The full plan of one kind of box: where every piece goes, step by step. Null when it cannot hold the order. */
export const plan = (order: OrderLine[], box: BoxSize, margin: number): Promise<PackingPlan | null> => {
  const key = JSON.stringify([order, box, margin]);
  const known = remembered.get(key);
  if (known) return known;
  const wanted = plans.ask({ kind: 'plan', order, box, margin }).then((reply) => {
    if (reply.kind !== 'plan') throw new Error(reply.kind === 'error' ? reply.message : 'Unexpected answer.');
    return reply.plan;
  });
  remembered.set(key, wanted);
  wanted.catch(() => remembered.delete(key));
  if (remembered.size > MAX_REMEMBERED) remembered.delete(remembered.keys().next().value as string);
  return wanted;
};
