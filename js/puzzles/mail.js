// The sorting office (real time, connected phones only): parcels roll along
// a conveyor belt and drop into one of three chutes. The solver sees each
// parcel's colour, stamp and weight; the guide has the sorting rules and the
// lever that picks the chute, and must set it before the parcel reaches the
// end of the belt. The solver's phone runs the belt.
import { h, shake } from '../ui.js';
import { note } from '../widgets.js';
import { shapeSvg } from '../art.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr, colorName, shapeName } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const COLORS = ['red', 'blue', 'green', 'yellow'];
const STAMPS = ['star', 'heart', 'circle', 'square'];
const CHUTES = ['A', 'B', 'C'];

const T = {
  en: {
    pred: {
      color: (a) => `is ${colorName(a.v)}`,
      shape: (a) => `has a ${shapeName(a.v)} stamp`,
      even: () => 'weighs an even number of kilos',
      odd: () => 'weighs an odd number of kilos',
      gt: (a) => `weighs more than ${a.v} kg`,
      lt: (a) => `weighs less than ${a.v} kg`,
      notColor: (a) => `is not ${colorName(a.v)}`,
      notShape: (a) => `doesn't have a ${shapeName(a.v)} stamp`,
      and: (x, y) => `${x} and ${y}`,
    },
    rule: (p, c) => `A parcel that ${p} → chute ${c}`,
    otherwise: (c) => `Anything else → chute ${c}`,
    rules: 'Sorting rules',
    rulesNote: 'Read the rules from the top: the first one that fits the parcel decides.',
    solver: (n) => `Parcels roll along the belt. You see their colour, stamp and weight; your partner has the sorting rules and the lever that picks the chute. Sort ${n} parcels correctly!`,
    guide: (n) => `You have the sorting rules and the lever that picks the chute; your partner sees the parcels (colour, stamp, weight). Set the lever before each parcel reaches the end of the belt. Sort ${n} parcels correctly!`,
    start: '▶ Start the belt',
    restart: '▶ Restart the belt',
    lever: 'The chute lever',
    leverYours: 'The chute lever (yours: tap a chute)',
    leverTheirs: 'The chute lever (your partner moves it)',
    next: 'Next',
    kg: (w) => `${w} kg`,
    count: (n, goal) => `Sorted: ${n} / ${goal}`,
    ok: 'Well sorted!',
    wrong: (c) => `Wrong chute! That one belonged in chute ${c}. The belt stops.`,
    done: 'All the parcels are sorted!',
    ready: 'The belt is stopped. Start it when you\'re both ready.',
    plain: 'From the lever you can\'t make out the parcels: ask!',
  },
  fr: {
    pred: {
      color: (a) => `est ${colorName(a.v)}`,
      shape: (a) => `porte un timbre ${shapeName(a.v)}`,
      even: () => 'pèse un nombre pair de kilos',
      odd: () => 'pèse un nombre impair de kilos',
      gt: (a) => `pèse plus de ${a.v} kg`,
      lt: (a) => `pèse moins de ${a.v} kg`,
      notColor: (a) => `n'est pas ${colorName(a.v)}`,
      notShape: (a) => `ne porte pas de timbre ${shapeName(a.v)}`,
      and: (x, y) => `${x} et ${y}`,
    },
    rule: (p, c) => `Un colis qui ${p} → goulotte ${c}`,
    otherwise: (c) => `Tout le reste → goulotte ${c}`,
    rules: 'Règles de tri',
    rulesNote: 'Lis les règles dans l\'ordre : la première qui correspond au colis décide.',
    solver: (n) => `Des colis avancent sur le tapis. Tu vois leur couleur, leur timbre et leur poids ; ton partenaire a les règles de tri et le levier qui choisit la goulotte. Triez ${n} colis sans erreur !`,
    guide: (n) => `Tu as les règles de tri et le levier qui choisit la goulotte ; ton partenaire voit les colis (couleur, timbre, poids). Règle le levier avant que chaque colis n'arrive au bout du tapis. Triez ${n} colis sans erreur !`,
    start: '▶ Démarrer le tapis',
    restart: '▶ Redémarrer le tapis',
    lever: 'Le levier des goulottes',
    leverYours: 'Le levier des goulottes (le tien : touche une goulotte)',
    leverTheirs: 'Le levier des goulottes (ton partenaire le bouge)',
    next: 'Suivant',
    kg: (w) => `${w} kg`,
    count: (n, goal) => `Triés : ${n} / ${goal}`,
    ok: 'Bien trié !',
    wrong: (c) => `Mauvaise goulotte ! Celui-là allait dans la goulotte ${c}. Le tapis s'arrête.`,
    done: 'Tous les colis sont triés !',
    ready: 'Le tapis est arrêté. Démarrez-le quand vous êtes prêts tous les deux.',
    plain: 'Depuis le levier, tu ne distingues pas les colis : demande !',
  },
};

