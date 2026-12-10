// The sphinx's riddles: the guide reads riddles out loud; the solver has a
// shelf of objects and taps the answers. The riddles are written in both
// languages and picked at display time, so the house itself is just a list of
// object numbers.
import { h, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';
import { sendTo, listen } from './live.js';

// [emoji, English riddle, French riddle]. No two riddles fit the same object.
export const ITEMS = [
  ['⏰', 'I have a face and two hands, and every morning I shout until you get up.', 'J\'ai un cadran et deux aiguilles, et chaque matin je sonne jusqu\'à ce que tu te lèves.'],
  ['🕯️', 'The longer I stand, the shorter I grow.', 'Plus je reste debout, plus je rapetisse.'],
  ['🔑', 'I have teeth but I never bite, and I open doors without hands.', 'J\'ai des dents mais je ne mords jamais, et j\'ouvre les portes sans les mains.'],
  ['🥚', 'You have to break me before you can use me.', 'Il faut me casser avant de pouvoir se servir de moi.'],
  ['🧽', 'I am full of holes, and yet I hold water.', 'Je suis plein de trous, et pourtant je retiens l\'eau.'],
  ['☂️', 'I open when the sky cries and close when it smiles.', 'Je m\'ouvre quand le ciel pleure et je me ferme quand il sourit.'],
  ['🪞', 'I copy everything you do, but I never say a word.', 'Je refais tous tes gestes, sans jamais dire un mot.'],
  ['🧦', 'We come in pairs, but one of us always gets lost in the wash.', 'On va par deux, mais l\'une de nous se perd toujours dans la machine à laver.'],
  ['📖', 'I have a spine but no bones, and leaves but no branches.', 'J\'ai un dos mais pas d\'os, et des feuilles mais pas de branches.'],
  ['🍞', 'I rise in the oven, and you slice me for breakfast.', 'Je lève avant de cuire, et on me tranche au petit-déjeuner.'],
  ['🎈', 'Fill me with air and I float away; prick me and I\'m gone with a bang.', 'Rempli d\'air je m\'envole ; une piqûre et je disparais dans un grand boum.'],
  ['🧊', 'I am made of water, but if you put me in water I disappear.', 'Je suis fait d\'eau, mais si tu me mets dans l\'eau je disparais.'],
  ['🪜', 'You climb me but I\'m not a tree; I lean on walls and never get tired.', 'On me grimpe mais je ne suis pas un arbre ; je m\'appuie aux murs sans jamais me fatiguer.'],
  ['🧭', 'I have a needle but I never sew, and I always know where north is.', 'J\'ai une aiguille mais je ne couds jamais, et je sais toujours où est le nord.'],
  ['🌙', 'I change shape every night, and yet I stay the same.', 'Chaque nuit je change de forme, et pourtant je reste le même.'],
  ['🐌', 'I carry my house on my back and leave a shiny trail behind me.', 'Je porte ma maison sur mon dos et je laisse une trace brillante derrière moi.'],
  ['🌈', 'I appear after the rain, with seven colours and no paintbrush.', 'J\'apparais après la pluie, avec sept couleurs et sans pinceau.'],
  ['✉️', 'I travel all around the world, but I need a stamp to set off.', 'Je fais le tour du monde, mais il me faut un timbre pour partir.'],
  ['🪁', 'I need the wind to dance in the sky, and a long tail helps me.', 'Il me faut du vent pour danser dans le ciel, et une longue queue m\'aide.'],
  ['🍉', 'Green outside, red inside, and full of little black seeds.', 'Vert dehors, rouge dedans, et plein de petits pépins noirs.'],
  ['🧲', 'I have no hands, but I can pull a nail across the table.', 'Je n\'ai pas de mains, mais je peux attirer un clou sur la table.'],
  ['✂️', 'I have two blades but I\'m not a knife; I cut by closing my mouth.', 'J\'ai deux lames mais je ne suis pas un couteau ; je coupe en fermant la bouche.'],
  ['🎲', 'I have six faces but no head, and I\'m covered in dots.', 'J\'ai six faces mais pas de tête, et je suis couvert de points.'],
  ['🐝', 'I make something sweet, and I sting if you bother me.', 'Je fabrique quelque chose de sucré, et je pique si on m\'embête.'],
  ['🦉', 'I stay awake all night, and I can turn my head almost all the way round.', 'Je veille toute la nuit, et je peux tourner la tête presque complètement.'],
  ['🐘', 'They say I never forget, and I drink with my nose.', 'On dit que je n\'oublie jamais, et je bois avec mon nez.'],
  ['🧩', 'I\'m one piece among many, and I only make sense next to my neighbours.', 'Je ne suis qu\'une pièce parmi tant d\'autres, et je n\'ai de sens qu\'à côté de mes voisines.'],
  ['🎹', 'I have lots of keys, but I can\'t open a single lock.', 'J\'ai des touches noires et blanches, et je chante quand on m\'effleure.'],
  ['🍄', 'I wear a hat but have no head, and I pop up in the woods after the rain.', 'Je porte un chapeau mais je n\'ai pas de tête, et je pousse dans les bois après la pluie.'],
  ['🌻', 'I turn my face to follow the sun all day long.', 'Je tourne mon visage pour suivre le soleil toute la journée.'],
  ['🧸', 'I\'m a bear with soft fur, but I\'d never hurt anyone; I sleep in your bed.', 'Je suis un ours tout doux qui ne ferait de mal à personne ; je dors dans ton lit.'],
  ['⚓', 'Throw me into the water and the ship stays put.', 'Jette-moi à l\'eau et le bateau ne bouge plus.'],
  ['🧵', 'Long and thin, I follow the needle wherever it goes.', 'Long et fin, je suis l\'aiguille partout où elle va.'],
  ['🎩', 'Magicians pull rabbits out of me.', 'Les magiciens sortent des lapins de moi.'],
  ['🐙', 'I have eight arms, and I squirt ink when I\'m scared.', 'J\'ai huit bras, et je crache de l\'encre quand j\'ai peur.'],
  ['🔔', 'I have a tongue but I never speak; you can hear me ring from far away.', 'J\'ai un battant mais je ne me bats jamais ; on m\'entend sonner de loin.'],
  ['🎁', 'I\'m wrapped up and tied with a ribbon, and nobody knows what I hide until the party.', 'On m\'emballe et on me noue d\'un ruban, et personne ne sait ce que je cache avant la fête.'],
  ['🪶', 'Birds wear me, and long ago people dipped me in ink to write.', 'Les oiseaux me portent, et autrefois on me trempait dans l\'encre pour écrire.'],
  ['🫖', 'I have a spout and a lid, and I\'m always ready for a cup with friends.', 'J\'ai un bec et un couvercle, et je suis toujours prête pour une tasse entre amis.'],
  ['🥕', 'Rabbits love me, and snowmen wear me as a nose.', 'Les lapins m\'adorent, et les bonshommes de neige me portent en guise de nez.'],
];

const T = {
  en: {
    solver: (n) => `The sphinx guards this room. Your partner has its ${n} riddles; the answers are all on your shelf. Tap them, in any order. A wrong guess costs a mistake.`,
    guide: (n) => `The sphinx has left you ${n} riddles. Read them to your partner and work out the answers together: they are all on their shelf, among other things.`,
    found: (k, n) => `Riddles answered: ${k} / ${n}`,
    yes: 'The sphinx nods.',
    nope: 'The sphinx frowns. That answers none of its riddles.',
    title: 'The sphinx\'s riddles',
    shelf: 'The shelf',
    note: 'Read the riddles out loud: your partner only has the objects, not the words.',
    solved: 'answered',
  },
  fr: {
    solver: (n) => `Le sphinx garde cette salle. Ton partenaire a ses ${n} énigmes ; les réponses sont toutes sur ton étagère. Touche-les, dans n'importe quel ordre. Une mauvaise réponse coûte une vie.`,
    guide: (n) => `Le sphinx t'a laissé ${n} énigmes. Lis-les à ton partenaire et trouvez les réponses ensemble : elles sont toutes sur son étagère, parmi d'autres objets.`,
    found: (k, n) => `Énigmes résolues : ${k} / ${n}`,
    yes: 'Le sphinx hoche la tête.',
    nope: 'Le sphinx fronce les sourcils. Cela ne répond à aucune de ses énigmes.',
    title: 'Les énigmes du sphinx',
    shelf: 'L\'étagère',
    note: 'Lis les énigmes à voix haute : ton partenaire n\'a que les objets, pas les mots.',
    solved: 'résolue',
  },
};

const LEVELS = [{ n: 3, cols: 3, rows: 3 }, { n: 4, cols: 4, rows: 3 }, { n: 5, cols: 4, rows: 4 }];

function generate(rng, level) {
  const cfg = LEVELS[level];
  const shelf = rng.sample(range(ITEMS.length), cfg.cols * cfg.rows);
  const riddles = rng.sample(shelf, cfg.n);
  return { cols: cfg.cols, shelf, riddles };
}

const answer = (d) => [...d.riddles];
const check = (d, items) => items.length === d.riddles.length && d.riddles.every((i) => items.includes(i));
const riddleText = (i) => tr({ en: ITEMS[i][1], fr: ITEMS[i][2] });

export default {
  id: 'riddles',
  name: 'The sphinx\'s riddles',
  flavor: [
    { en: ['The Sphinx\'s Library', 'A stone sphinx lies across the doorway. Its eyes follow you around the room.'],
      fr: ['La Bibliothèque du sphinx', 'Un sphinx de pierre est couché en travers de la porte. Ses yeux te suivent dans la pièce.'] },
    { en: ['The Puzzle Parlour', 'Above the fireplace, a carved sphinx smiles, and an old shelf is crowded with odds and ends.'],
      fr: ['Le Salon des énigmes', 'Au-dessus de la cheminée, un sphinx sculpté sourit, et une vieille étagère déborde de bric-à-brac.'] },
    { en: ['The Desert Room', 'Sand on the floor, a painted sky, and a sphinx who will only let clever visitors through.'],
      fr: ['La Salle du désert', 'Du sable par terre, un ciel peint, et un sphinx qui ne laisse passer que les visiteurs malins.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Answers: ${d.riddles.map((i) => ITEMS[i][0]).join(' ')}`,
  check,
  solverHint: (d) => tr(T).solver(d.riddles.length),
  guideHint: (d) => tr(T).guide(d.riddles.length),

  renderSolver(d, ctx) {
    const L = tr(T);
    let found = [];
    let calm = 0;
    let done = false;
    const count = h('p', { class: 'rd-count' });
    const status = h('p', { class: 'rd-status' });
    const paint = () => {
      tiles.forEach((el, k) => el.classList.toggle('found', found.includes(d.shelf[k])));
      count.textContent = L.found(found.length, d.riddles.length);
      sendTo(ctx, { found });
    };
    const tap = (k) => {
      audio.unlock();
      const item = d.shelf[k];
      if (done || found.includes(item) || Date.now() < calm) return;
      if (d.riddles.includes(item)) {
        found = [...found, item];
        audio.chime(620 + found.length * 90);
        status.textContent = L.yes;
        if (check(d, found)) {
          done = true;
          setTimeout(() => ctx.solve(), 900);
        }
      } else {
        audio.fail();
        shake(tiles[k]);
        ctx.mistake();
        status.textContent = L.nope;
        calm = Date.now() + 1500;
      }
      paint();
    };
    const tiles = d.shelf.map((item, k) => h('button', { class: 'rd-tile', onclick: () => tap(k) }, ITEMS[item][0]));
    listen(ctx, (m) => { if (m.sync) sendTo(ctx, { found }); });
    paint();
    return h('div', { class: 'puzzle riddles' }, count,
      h('div', { class: 'rd-shelf' }, h('div', { class: 'rd-title' }, L.shelf),
        h('div', { class: 'rd-grid', style: { gridTemplateColumns: `repeat(${d.cols}, 1fr)` } }, tiles)),
      status);
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const items = d.riddles.map((i, k) => h('li', {}, h('span', { class: 'rd-n' }, `${k + 1}.`), h('span', {}, riddleText(i))));
    // Riddles answered on the solver's phone get ticked off here.
    listen(ctx, (m) => {
      if (!m.found) return;
      d.riddles.forEach((i, k) => items[k].classList.toggle('solved', m.found.includes(i)));
    });
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    return h('div', { class: 'puzzle riddles' },
      note(h('h3', {}, L.title), h('ol', { class: 'rd-list' }, items)),
      h('p', { class: 'small center' }, L.note));
  },
};
