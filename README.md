# Echo House 🏮 · La Maison aux Échos

*Available in English and French · Disponible en anglais et en français.*

A cozy, cooperative puzzle / escape game for **two players, each on their own phone**.
You never look at each other's screen. Every room splits the information between you,
so you can only get out by talking.

- **No server, no account.** One player starts a game and reads out a short code
  (e.g. `FERN-527`); the other joins with it. The whole house is generated from that
  code, identically on both phones, and each phone only shows its own half.
- **Randomly generated, always solvable.** Every code builds a different house from
  19 kinds of puzzle, each with its own procedural generator and difficulty ramp.
- **Chill, or against the clock: your choice.** When creating a game, pick a time limit:
  *No limit*, *Relaxed* (6 min per room), *Standard* (4) or *Tight* (3). There's never a
  game over: if the clock runs out you can keep playing without it. There's also a skip
  button if you're stuck.
- **English and French.** Each phone picks its own language (auto-detected, with an
  EN | FR switch on the title screen and in the menu). The two players can even use
  different languages in the same game.

## How a game works

1. Phone A: **New game** → choose a length (5, 8 or 12 rooms) and a time limit →
   **Create the house** → read the code aloud
   (or send it as a link) → pick a lantern (🌙 Moon or ☀️ Sun).
2. Phone B: **Join a game** → type the code → pick the other lantern.
3. In the lobby, check that both phones show the same three signs (this catches typos
   and version mismatches).
4. In each room one player **works the mechanism** and the other **holds the notes**.
   Roles alternate every room.
5. When the mechanism opens, a sign glows on the door. The solver tells their partner,
   who taps the matching sign to follow. Both phones stay in step without any network.

Progress is saved on each phone, so reloading or locking the screen is fine.

The code also carries the settings: its number encodes the length and the time limit,
so the joining phone picks them up automatically. Each phone runs its own countdown
from the moment you enter the house; they stay within a few seconds of each other.

### Languages

The generated house is pure data; all text is written at display time, so the
interface language never changes the house. The one exception is the grid cipher's
secret word, which is a real word in the **house's** language. That language comes from
the code word: French games get French code words (`LUNE-527`), English games English
ones (`FERN-527`), so both phones always agree. A new game uses the creator's language.
Codes can be typed with or without accents. Add `?lang=fr` or `?lang=en` to the URL to
force a language.

## The puzzles

| Puzzle | Mechanism (solver) | Notes (guide) |
| --- | --- | --- |
| Glyph door | Procedurally drawn glyphs + keypad | Glyph → digit table |
| Dark maze | Moves through a grid, walls invisible | The wall map and the exit |
| Constellation | A sky full of stars to tap | The constellation's shape and position (turned on hard rooms) |
| Mechanism manual | A machine: casing color, lamps, knob, serial; dials | Rulebook: "if… otherwise…" for each dial |
| Lever wiring | Which lamps must glow; the levers | Which lamps each lever flips (unique XOR solution) |
| Grid cipher | Color × shape letter grid whose key is partly worn off (?); types the word | The word written as colored shapes. Work out which worn row/column is which: only one reading is a real word |
| Wind chimes | Five jumbled chimes, found by ear | The tune as dots on a staff |
| Treasure map | Map with landmarks and named edges (Sea, Mountains…) | Walking directions |
| Split clues | Half the clues to a safe code + keypad | The other half (only unique together) |
| Tea clocks | A wall of clocks + a clock to set | Which clock to start from and how much time to add/take away |
| The balance | A scale, a parcel of known weight, figurines to put on the pan | A ledger of weights, some only given relative to others |
| The bookshelf | Colored books with symbols on their spines, to swap into order | Logic clues ("the red book is somewhere left of the ★ book"…), one solution |
| Cardan grille | A grid of letters; types the hidden word | The holes of a stencil card (given turned on hard rooms) |
| Stepping stones | A pond of numbered, colored stones to hop across | The rule for safe stones ("even, but never blue; a frog makes any stone safe") |
| Folded paper | A folded paper with holes punched through it; a blank sheet to punch | How it was folded (1 to 3 folds) |
| The lighthouse | A lamp flashing a word in short and long flashes | The lighthouse's code book (different in every house) |
| The waterworks | Valves, and which outlets need water / must stay dry | The map of the pipes under the floor |
| The mosaic | A picture sudoku with half of the given tiles | The other half of the tiles (neither half is enough alone) |
| The crystal beam | A beam of light and a few mirrors to place | Where the hidden crystals are |

Difficulty rises through the house (bigger mazes, longer codes, more rules, turned charts…).

## Running it

It's a static site: plain HTML, CSS and JavaScript modules, no build step.

```bash
npm start          # python3 -m http.server 8000, then open http://localhost:8000
```

To play on two phones, host it anywhere static. The included workflow deploys to
**GitHub Pages** on every push to `main`. Enable it once in the repo settings:
*Settings → Pages → Build and deployment → Source: GitHub Actions*.

### Developer gallery

Open `index.html?dev` to see both halves of any puzzle side by side, at any level and
seed, with the answer.

### Tests

```bash
npm test
```

Generates hundreds of puzzles of every type and level and checks that each one is
solvable, that puzzles that must have a unique answer do (levers, split clues), that
glyphs are clearly distinct, that the same code always builds the same house (whatever
the interface language), and that every text exists in both languages.

## Adding a puzzle

Create `js/puzzles/<name>.js` exporting an object with:

- `id`, `name`, `flavor`: a list of `{ en: [roomName, text], fr: [roomName, text] }`
- `generate(rng, level, houseLang)` → plain JSON data, no sentences (`houseLang` is only
  needed if the puzzle uses real words). Use **only** the seeded `rng` (never
  `Math.random`), and avoid `Math.sin`/`cos`/… when making decisions, so both phones
  generate exactly the same thing.
- `answer(data)` and `check(data, answer)` (used by the tests)
- `solverHint(data)`, `guideHint(data)`
- all text in a `T = { en: {...}, fr: {...} }` table read with `tr(T)` from
  `js/i18n.js` (which also has shared helpers like `colorName`, `shapeName`, `signName`)
- `renderSolver(data, ctx)` and `renderGuide(data, ctx)` → DOM elements. Call
  `ctx.solve()` when the solver succeeds; `ctx.toast(msg)` for feedback.

Then add it to `js/puzzles/index.js`. If your change alters generation, bump `VERSION`
in `js/game.js`.