function holds(cond, p) {
  switch (cond.k) {
    case 'color': return p.c === cond.v;
    case 'shape': return p.s === cond.v;
    case 'even': return p.w % 2 === 0;
    case 'odd': return p.w % 2 === 1;
    case 'gt': return p.w > cond.v;
    case 'lt': return p.w < cond.v;
    case 'notColor': return p.c !== cond.v;
    case 'notShape': return p.s !== cond.v;
    case 'and': return holds(cond.a, p) && holds(cond.b, p);
    default: return false;
  }
}

/** Which rule sorts this parcel (rules.length = "anything else"). */
export const ruleFor = (d, p) => {
  const i = d.rules.findIndex((r) => holds(r.cond, p));
  return i < 0 ? d.rules.length : i;
};

export const chuteFor = (d, p) => {
  const i = ruleFor(d, p);
  return i < d.rules.length ? d.rules[i].chute : d.otherwise;
};

function atom(rng, kinds) {
  const k = rng.pick(kinds);
  if (k === 'color' || k === 'notColor') return { k, v: rng.pick(COLORS) };
  if (k === 'shape' || k === 'notShape') return { k, v: rng.pick(STAMPS) };
  if (k === 'gt') return { k, v: rng.int(4, 6) };
  if (k === 'lt') return { k, v: rng.int(3, 5) };
  return { k };
}

function generate(rng, level) {
  const goal = [5, 6, 8][level];
  const nRules = [2, 3, 3][level];
  const travel = [11000, 9000, 7500][level];
  const looks = ['color', 'shape'];
  const weights = ['even', 'odd', 'gt', 'lt'];
  for (;;) {
    const rules = range(nRules).map((i) => {
      let cond;
      if (level === 2 && i < 2) {
        cond = rng.chance(0.5)
          ? { k: 'and', a: atom(rng, looks), b: atom(rng, weights) }
          : { k: 'and', a: atom(rng, ['notColor', 'notShape']), b: atom(rng, rng.chance(0.5) ? looks : weights) };
      } else cond = atom(rng, i % 2 ? weights : looks);
      return { cond, chute: rng.pick(CHUTES) };
    });
    const d = { goal, travel, rules, otherwise: rng.pick(CHUTES), parcels: [] };
    if (new Set([...rules.map((r) => r.chute), d.otherwise]).size < 3) continue;
    d.parcels = range(goal + 12).map(() => ({ c: rng.pick(COLORS), s: rng.pick(STAMPS), w: rng.int(1, 9) }));
    const first = d.parcels.slice(0, goal);
    // Every rule (and "anything else") must be needed among the first parcels.
    const used = new Set(first.map((p) => ruleFor(d, p)));
    if (used.size < nRules + 1) continue;
    const chutes = first.map((p) => chuteFor(d, p));
    if (chutes.some((c, i) => i >= 2 && c === chutes[i - 1] && c === chutes[i - 2])) continue;
    return d;
  }
}

const answer = (d) => d.parcels.slice(0, d.goal).map((p) => chuteFor(d, p));
const check = (d, chutes) => d.parcels.slice(0, d.goal).every((p, i) => chutes[i] === chuteFor(d, p));

function ruleText(cond) {
  const P = tr(T).pred;
  return cond.k === 'and' ? P.and(ruleText(cond.a), ruleText(cond.b)) : P[cond.k](cond);
}

