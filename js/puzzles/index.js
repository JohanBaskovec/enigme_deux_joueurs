// Registry of all puzzle types. To add a new puzzle, create a module with the
// same shape (id, name, flavor, generate, answer, check, solverHint, guideHint,
// renderSolver, renderGuide) and list it here.
import glyphs from './glyphs.js';
import maze from './maze.js';
import constellation from './constellation.js';
import mechanism from './mechanism.js';
import cabinets from './cabinets.js';
import treasure from './treasure.js';
import clues from './clues.js';
import clocks from './clocks.js';
import shelf from './shelf.js';
import stencil from './stencil.js';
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
import balloon from './balloon.js';
import riddles from './riddles.js';
import birds from './birds.js';
import rowing from './rowing.js';
import railway from './railway.js';
import knock from './knock.js';
import telescope from './telescope.js';
import pingpong from './pingpong.js';
import paint from './paint.js';
import detector from './detector.js';
import catapult from './catapult.js';
import tightrope from './tightrope.js';

export const PUZZLE_LIST = [
  glyphs, maze, constellation, mechanism, cabinets, treasure, clues,
  clocks, shelf, stencil, folding, lighthouse,
  pipes, laser, rover, safe, pans, duet, sink, panels,
  etch, mail, theatre, keepers, fireflies,
  balloon, riddles, birds, rowing,
  railway, knock, telescope, pingpong,
  paint, detector, catapult, tightrope,
];
export const PUZZLES = Object.fromEntries(PUZZLE_LIST.map((p) => [p.id, p]));
