// Runs the engine next to the page, so that the screen never freezes.
import { answer, type Question, type Ready } from './desk.ts';

self.onmessage = ({ data }: MessageEvent<Question>) => {
  self.postMessage(answer(data));
};
self.postMessage('ready' satisfies Ready);