function parcelEl(d, i, faces, L) {
  const p = d.parcels[i % d.parcels.length];
  if (!faces) return h('div', { class: 'parcel plain' }, '📦');
  return h('div', { class: `parcel c-${p.c}` }, shapeSvg(p.s, 'white', { size: 22 }), h('b', {}, L.kg(p.w)));
}

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  const st = { idx: 0, count: 0, chute: 'B', running: false };
  let done = false;
  let timer = null;
  let started = 0; // when the current parcel started rolling (solver's clock)

  const lane = h('div', { class: 'belt-lane' });
  const belt = h('div', { class: 'belt' }, lane);
  const nextBox = h('div', { class: 'belt-next' });
  const chuteBtns = CHUTES.map((c) => h(owner ? 'div' : 'button', {
    class: 'chute',
    onclick: owner ? null : () => {
      if (done) return;
      audio.unlock();
      audio.click();
      st.chute = c;
      paintChutes();
      sendTo(ctx, { chute: c });
    },
  }, c));
  const paintChutes = () => chuteBtns.forEach((b, i) => b.classList.toggle('on', CHUTES[i] === st.chute));
  const count = h('p', { class: 'mail-count' });
  const status = h('p', { class: 'mail-status' });
  const startBtn = h('button', { class: 'btn primary', onclick: () => {
    audio.unlock();
    if (owner) startBelt();
    else sendTo(ctx, { req: 'start' });
  } }, L.start);

  const roll = (left) => {
    lane.replaceChildren();
    if (!st.running) return;
    const el = parcelEl(d, st.idx, owner, L);
    lane.append(el);
    const from = 1 - left / d.travel;
    el.style.left = `calc(${(from * 100).toFixed(2)}% - ${from * 52}px)`;
    void el.offsetWidth;
    el.style.transition = `left ${left}ms linear`;
    el.style.left = 'calc(100% - 52px)';
  };
  const paint = (left = d.travel) => {
    count.textContent = L.count(st.count, d.goal);
    paintChutes();
    startBtn.hidden = st.running || done;
    startBtn.textContent = st.idx ? L.restart : L.start;
    if (owner) nextBox.replaceChildren(h('small', {}, L.next), parcelEl(d, st.idx + (st.running ? 1 : 0), true, L));
    if (!st.running && !done && !status.dataset.hold) status.textContent = L.ready;
    roll(left);
  };
  const say = (msg) => {
    status.textContent = msg;
    status.dataset.hold = '1';
    clearTimeout(say.t);
    say.t = setTimeout(() => { delete status.dataset.hold; }, 2500);
  };
  const outcome = (ev, right) => {
    if (ev === 'ok') {
      audio.chime(660);
      say(L.ok);
    } else if (ev === 'wrong') {
      audio.fail();
      shake(belt);
      say(L.wrong(right));
    } else if (ev === 'win') {
      audio.success();
      say(L.done);
    }
  };

  // ---- the belt, run by the solver's phone ----
  const broadcast = (extra = {}) => {
    const left = st.running ? Math.max(0, d.travel - (performance.now() - started)) : null;
    sendTo(ctx, { st: { ...st }, left, ...extra });
  };
  function startBelt() {
    if (st.running || done || !(ctx.link && ctx.link.connected())) return;
    st.running = true;
    started = performance.now();
    clearTimeout(timer);
    timer = setTimeout(arrive, d.travel);
    paint();
    broadcast();
  }
  function arrive() {
    const right = chuteFor(d, d.parcels[st.idx % d.parcels.length]);
    const ok = st.chute === right;
    st.idx++;
    let ev = 'ok';
    if (ok) st.count++;
    else {
      ev = 'wrong';
      st.running = false;
      ctx.mistake();
    }
    if (st.count >= d.goal) {
      ev = 'win';
      done = true;
      st.running = false;
      setTimeout(() => ctx.solve(), 1200);
    }
    if (st.running) {
      started = performance.now();
      timer = setTimeout(arrive, d.travel);
    }
    outcome(ev, right);
    paint();
    broadcast({ ev, right });
  }
  const stop = () => {
    if (!owner || !st.running) return;
    clearTimeout(timer);
    st.running = false;
    paint();
  };
  ctx.onCleanup(() => clearTimeout(timer));
  if (ctx.link) ctx.onCleanup(ctx.link.onStatus(() => { if (!ctx.link.connected()) stop(); }));

  listen(ctx, (m) => {
    if (owner) {
      if (m.chute) {
        st.chute = m.chute;
        paintChutes();
        broadcast();
      }
      if (m.req === 'start') startBelt();
      if (m.sync) broadcast();
      return;
    }
    if (!m.st) return;
    Object.assign(st, m.st);
    if (m.ev === 'win') done = true;
    outcome(m.ev, m.right);
    paint(m.left ?? d.travel);
  });
  const hello = () => (owner ? broadcast() : sendTo(ctx, { sync: 1 }));
  const offline = needsLink(ctx, hello);
  setTimeout(hello, 0);
  paint();

  const rules = !owner && note(h('h3', {}, L.rules),
    h('ol', { class: 'mail-rules' }, d.rules.map((r) => h('li', {}, L.rule(ruleText(r.cond), r.chute))),
      h('li', { class: 'otherwise' }, L.otherwise(d.otherwise))),
    h('p', { class: 'small' }, L.rulesNote));
  return h('div', { class: 'puzzle mail' }, offline, count,
    h('div', { class: 'belt-row' }, owner ? nextBox : null, belt),
    h('p', { class: 'small center' }, owner ? L.leverTheirs : L.leverYours),
    h('div', { class: `chutes${owner ? ' theirs' : ''}` }, chuteBtns),
    status, startBtn, !owner && h('p', { class: 'small center' }, L.plain), rules);
}

export default {
  id: 'mail',
  name: 'The sorting office',
  realtime: true,
  flavor: [
    { en: ['The Post Room', 'A rattling belt, three brass chutes and a lever worn shiny. The parcels won\'t sort themselves.'],
      fr: ['La Salle du courrier', 'Un tapis qui cliquette, trois goulottes de laiton et un levier tout lustré. Les colis ne vont pas se trier tout seuls.'] },
    { en: ['The Railway Depot', 'Crates trundle out of the goods wagon on a conveyor, heading for three hatches.'],
      fr: ['Le Dépôt ferroviaire', 'Des caisses sortent du wagon de marchandises sur un tapis roulant, vers trois trappes.'] },
    { en: ['The Toy Factory', 'Wrapped presents roll past on the belt. Each one must go down the right chute before the big night.'],
      fr: ['La Fabrique de jouets', 'Des cadeaux emballés défilent sur le tapis. Chacun doit descendre par la bonne goulotte avant le grand soir.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Chutes, in order: ${answer(d).join(' ')}`,
  check,
  _ruleText: ruleText,
  solverHint: (d) => tr(T).solver(d.goal),
  guideHint: (d) => tr(T).guide(d.goal),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
