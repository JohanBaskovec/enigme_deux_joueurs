// Registry of all puzzle types. To add a new puzzle, create a module with the
// same shape (id, name, flavor, generate, answer, check, solverHint, guideHint,
// renderSolver, renderGuide) and list it here.
import glyphs from './glyphs.js';
import maze from './maze.js';
import constellation from './constellation.js';
import mechanism from './mechanism.js';
import levers from './levers.js';
import cipher from './cipher.js';
import chimes from './chimes.js';
import treasure from './treasure.js';
import clues from './clues.js';
import spot from './spot.js';

export const PUZZLE_LIST = [glyphs, maze, constellation, mechanism, levers, cipher, chimes, treasure, clues, spot];
export const PUZZLES = Object.fromEntries(PUZZLE_LIST.map((p) => [p.id, p]));
