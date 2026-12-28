import type { GroupFrame } from '../../drawing/groupDrawing.ts';
import { useMedia } from '../../ui/useMedia.ts';

const ABOVE: GroupFrame = { width: 376, height: 196 };
const BESIDE: GroupFrame = { width: 230, height: 200, caption: 28 };

/** Room for the drawing of a choice: beside the text on phones and in low windows, above it elsewhere. Same limits as in ClientPage.module.css. */
export const useDrawingFrame = () => (useMedia('(min-width: 721px) and (min-height: 801px)') ? ABOVE : BESIDE);
