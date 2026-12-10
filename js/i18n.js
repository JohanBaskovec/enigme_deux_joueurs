// Languages. The interface language is chosen per phone; the generated house
// itself is language-neutral data, so two phones in different languages
// still share the same house. Every sentence is produced at render time.

export const LANGS = ['en', 'fr'];
const KEY = 'echo-house:lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (LANGS.includes(saved)) return saved;
  } catch { /* no storage (Node, private mode) */ }
  const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  return nav.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

let current = detect();

export const lang = () => current;

export function setLang(l) {
  if (!LANGS.includes(l)) return;
  current = l;
  try {
    localStorage.setItem(KEY, l);
  } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

/** Picks the current language's entry of { en, fr }. */
export const tr = (table) => table[current] || table.en;

const cap = (str) => str.charAt(0).toUpperCase() + str.slice(1);

// ---------- shared names ----------

const COLORS = {
  en: { red: 'red', orange: 'orange', yellow: 'yellow', green: 'green', blue: 'blue', purple: 'purple', pink: 'pink', white: 'white' },
  // [masculine, feminine]
  fr: {
    red: ['rouge', 'rouge'], orange: ['orange', 'orange'], yellow: ['jaune', 'jaune'], green: ['vert', 'verte'],
    blue: ['bleu', 'bleue'], purple: ['violet', 'violette'], pink: ['rose', 'rose'], white: ['blanc', 'blanche'],
  },
};

const SHAPES = {
  en: {
    circle: 'circle', square: 'square', triangle: 'triangle', star: 'star', heart: 'heart', diamond: 'diamond', moon: 'moon', cross: 'cross',
  },
  // [name, gender]
  fr: {
    circle: ['cercle', 'm'], square: ['carré', 'm'], triangle: ['triangle', 'm'], star: ['étoile', 'f'],
    heart: ['cœur', 'm'], diamond: ['losange', 'm'], moon: ['lune', 'f'], cross: ['croix', 'f'],
  },
};

/** Color adjective; in French agreed with a masculine/feminine noun. */
export function colorName(color, gender = 'm') {
  if (current === 'fr') return COLORS.fr[color][gender === 'f' ? 1 : 0];
  return COLORS.en[color];
}

export function shapeName(shape) {
  return current === 'fr' ? SHAPES.fr[shape][0] : SHAPES.en[shape];
}

export function shapeGender(shape) {
  return current === 'fr' ? SHAPES.fr[shape][1] : 'm';
}

/** "Purple Star" / "Étoile violette" */
export function signName({ shape, color }) {
  if (current === 'fr') return `${cap(shapeName(shape))} ${colorName(color, shapeGender(shape))}`;
  return `${cap(colorName(color))} ${cap(shapeName(shape))}`;
}

export const plural = (n, one, many) => (n > 1 ? many : one);

// ---------- interface strings ----------

const UI = {
  en: {
    title: 'Echo House',
    tagline: 'A cozy puzzle house for two. Two phones, two halves of every clue, one conversation.',
    continue: (code, room) => `Continue ${code} · room ${room}`,
    seeResults: (code) => `See results for ${code}`,
    newGame: 'New game',
    joinGame: 'Join a game',
    howToPlay: 'How to play',
    back: '← Back',
    leave: 'Leave',
    sizes: ['Short', 'Medium', 'Long'],
    durations: ['about 15 minutes', 'about 30 minutes', 'about 50 minutes'],
    rooms: (n) => `${n} rooms`,
    houseSize: 'House size',
    timeLimit: 'Time limit',
    timeNames: ['No limit', 'Relaxed', 'Standard', 'Tight'],
    timeDesc: (min) => (min ? `${min} minutes in all` : 'Take all the time you like'),
    limitLabel: (min) => (min ? `⏳ ${min} minutes for the whole house` : '⏳ No time limit'),
    tip3Timed: (min) => `⏳ You have ${min} minutes for the whole house. If time runs out, you can keep playing anyway.`,
    livesTitle: 'Mistakes allowed',
    livesDesc: (n) => (n == null ? 'Unlimited: a wrong answer only costs a short wait.'
      : n === 0 ? 'Not a single one: one wrong answer and you\'re out.'
        : `${n} wrong ${n === 1 ? 'answer' : 'answers'} allowed for the whole house, shared by both players.`),
    livesLabel: (n) => (n == null ? '❤️ Unlimited mistakes' : n === 0 ? '🖤 No mistakes allowed' : `❤️ ${n} ${n === 1 ? 'mistake' : 'mistakes'} allowed`),
    livesLeft: (n) => (n === 0 ? 'No mistakes left: one more and you\'re out' : `${n} ${n === 1 ? 'mistake' : 'mistakes'} still allowed`),
    livesOffLabel: 'Mistakes no longer count',
    tipLives: (n) => `❤️ ${n === 0 ? 'No mistakes allowed' : `${n} ${n === 1 ? 'mistake' : 'mistakes'} allowed`} for the whole house: a wrong answer, or a slip in a real-time room (a ghost, a crack in the glass, a wrong chute…). Bumping into walls is fine.`,
    livesOut: 'Out of lives!',
    livesOutText: 'One mistake too many… But this house is kind: you can keep exploring, and mistakes won\'t count any more.',
    keepPlayingLives: 'Keep playing anyway',
    endLives: (k, n) => (k === 0 ? 'Not a single mistake. Flawless!' : `${k} ${k === 1 ? 'mistake' : 'mistakes'} out of the ${n} allowed.`),
    endNoLives: 'You ran out of lives along the way, but you made it all the same.',
    timeLeft: 'Time left',
    timeUp: 'Time\'s up!',
    timeUpText: 'The lanterns flicker out… But this house is kind: you can keep exploring without the clock.',
    keepPlaying: 'Keep playing without the clock',
    endSpare: (t) => `You beat the clock with ${t} to spare!`,
    endLate: 'The clock ran out along the way, but you made it all the same.',
    roleMoon: 'Moon',
    roleSun: 'Sun',
    ready: 'Ready?',
    youAre: 'You are',
    partnerShouldBe: '. Your partner should be',
    tip1: '🙈 Keep your screens to yourselves: describe, don\'t show.',
    tip2: '🗣️ In each room one of you works the mechanism and the other holds the notes. You need each other.',
    tip3: '🍵 No timer, no game over. Take your time.',
    enter: 'Enter the house',
    roomOf: (i, n) => `Room ${i} of ${n}`,
    solverRole: '🔧 You work the mechanism',
    guideRole: '📜 You hold the notes',
    doorOpen: 'The door swings open!',
    sideDoor: 'You squeeze through a side door.',
    stepThrough: 'Step through →',
    stepOutside: 'Step outside →',
    menu: 'Menu',
    skipRoom: 'Skip this room',
    backToTitle: 'Back to title (progress is saved)',
    close: 'Close',
    language: 'Language',
    madeIt: 'You made it out!',
    endText: (n, mins) => `Together you got through all ${n} rooms of Echo House in about ${mins} minute${mins > 1 ? 's' : ''}.`,
    another: 'Every code builds a different house. Fancy another?',
    titleScreen: 'Title screen',
    // connected (local network) play
    createLinked: 'Create & connect the phones',
    createLinkedNow: 'Create it on both phones (connected)',
    pairTitle: 'Connect the phones',
    preparing: 'Getting ready…',
    pairHost1: 'Both phones on the **same Wi-Fi or hotspot**. On the other phone: **Join a game** → **Scan the other phone\'s code**, and point it at this code.',
    pairHost2: 'Then scan the code that appears on their screen.',
    scanReply: '📷 Scan their code',
    scanHint: 'Point the camera at the code on the other phone.',
    pairJoin: 'Now let the first phone scan this code.',
    noCamera: 'No camera here (or it isn\'t allowed). Paste the code as text instead.',
    useText: 'Can\'t scan? Use text instead',
    useTextHow: 'Copy this and send it to the other phone (by message, for example), or paste it in the other window.',
    copy: '📋 Copy',
    copied: '✓ Copied!',
    pasteInstead: 'Paste the code as text instead',
    pastePlaceholder: 'Paste the code here (it starts with EH1~)',
    useCode: 'Use this code',
    badQr: 'That isn\'t an Echo House connection code.',
    isReply: 'That\'s a reply code: scan it with the first phone.',
    notReply: 'Scan the reply shown on the other phone.',
    switchedJoin: 'That was their first code: this phone joins their game instead.',
    connecting: 'Connecting…',
    connectFail: 'The phones couldn\'t connect. Check that both are on the same Wi-Fi or hotspot (some public Wi-Fi blocks this), then try again.',
    tryAgain: 'Try again',
    cancel: 'Cancel',
    versionMismatch: 'The two phones are running different versions of the game. Reload the page on both.',
    linkOn: 'Connected to your partner',
    linkOff: 'Not connected: tap to reconnect',
    linkLost: 'Connection lost. Reconnect from the ⋯ menu (or tap ⚠️).',
    notConnected: 'The phones aren\'t connected: rooms won\'t follow each other until you reconnect them.',
    doorAlone: 'Your partner\'s phone will follow as soon as the phones are connected again.',
    sameNetwork: 'Both phones on the same Wi-Fi or hotspot. No internet needed.',
    reconnect: 'Reconnect the phones',
    reconnectShow: 'Show my code',
    reconnectScan: 'Scan my partner\'s code',
    reconnectText: 'One phone shows its code, the other scans it (then the first scans the reply).',
    doorLinked: 'Both phones move on together.',
    connectedLobby: '🔗 The phones are connected: rooms will follow each other on both phones.',
    enterTogether: 'Whoever taps **Enter the house** brings the other phone along.',
    skipLinked: 'Skipping moves both phones to the next room.',
    help: [
      'You each need a phone, and you should be able to hear each other (same couch, or on a call).',
      'Both phones on the **same Wi-Fi or hotspot** (no internet needed). One of you taps **New game**, the other **Join a game**; each phone scans the other\'s QR code. One of you is the Moon, the other the Sun.',
      'Never look at each other\'s screen. Everything is solved by talking.',
      'In every room, one of you **works the mechanism** (keypad, levers, map…) and the other **holds the notes** (manual, chart, directions…). Roles swap every room.',
      'When a door opens, both phones move on to the next room together. Some rooms happen in real time, on both phones at once.',
      'Stuck? The ⋯ menu lets you skip a room. The time limit is optional (chosen when the game is created), and there is never a game over.',
    ],
    helpFoot: 'No account, no server: the phones talk to each other directly, and the game code alone builds the same house on both. Each phone can use its own language. Some rooms use sound.',
    gotIt: 'Got it',
    open: 'Open',
    solved: 'Solved!',
  },
  fr: {
    title: 'La Maison aux Échos',
    tagline: 'Une maison d\'énigmes douillette pour deux. Deux téléphones, deux moitiés de chaque indice, une seule conversation.',
    continue: (code, room) => `Reprendre ${code} · salle ${room}`,
    seeResults: (code) => `Voir le résultat de ${code}`,
    newGame: 'Nouvelle partie',
    joinGame: 'Rejoindre une partie',
    howToPlay: 'Comment jouer',
    back: '← Retour',
    leave: 'Quitter',
    sizes: ['Courte', 'Moyenne', 'Longue'],
    durations: ['environ 15 minutes', 'environ 30 minutes', 'environ 50 minutes'],
    rooms: (n) => `${n} salles`,
    houseSize: 'Taille de la maison',
    timeLimit: 'Temps limite',
    timeNames: ['Sans limite', 'Détendu', 'Normal', 'Serré'],
    timeDesc: (min) => (min ? `${min} minutes au total` : 'Prenez tout votre temps'),
    limitLabel: (min) => (min ? `⏳ ${min} minutes pour toute la maison` : '⏳ Pas de limite de temps'),
    tip3Timed: (min) => `⏳ Vous avez ${min} minutes pour toute la maison. Si le temps s'écoule, vous pourrez continuer quand même.`,
    livesTitle: 'Erreurs permises',
    livesDesc: (n) => (n == null ? 'Illimitées : une mauvaise réponse coûte juste une petite attente.'
      : n === 0 ? 'Aucune : une seule mauvaise réponse et c\'est perdu.'
        : `${n} ${n === 1 ? 'mauvaise réponse permise' : 'mauvaises réponses permises'} pour toute la maison, partagées entre les deux joueurs.`),
    livesLabel: (n) => (n == null ? '❤️ Erreurs illimitées' : n === 0 ? '🖤 Aucune erreur permise' : `❤️ ${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`),
    livesLeft: (n) => (n === 0 ? 'Plus d\'erreur permise : encore une et c\'est perdu' : `Encore ${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`),
    livesOffLabel: 'Les erreurs ne comptent plus',
    tipLives: (n) => `❤️ ${n === 0 ? 'Aucune erreur permise' : `${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`} pour toute la maison : une mauvaise réponse, ou une maladresse dans une salle en temps réel (un fantôme, une fêlure, une mauvaise goulotte…). Se cogner aux murs ne compte pas.`,
    livesOut: 'Plus de vies !',
    livesOutText: 'Une erreur de trop… Mais cette maison est gentille : vous pouvez continuer à explorer, et les erreurs ne compteront plus.',
    keepPlayingLives: 'Continuer quand même',
    endLives: (k, n) => (k === 0 ? 'Pas une seule erreur. Parfait !' : `${k} ${k === 1 ? 'erreur' : 'erreurs'} sur les ${n} permises.`),
    endNoLives: 'Vous avez épuisé vos vies en route, mais vous y êtes arrivés quand même.',
    timeLeft: 'Temps restant',
    timeUp: 'Temps écoulé !',
    timeUpText: 'Les lanternes vacillent et s\'éteignent… Mais cette maison est gentille : vous pouvez continuer à explorer sans chrono.',
    keepPlaying: 'Continuer sans chrono',
    endSpare: (t) => `Vous avez battu la montre avec ${t} d'avance !`,
    endLate: 'Le temps s\'est écoulé en route, mais vous y êtes arrivés quand même.',
    roleMoon: 'Lune',
    roleSun: 'Soleil',
    ready: 'Prêts ?',
    youAre: 'Tu es',
    partnerShouldBe: '. Ton partenaire doit être',
    tip1: '🙈 Gardez vos écrans pour vous : décrivez, ne montrez pas.',
    tip2: '🗣️ Dans chaque salle, l\'un manipule le mécanisme et l\'autre a les notes. Vous avez besoin l\'un de l\'autre.',
    tip3: '🍵 Pas de chrono, pas de game over. Prenez votre temps.',
    enter: 'Entrer dans la maison',
    roomOf: (i, n) => `Salle ${i} sur ${n}`,
    solverRole: '🔧 Tu manipules le mécanisme',
    guideRole: '📜 Tu as les notes',
    doorOpen: 'La porte s\'ouvre !',
    sideDoor: 'Tu te faufiles par une porte dérobée.',
    stepThrough: 'Passer la porte →',
    stepOutside: 'Sortir →',
    menu: 'Menu',
    skipRoom: 'Passer cette salle',
    backToTitle: 'Retour au titre (la partie est sauvegardée)',
    close: 'Fermer',
    language: 'Langue',
    madeIt: 'Vous êtes sortis !',
    endText: (n, mins) => `Ensemble, vous avez traversé les ${n} salles de la Maison aux Échos en ${mins} minute${mins > 1 ? 's' : ''} environ.`,
    another: 'Chaque code construit une maison différente. On en refait une ?',
    titleScreen: 'Écran titre',
    // connected (local network) play
    createLinked: 'Créer et connecter les téléphones',
    createLinkedNow: 'La créer sur les deux téléphones (connectés)',
    pairTitle: 'Connecter les téléphones',
    preparing: 'Préparation…',
    pairHost1: 'Les deux téléphones sur le **même Wi-Fi ou partage de connexion**. Sur l\'autre téléphone : **Rejoindre une partie** → **Scanner le code de l\'autre téléphone**, et vise ce code.',
    pairHost2: 'Ensuite, scanne le code qui apparaît sur son écran.',
    scanReply: '📷 Scanner son code',
    scanHint: 'Vise le code affiché sur l\'autre téléphone.',
    pairJoin: 'Maintenant, laisse le premier téléphone scanner ce code.',
    noCamera: 'Pas de caméra ici (ou elle n\'est pas autorisée). Colle le code en texte à la place.',
    useText: 'Impossible de scanner ? Passe par le texte',
    useTextHow: 'Copie ceci et envoie-le à l\'autre téléphone (par message, par exemple), ou colle-le dans l\'autre fenêtre.',
    copy: '📋 Copier',
    copied: '✓ Copié !',
    pasteInstead: 'Coller le code en texte à la place',
    pastePlaceholder: 'Colle le code ici (il commence par EH1~)',
    useCode: 'Utiliser ce code',
    badQr: 'Ce n\'est pas un code de connexion de la Maison aux Échos.',
    isReply: 'C\'est un code de réponse : scanne-le avec le premier téléphone.',
    notReply: 'Scanne la réponse affichée sur l\'autre téléphone.',
    switchedJoin: 'C\'était son premier code : ce téléphone rejoint plutôt sa partie.',
    connecting: 'Connexion…',
    connectFail: 'Les téléphones n\'ont pas pu se connecter. Vérifiez qu\'ils sont sur le même Wi-Fi ou partage de connexion (certains Wi-Fi publics l\'empêchent), puis réessayez.',
    tryAgain: 'Réessayer',
    cancel: 'Annuler',
    versionMismatch: 'Les deux téléphones n\'ont pas la même version du jeu. Rechargez la page sur les deux.',
    linkOn: 'Connecté à ton partenaire',
    linkOff: 'Pas connecté : touche pour reconnecter',
    linkLost: 'Connexion perdue. Reconnectez depuis le menu ⋯ (ou touchez ⚠️).',
    notConnected: 'Les téléphones ne sont pas connectés : les salles ne s\'enchaînent plus tant que vous ne les reconnectez pas.',
    doorAlone: 'Le téléphone de ton partenaire suivra dès que les téléphones seront de nouveau connectés.',
    sameNetwork: 'Les deux téléphones sur le même Wi-Fi ou partage de connexion. Pas besoin d\'internet.',
    reconnect: 'Reconnecter les téléphones',
    reconnectShow: 'Afficher mon code',
    reconnectScan: 'Scanner le code de mon partenaire',
    reconnectText: 'Un téléphone affiche son code, l\'autre le scanne (puis le premier scanne la réponse).',
    doorLinked: 'Les deux téléphones passent ensemble.',
    connectedLobby: '🔗 Les téléphones sont connectés : les salles s\'enchaînent sur les deux téléphones.',
    enterTogether: 'Celui qui touche **Entrer dans la maison** emmène l\'autre téléphone avec lui.',
    skipLinked: 'Passer la salle emmène les deux téléphones dans la suivante.',
    help: [
      'Il vous faut chacun un téléphone, et vous devez pouvoir vous entendre (même canapé, ou en appel).',
      'Les deux téléphones sur le **même Wi-Fi ou partage de connexion** (pas besoin d\'internet). L\'un de vous touche **Nouvelle partie**, l\'autre **Rejoindre une partie** ; chaque téléphone scanne le QR code de l\'autre. L\'un est la Lune, l\'autre le Soleil.',
      'Ne regardez jamais l\'écran de l\'autre. Tout se résout en parlant.',
      'Dans chaque salle, l\'un de vous **manipule le mécanisme** (clavier, leviers, carte…) et l\'autre **a les notes** (manuel, carte du ciel, indications…). Les rôles s\'inversent à chaque salle.',
      'Quand une porte s\'ouvre, les deux téléphones passent ensemble à la salle suivante. Certaines salles se jouent en temps réel, sur les deux téléphones à la fois.',
      'Bloqués ? Le menu ⋯ permet de passer une salle. Le temps limite est facultatif (choisi à la création de la partie), et il n\'y a jamais de game over.',
    ],
    helpFoot: 'Pas de compte, pas de serveur : les téléphones se parlent directement, et le code de la partie suffit à construire la même maison sur les deux. Chaque téléphone peut avoir sa propre langue. Certaines salles utilisent le son.',
    gotIt: 'Compris',
    open: 'Ouvrir',
    solved: 'Résolu !',
  },
};

export function t(key, ...args) {
  const v = UI[current][key] ?? UI.en[key];
  return typeof v === 'function' ? v(...args) : v;
}
