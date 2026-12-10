// Twin lever panels (real time, connected phones only; takes lever wiring's
// place): each player has half of the levers and sees the partner's levers
// move live. The solver knows which lamps must glow and how the partner's
// levers are wired; the guide knows how the solver's levers are wired. The
// main switch needs both keys turned at once: each player holds theirs down.
// The solver's phone throws the switch.
import { h, shake } from '../ui.js';
import { note } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr, shapeName } from '../i18n.js';
import { LAMPS, independent, lampsFor } from './levers.js';
import { needsLink, sendTo, listen } from './live.js';

const T = {
  en: {
    lamp: (shape) => `${shape.charAt(0).toUpperCase()}${shape.slice(1)} lamp`,
    solver: 'You each have half of the levers. You know which lamps must glow and how your partner\'s levers are wired; your partner knows how yours are wired. Set the levers, then both hold your keys at the same time to throw the main switch.',
    guide: 'You each have half of the levers. You know how your partner\'s levers are wired; your partner knows which lamps must glow and how yours are wired. Set the levers, then both hold your keys at the same time to throw the main switch.',
    must: 'must glow',
    dark: 'stay dark',
    yourLevers: 'Your levers',
    theirLevers: 'Your partner\'s levers (live)',
    tap: 'Tap one of your levers to pull it down (tap again to push it back up).',
    key: '🔑 Hold your key',
    holding: '🔑 Holding…',
    partnerKey: 'Your partner is holding their key!',
    waitKey: 'Hold your key together with your partner to throw the switch.',
    wrong: 'Sparks fly… the lamps don\'t match. The switch needs to cool down.',
    right: 'Every lamp is right!',
    wiringTheirs: 'How your partner\'s levers are wired',
    lever: (i) => `Lever ${i}`,
    flips: '→ flips',
    note: 'All lamps start dark and pulling a lever flips its lamps; a lamp flipped twice is dark again. Your partner has the rest of the wiring.',
    lamps: 'The lamps (they light up when the switch is thrown)',
  },
  fr: {
    lamp: (shape) => `Lampe ${shape}`,
    solver: 'Vous avez chacun la moitié des leviers. Tu sais quelles lampes doivent briller et comment sont câblés les leviers de ton partenaire ; lui sait comment sont câblés les tiens. Réglez les leviers, puis tenez vos clés en même temps pour abaisser l\'interrupteur général.',
    guide: 'Vous avez chacun la moitié des leviers. Tu sais comment sont câblés les leviers de ton partenaire ; lui sait quelles lampes doivent briller et comment sont câblés les tiens. Réglez les leviers, puis tenez vos clés en même temps pour abaisser l\'interrupteur général.',
    must: 'doit briller',
    dark: 'éteinte',
    yourLevers: 'Tes leviers',
    theirLevers: 'Les leviers de ton partenaire (en direct)',
    tap: 'Touche un de tes leviers pour l\'abaisser (touche encore pour le relever).',
    key: '🔑 Tiens ta clé',
    holding: '🔑 Je tiens…',
    partnerKey: 'Ton partenaire tient sa clé !',
    waitKey: 'Tiens ta clé en même temps que ton partenaire pour abaisser l\'interrupteur.',
    wrong: 'Des étincelles… les lampes ne correspondent pas. L\'interrupteur doit refroidir.',
    right: 'Toutes les lampes sont bonnes !',
    wiringTheirs: 'Le câblage des leviers de ton partenaire',
    lever: (i) => `Levier ${i}`,
    flips: '→ inverse',
    note: 'Toutes les lampes sont éteintes au départ et tirer un levier inverse ses lampes ; une lampe inversée deux fois est de nouveau éteinte. Ton partenaire a le reste du câblage.',
    lamps: 'Les lampes (elles s\'allument quand l\'interrupteur est abaissé)',
  },
};

const popcount = (m) => m.toString(2).split('1').length - 1;

