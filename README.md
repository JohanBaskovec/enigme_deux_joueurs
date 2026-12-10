# Echo House 🏮 · La Maison aux Échos

*Available in English and French · Disponible en anglais et en français.*

A cozy, cooperative puzzle / escape game for **two players, each on their own phone**.
You never look at each other's screen. Every room splits the information between you,
so you can only get out by talking.

- **Two phones, linked directly.** Both phones on the same Wi-Fi or a phone's hotspot:
  one creates the game, the other joins by scanning its QR code. No internet, no server,
  no account. The whole house is generated from the game's code, identically on both
  phones, and each phone only shows its own half.
- **Randomly generated, always solvable.** Every code builds a different house from
  37 kinds of puzzle, each with its own procedural generator and difficulty ramp. Some
  happen in real time, on both phones at once.
- **Chill, or against the clock: your choice.** When creating a game, pick a time limit:
  *No limit*, *Relaxed* (6 min per room), *Standard* (4) or *Tight* (3), and how many
  mistakes are allowed for the whole house (unlimited, or 0 to 5), shared by both players.
  A mistake is a wrong answer, a hop onto an unsafe stone, a ghost catching the lantern, a
  wrong number on the safe, a wrong release of the twin pans, a wrong throw of the lever
  panels, the stylus slipping into a crack, a parcel down the wrong chute or a firefly of
  the wrong colour; bumping into walls, a stone sinking under you or a wrong chime in the
  duet are free. There's never a hard game over: if the clock or the lives run out you can
  keep playing without them. There's also a skip button if you're stuck.
- **English and French.** Each phone picks its own language (auto-detected, with an
  EN | FR switch on the title screen and in the menu). The two players can even use
  different languages in the same game.

## How a game works

1. Phone A: **New game** → choose a length (5, 8 or 12 rooms), a time limit and the
   mistakes allowed → **Create & connect the phones**. A QR code appears.
2. Phone B: **Join a game** → scan A's code. B now shows its reply code; A taps
   **Scan their code** and scans it. The phones are linked (one is 🌙 Moon, the other
   ☀️ Sun).
3. Whoever taps **Enter the house** brings the other phone along.
4. In each room one player **works the mechanism** and the other **holds the notes**.
   Roles alternate every room. When a door opens (or a room is skipped), both phones move
   on together, and the two timers stay in step.
5. Starting another game from a linked phone builds it on both at once.

Progress is saved on each phone, so reloading or locking the screen is fine: if the
connection drops, a banner (or ⚠️ in the header) offers to **reconnect the phones**, which
pairs them again without losing progress. A room solved meanwhile is caught up as soon as
they reconnect.

How it works: the two QR codes carry a compact WebRTC offer and answer (about 150
characters each). The phones then talk directly over the local network through a WebRTC
data channel (no STUN/TURN servers configured, so nothing leaves the network).

No camera? Every code can also travel as text: tap **Can't scan? Use text instead** under a
QR code to copy it (send it by message, for instance), and paste it on the other side under
**Paste the code as text instead**. Where there's no camera or it isn't allowed, the paste
box opens on its own.

Notes: the camera only works on an **HTTPS** page (GitHub Pages is fine; `localhost` too),
so a phone opening a laptop's `http://192.168…` address can't scan (text codes still
work). Some public or guest Wi-Fi networks block devices from talking to each other; a
phone's hotspot works.

### Testing on one computer

