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
import clocks from './clocks.js';
import balance from './balance.js';
import shelf from './shelf.js';
import stencil from './stencil.js';
import stones from './stones.js';
import folding from './folding.js';
import lighthouse from './lighthouse.js';
import pipes from './pipes.js';
import laser from './laser.js';
import rover from './rover.js';
import safe from './safe.js';
import pans from './pans.js';
import duet from './duet.js';
import sink from './sink.js';
import panels from './panels.js';
import etch from './etch.js';
import mail from './mail.js';
import theatre from './theatre.js';
import keepers from './keepers.js';
import fireflies from './fireflies.js';

export const PUZZLE_LIST = [
  glyphs, maze, constellation, mechanism, levers, cipher, chimes, treasure, clues,
  clocks, balance, shelf, stencil, stones, folding, lighthouse,
  pipes, laser, rover, safe, pans, duet, sink, panels,
  etch, mail, theatre, keepers, fireflies,
];
export const PUZZLES = Object.fromEntries(PUZZLE_LIST.map((p) => [p.id, p]));