function generate(rng, level) {
  const n = [4, 6, 6][level];
  const [lo, hi] = level === 0 ? [1, 2] : [2, 3];
  const half = n / 2;
  const mineMask = (1 << half) - 1; // the solver's levers are the first half
  for (;;) {
    const wiring = range(n).map(() => rng.sample(range(n), rng.int(lo, hi)).reduce((m, l) => m | (1 << l), 0));
    if (!independent(wiring)) continue;
    const solution = rng.int(1, (1 << n) - 2);
    // Both players must pull at least one lever.
    if (popcount(solution) < 2 || !(solution & mineMask) || !(solution & ~mineMask)) continue;
    const d = { n, half, wiring, target: 0 };
    d.target = lampsFor(d, solution);
    if (d.target === 0) continue;
    return d;
  }
}

function answer(d) {
  for (let m = 0; m < 1 << d.n; m++) if (lampsFor(d, m) === d.target) return m;
  return -1;
}

const check = (d, mask) => lampsFor(d, mask) === d.target;

const lampName = (i) => tr(T).lamp(shapeName(LAMPS[i].shape));
const lampIcon = (i, size = 30) => shapeSvg(LAMPS[i].shape, LAMPS[i].color, { size });

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  const mine = owner ? range(d.half) : range(d.half).map((i) => i + d.half);
  const theirs = owner ? range(d.half).map((i) => i + d.half) : range(d.half);
  let mask = 0; // every lever, ours from our taps, theirs from their messages
  const keys = { s: false, g: false };
  let done = false;
  let cooling = 0;
  let holdTimer = null;

  const slots = range(d.n).map((i) => {
    const must = owner && ((d.target >> i) & 1);
    return h('div', { class: `lamp-slot${must ? ' must' : ''}` }, lampIcon(i, 34),
      owner ? h('small', {}, must ? L.must : L.dark) : null);
  });
  const lampRow = h('div', { class: 'lamp-row panels-lamps' }, slots);
  const flash = (lit) => {
    slots.forEach((el, i) => el.classList.toggle('lit', !!((lit >> i) & 1)));
    clearTimeout(flash.t);
    if (!done) flash.t = setTimeout(() => slots.forEach((el) => el.classList.remove('lit')), 3000);
  };
  const leverEl = (i, interactive) => {
    const b = h(interactive ? 'button' : 'div', { class: `lever${interactive ? '' : ' remote'}` },
      h('span', { class: 'lever-handle' }), h('small', {}, String(i + 1)));
    if (interactive) {
      b.addEventListener('click', () => {
        if (done) return;
        audio.unlock();
        audio.click();
        mask ^= 1 << i;
        paint();
        sendTo(ctx, { levers: mask & mineBits });
      });
    }
    return b;
  };
  const mineBits = mine.reduce((m, i) => m | (1 << i), 0);
  const levers = range(d.n).map((i) => leverEl(i, mine.includes(i)));
  const paint = () => levers.forEach((b, i) => b.classList.toggle('down', !!(mask & (1 << i))));
  const status = h('p', { class: 'panels-status' }, L.waitKey);
  const key = h('button', { class: 'btn primary panels-key' }, L.key);
  const paintKeys = () => {
    key.textContent = keys[me] ? L.holding : L.key;
    key.classList.toggle('held', keys[me]);
    const other = keys[owner ? 'g' : 's'];
    if (!done && Date.now() > cooling) status.textContent = other ? L.partnerKey : L.waitKey;
  };

  // ---- the switch, thrown by the solver's phone ----
  const broadcast = (extra = {}) => owner && sendTo(ctx, { keys: { ...keys }, ...extra });
  function maybeThrow() {
    clearTimeout(holdTimer);
    if (!owner || done || !keys.s || !keys.g || Date.now() < cooling) return;
    holdTimer = setTimeout(() => {
      if (!keys.s || !keys.g || done) return;
      const lit = lampsFor(d, mask);
      const ok = lit === d.target;
      result(lit, ok);
      broadcast({ ev: 'throw', lit, ok });
      if (ok) setTimeout(() => ctx.solve(), 1200);
      else ctx.mistake();
    }, 600);
  }
  function result(lit, ok) {
    if (ok) done = true;
    flash(lit);
    if (ok) {
      audio.success();
      status.textContent = L.right;
    } else {
      audio.fail();
      shake(lampRow);
      status.textContent = L.wrong;
      cooling = Date.now() + 3000;
      setTimeout(paintKeys, 3100);
    }
  }
  const setKey = (down) => {
    if (keys[me] === down) return;
    audio.unlock();
    keys[me] = down;
    paintKeys();
    if (owner) {
      broadcast();
      maybeThrow();
    } else sendTo(ctx, { key: down });
  };
  key.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { key.setPointerCapture(e.pointerId); } catch { /* no capture: pointerup still ends the hold */ }
    setKey(true);
  });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) key.addEventListener(ev, () => setKey(false));
  key.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) setKey(true); });
  key.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') setKey(false); });
  key.addEventListener('contextmenu', (e) => e.preventDefault());
  ctx.onCleanup(() => clearTimeout(holdTimer));

  listen(ctx, (m) => {
    if (m.levers != null) {
      mask = (mask & mineBits) | (m.levers & ~mineBits);
      paint();
    }
    if (owner) {
      if (m.key != null) {
        keys.g = m.key;
        paintKeys();
        broadcast();
        maybeThrow();
      }
      if (m.sync) {
        sendTo(ctx, { levers: mask & mineBits });
        broadcast();
      }
      return;
    }
    if (m.keys) {
      keys.s = m.keys.s;
      paintKeys();
    }
    if (m.ev === 'throw') result(m.lit, m.ok);
  });
  const hello = () => {
    sendTo(ctx, { levers: mask & mineBits });
    if (owner) broadcast();
    else sendTo(ctx, { sync: 1 });
  };
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);

  const wiring = note(h('h3', {}, L.wiringTheirs),
    h('div', { class: 'wiring' }, theirs.map((i) => h('div', { class: 'wire-row' },
      h('span', { class: 'wire-lever' }, L.lever(i + 1)),
      h('span', { class: 'wire-arrow' }, L.flips),
      h('span', { class: 'wire-lamps' }, range(d.n).filter((l) => (d.wiring[i] >> l) & 1)
        .map((l) => h('span', { class: 'wire-lamp' }, lampIcon(l, 22), lampName(l))))))),
    h('p', { class: 'small' }, L.note));
  return h('div', { class: 'puzzle levers panels' }, offline,
    h('p', { class: 'small center' }, L.lamps), lampRow,
    h('h3', {}, L.yourLevers), h('div', { class: 'lever-row' }, mine.map((i) => levers[i])),
    h('p', { class: 'small center' }, L.tap),
    h('h3', {}, L.theirLevers), h('div', { class: 'lever-row remote-row' }, theirs.map((i) => levers[i])),
    key, status, wiring);
}