Open the game in two windows or tabs of the same browser (each tab keeps its own saved
game, so they don't overwrite each other) and pair them with the text codes: copy the first
code from one window and paste it in the other. Tabs of one browser find each other through
the browser itself (a `BroadcastChannel`), so they connect at once, without the reply code
and without depending on the browser's WebRTC or privacy settings. Two different browsers
(or two separate browser profiles) connect over WebRTC, like phones do.
For a local copy, `python3 -m http.server` in the repo and `http://localhost:8000` both work.

### The game code

Each game has a code like `FERN-527`. Its number encodes the length, the time limit and
the mistakes allowed (number mod 84), and the whole house is generated from it, so the
joining phone gets everything from the first QR code. Each phone runs its own countdown
from the moment you enter the house; they stay within a few seconds of each other.

### Languages

The generated house is pure data; all text is written at display time, so the
interface language never changes the house. The one exception is the secret word of
the lighthouse and the Cardan grille, which is a real word in the **house's** language. That language comes from
the code word: French games get French code words (`LUNE-527`), English games English
ones (`FERN-527`), so both phones always agree. A new game uses the creator's language.
Add `?lang=fr` or `?lang=en` to the URL to
force a language.

## The puzzles

| Puzzle | Mechanism (solver) | Notes (guide) |
| --- | --- | --- |
| Glyph door | Procedurally drawn glyphs + keypad | Glyph → digit table |
| Dark maze | Moves through a grid, walls invisible | The wall map and the exit |
| Constellation | A sky full of stars to tap | The constellation's shape and position (turned on hard rooms) |
| Mechanism manual | A machine: casing color, lamps, knob, serial; dials | Rulebook: "if… otherwise…" for each dial |
| Twin cabinets *(real time)* | One of two curio cabinets that should be identical; taps the differences | The other cabinet; taps the differences too. A few objects are swapped, missing, upside down or on another colour of stand: compare out loud, finds light up on both phones |
| Treasure map | Map with landmarks and named edges (Sea, Mountains…) | Walking directions |
| Split clues | Half the clues to a safe code + keypad | The other half (only unique together) |
| Tea clocks | A wall of clocks + a clock to set | Which clock to start from and how much time to add/take away |
| The bookshelf | Colored books with symbols on their spines, to swap into order | Logic clues ("the red book is somewhere left of the ★ book"…), one solution |
| Cardan grille | A grid of letters; types the hidden word | The holes of a stencil card (given turned on hard rooms) |
| Folded paper | A folded paper with holes punched through it; a blank sheet to punch | How it was folded (1 to 3 folds) |
| The lighthouse | A lamp flashing a word in short and long flashes | The lighthouse's code book (different in every house) |
| The waterworks | Valves, and which outlets need water / must stay dry | The map of the pipes under the floor |
| The crystal beam | A beam of light and a few mirrors to place | Where the hidden crystals are |
| The night watch *(real time)* | A direction pad in total darkness | The maze, the lantern and the ghosts, live |
| The old safe *(real time)* | A combination dial, but no sound | The stethoscope: a strip of the notches around the dial's position, remembering what was heard at each (the right number goes click-click), and which way each tumbler turns |
| Twin pans *(real time)* | Half the figurines, half the ledger, the release lever | The other half of the figurines and of the ledger; both see the pans live |
| Chime duet *(real time)* | Some of the chimes, and the tune on a staff | The other chimes, and who plays each note; wait too long and the tune fades |
| Sinking stones *(real time)* | The pond of numbered, colored stones | The rule, and a live view where each stone counts down before it sinks |
| The etching board *(real time)* | The left–right knob, and the dots to join in order | The up–down knob, and the cracks in the glass to avoid |
| The sorting office *(real time)* | Parcels on a belt: colour, stamp, weight | The sorting rules and the chute lever |
| The shadow theatre *(real time)* | Cut-out plates to turn a quarter turn at a time | The shadow they cast together, live, and the outline to fill |
| The twin keepers *(real time)* | The fox, and a castle of coloured doors and plates | The owl, same castle: each player moves their own keeper |
| Firefly night *(real time)* | A dark meadow to tap, and the colours the jar needs | The fireflies glowing, live, and their colours |
| Twin lever panels *(real time)* | Half the levers, which lamps must glow, the wiring of the partner's levers, a key | The other half of the levers, the wiring of the solver's levers, the second key |
| The hot-air balloon *(real time)* | The countryside from above, and the vent (down one layer) | The wind chart (each layer of air blows another way, turning with height) and the burner (up one layer): ride the winds over the cottage and down into the field |
| The sphinx's riddles | A shelf of objects to tap | The riddles (in both languages); every answer is on the shelf |
| The dawn chorus | Birds singing in the garden (only this phone plays them) and a logbook of names | The field guide: each bird's song drawn as a sonogram (rising/falling whistles, high/low notes, trills, chips) |
| The rowing boat *(real time)* | The left oar, and the order of the buoy gates | The right oar, and the sandbanks hidden under the water. Pull together to go straight, alone to turn |
| The model railway *(real time)* | What each train carries (its colour), and some of the switches | Which colour each station takes, and the other switches; both see the trains roll |
| The secret knock *(real time)* | The door, to knock on (any speed, the rhythm must be right) | The rhythm, drawn and playable, and each try drawn under it with the wrong gaps in red |
| The observatory | A telescope: a small round patch of sky to drag around (upside down on hard rooms) | The star chart with named patterns and the comet circled; the decoy galaxies look just like it |
| The ping-pong table *(real time)* | One end of the table, lit only near the bat | The other end. Keep a rally going; whoever hits sees where the ball will land and calls it out |
| The paint shop *(real time)* | Paint pots and a bowl, in a cellar too dark to see colours | The colour to match and, live, the colour of the bowl. Only proportions count |
| The metal detector *(real time)* | The beach: drag the detector, dig | The headphones: a signal meter and beeps, high for coins, low for junk |
| The catapult *(real time)* | The catapult behind a wall: aim, power, fire | The field from the tower: haystacks, the chicken coop, cows, the wind and every landing |
| The tightrope *(real time)* | The windsocks (which way each gust blows) and a crouch button | The storm clouds (which gusts are big) and the acrobat's lean |

Difficulty rises through the house (bigger mazes, longer codes, more rules, turned charts…).

## Running it

It's a static site: plain HTML, CSS and JavaScript modules, no build step. Two small
libraries are vendored in `js/vendor/` (QR code drawing and reading, see its README).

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

Also checks the WebRTC offer/answer packing used by the QR codes. Generates hundreds of puzzles of every type and level and checks that each one is
solvable, that puzzles that must have a unique answer do (lever panels, split clues, twin pans), that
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

Then add it to `js/puzzles/index.js`.

Every puzzle receives `ctx.link` (`send(data)`, `on(fn)`, `connected()`, `onStatus(fn)`).
Real-time puzzles set `realtime: true` (they show their own "reconnect" notice) and use it to stream state between
the phones (let one phone, usually the solver's, run the simulation). If your change alters generation, bump `VERSION`
in `js/game.js`.
