import { reducedMotion, finePointer } from './site/env.js';
import { initTheme, initNav, initClock, initBestScores } from './site/chrome.js';
import { initBoot } from './site/boot.js';
import { initCursor, initMagnetic, initTilt } from './site/pointer.js';
import { initScramble } from './site/scramble.js';
import { initAsciiField } from './site/ascii-field.js';
import { initHero } from './site/hero.js';
import { initProgress, initReveal, initWords, initMarquees, initHorizontal } from './site/scroll.js';
import { initProjectFilters, initHtop } from './site/filters.js';
import { initTerminal } from './site/terminal.js';

initBoot(reducedMotion);
initTheme();
initNav();
initClock();
initBestScores();
initProgress();
initReveal(reducedMotion);
initWords();
initMarquees(reducedMotion);
initHorizontal(reducedMotion);
initProjectFilters();
initHtop();
initTerminal();
initAsciiField(reducedMotion);
initHero(reducedMotion);

if (!reducedMotion) initScramble();

if (finePointer && !reducedMotion) {
  initCursor();
  initMagnetic();
  initTilt();
}