export default {
  id: 'panels',
  name: 'Twin lever panels',
  realtime: true,
  replaces: 'levers',
  flavor: [
    { en: ['The Power Station', 'Two control desks face each other across the turbine hall. The main switch has two keyholes.'],
      fr: ['La Centrale', 'Deux pupitres se font face dans la salle des turbines. L\'interrupteur général a deux serrures.'] },
    { en: ['The Theatre', 'The lighting desk is split between the two wings of the stage. The trapdoor needs both keys.'],
      fr: ['Le Théâtre', 'La console d\'éclairage est coupée en deux, de chaque côté de la scène. La trappe demande les deux clés.'] },
    { en: ['The Lighthouse Keepers\' Room', 'Two keepers, two lever banks, one great lamp. Nothing moves unless both keys turn.'],
      fr: ['La Salle des gardiens', 'Deux gardiens, deux rangées de leviers, une grande lanterne. Rien ne bouge si les deux clés ne tournent pas.'] },
  ],
  generate,
  answer,
  answerText: (d) => { const m = answer(d); return `Pull levers ${range(d.n).filter((i) => m & (1 << i)).map((i) => i + 1).join(', ')} (levers 1–${d.half} are the solver's).`; },
  check,
  solverHint: () => tr(T).solver,
  guideHint: () => tr(T).guide,
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
