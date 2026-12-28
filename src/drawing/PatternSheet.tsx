import { monoDefs, patternDefs } from './skins.ts';

const DEFS = { __html: patternDefs() + monoDefs() };

/** The print patterns, once per page. The text is written in skins.ts: nothing in it comes from a user. */
export const PatternSheet = () => (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs dangerouslySetInnerHTML={DEFS} />
  </svg>
);
