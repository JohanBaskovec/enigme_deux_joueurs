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
    howBig: 'How big should the house be?',
    sizes: ['Short', 'Medium', 'Long'],
    durations: ['about 15 minutes', 'about 30 minutes', 'about 50 minutes'],
    rooms: (n) => `${n} rooms`,
    houseSize: 'House size',
    timeLimit: 'Time limit',
    timeNames: ['No limit', 'Relaxed', 'Standard', 'Tight'],
    timeDesc: (min) => (min ? `${min} minutes in all` : 'Take all the time you like'),
    create: 'Create the house',
    limitLabel: (min) => (min ? `⏳ ${min} minutes for the whole house` : '⏳ No time limit'),
    tip3Timed: (min) => `⏳ You have ${min} minutes for the whole house. If time runs out, you can keep playing anyway.`,
    livesTitle: 'Mistakes allowed',
    livesDesc: (n) => (n == null ? 'Unlimited: a wrong answer only costs a short wait.'
      : n === 0 ? 'Not a single one: one wrong answer and you\'re out.'
        : `${n} wrong ${n === 1 ? 'answer' : 'answers'} allowed for the whole house, shared by both players.`),
    livesLabel: (n) => (n == null ? '❤️ Unlimited mistakes' : n === 0 ? '🖤 No mistakes allowed' : `❤️ ${n} ${n === 1 ? 'mistake' : 'mistakes'} allowed`),
    livesLeft: (n) => (n === 0 ? 'No mistakes left: one more and you\'re out' : `${n} ${n === 1 ? 'mistake' : 'mistakes'} still allowed`),
    livesOffLabel: 'Mistakes no longer count',
    tipLives: (n, perPhone) => `❤️ ${n === 0 ? 'No mistakes allowed' : `${n} ${n === 1 ? 'mistake' : 'mistakes'} allowed`} for the whole house: a wrong answer, or a slip in a real-time room (a ghost, a crack in the glass, a wrong chute…). Bumping into walls is fine.${perPhone ? ' Without connected phones, each phone counts the mistakes made on it.' : ''}`,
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
    joinIntro: 'Type the code your partner reads to you.',
    badCode: 'That code doesn\'t look right: a word and 3 digits, like FERN-527.',
    next: 'Next',
    readCode: 'Read this code to your partner',
    code: 'Code',
    sendLink: 'Send the code as a link',
    shareText: (code) => `Join me in Echo House! Code: ${code}`,
    pickLantern: 'Pick your lantern',
    eachDifferent: 'Each of you takes a different one.',
    roleMoon: 'Moon',
    roleSun: 'Sun',
    ready: 'Ready?',
    youAre: 'You are',
    partnerShouldBe: '. Your partner should be',
    checkSigns: 'Check that your partner\'s screen shows these same three signs. If not, one of you typed the code wrong (or has an old version: reload the page).',
    tip1: '🙈 Keep your screens to yourselves: describe, don\'t show.',
    tip2: '🗣️ In each room one of you works the mechanism and the other holds the notes. You need each other.',
    tip3: '🍵 No timer, no game over. Take your time.',
    enter: 'Enter the house',
    roomOf: (i, n) => `Room ${i} of ${n}`,
    solverRole: '🔧 You work the mechanism',
    guideRole: '📜 You hold the notes',
    partnerOpened: 'My partner opened the door →',
    doorOpen: 'The door swings open!',
    sideDoor: 'You squeeze through a side door.',
    signGlows: 'A sign glows on the door frame. Tell your partner what it is so they can follow you:',
    stepThrough: 'Step through →',
    stepOutside: 'Step outside →',
    whichSign: 'Which sign glows on your partner\'s door?',
    wrongSign: 'That sign isn\'t on their door. Ask again!',
    notYet: 'Not yet',
    menu: 'Menu',
    skipRoom: 'Skip this room',
    skipSolver: 'Skipping shows you the door sign. Your partner still taps it to follow you.',
    skipGuide: 'Your partner (who works the mechanism) skips the room on their phone and tells you the door sign.',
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
    createLinkedSub: 'Same Wi-Fi or hotspot: the phones follow each other automatically, and a few real-time rooms join the house.',
    createPlain: 'Create the house (read the code aloud)',
    pairTitle: 'Connect the phones',
    preparing: 'Getting ready…',
    pairHost1: 'Both phones on the **same Wi-Fi or hotspot**. On the other phone: **Join a game** → **Scan the other phone\'s code**, and point it at this code.',
    pairHost2: 'Then scan the code that appears on their screen.',
    scanReply: '📷 Scan their code',
    scanCode: '📷 Scan the other phone\'s code',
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
    connected: 'Phones connected',
    connectFail: 'The phones couldn\'t connect. Check that both are on the same Wi-Fi or hotspot (some public Wi-Fi blocks this), then try again.',
    tryAgain: 'Try again',
    playWithout: 'Play without connecting',
    cancel: 'Cancel',
    versionMismatch: 'The two phones are running different versions of the game. Reload the page on both.',
    linkOn: 'Connected to your partner',
    linkOff: 'Not connected: tap to reconnect',
    linkLost: 'Connection lost. You can keep playing with the door signs, or reconnect from the ⋯ menu.',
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
      'One of you taps **New game** and reads the code aloud. The other taps **Join a game** and types it. Pick different lanterns: Moon and Sun.',
      'Never look at each other\'s screen. Everything is solved by talking.',
      'In every room, one of you **works the mechanism** (keypad, levers, map…) and the other **holds the notes** (manual, chart, directions…). Roles swap every room.',
      'When the mechanism opens, a sign appears on the door. Tell your partner, who taps it to follow you into the next room.',
      'Stuck? The ⋯ menu lets you skip a room. The time limit is optional (chosen when the game is created), and there is never a game over.',
      'On the same Wi-Fi or hotspot? Choose **Create & connect the phones**: one phone scans the other\'s QR code, and back. Rooms then follow each other automatically, and real-time rooms join the house. No internet needed.',
    ],
    helpFoot: 'No account, no server: the code alone builds the house on both phones. Each phone can use its own language. Some rooms use sound.',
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
    howBig: 'Quelle taille pour la maison ?',
    sizes: ['Courte', 'Moyenne', 'Longue'],
    durations: ['environ 15 minutes', 'environ 30 minutes', 'environ 50 minutes'],
    rooms: (n) => `${n} salles`,
    houseSize: 'Taille de la maison',
    timeLimit: 'Temps limite',
    timeNames: ['Sans limite', 'Détendu', 'Normal', 'Serré'],
    timeDesc: (min) => (min ? `${min} minutes au total` : 'Prenez tout votre temps'),
    create: 'Construire la maison',
    limitLabel: (min) => (min ? `⏳ ${min} minutes pour toute la maison` : '⏳ Pas de limite de temps'),
    tip3Timed: (min) => `⏳ Vous avez ${min} minutes pour toute la maison. Si le temps s'écoule, vous pourrez continuer quand même.`,
    livesTitle: 'Erreurs permises',
    livesDesc: (n) => (n == null ? 'Illimitées : une mauvaise réponse coûte juste une petite attente.'
      : n === 0 ? 'Aucune : une seule mauvaise réponse et c\'est perdu.'
        : `${n} ${n === 1 ? 'mauvaise réponse permise' : 'mauvaises réponses permises'} pour toute la maison, partagées entre les deux joueurs.`),
    livesLabel: (n) => (n == null ? '❤️ Erreurs illimitées' : n === 0 ? '🖤 Aucune erreur permise' : `❤️ ${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`),
    livesLeft: (n) => (n === 0 ? 'Plus d\'erreur permise : encore une et c\'est perdu' : `Encore ${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`),
    livesOffLabel: 'Les erreurs ne comptent plus',
    tipLives: (n, perPhone) => `❤️ ${n === 0 ? 'Aucune erreur permise' : `${n} ${n === 1 ? 'erreur permise' : 'erreurs permises'}`} pour toute la maison : une mauvaise réponse, ou une maladresse dans une salle en temps réel (un fantôme, une fêlure, une mauvaise goulotte…). Se cogner aux murs ne compte pas.${perPhone ? ' Sans téléphones connectés, chaque téléphone compte les erreurs faites dessus.' : ''}`,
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
    joinIntro: 'Tape le code que ton partenaire te lit.',
    badCode: 'Ce code ne semble pas correct : un mot et 3 chiffres, comme LUNE-527.',
    next: 'Suivant',
    readCode: 'Lis ce code à ton partenaire',
    code: 'Code',
    sendLink: 'Envoyer le code par lien',
    shareText: (code) => `Rejoins-moi dans La Maison aux Échos ! Code : ${code}`,
    pickLantern: 'Choisis ta lanterne',
    eachDifferent: 'Chacun prend une lanterne différente.',
    roleMoon: 'Lune',
    roleSun: 'Soleil',
    ready: 'Prêts ?',
    youAre: 'Tu es',
    partnerShouldBe: '. Ton partenaire doit être',
    checkSigns: 'Vérifie que l\'écran de ton partenaire affiche les trois mêmes symboles. Sinon, l\'un de vous a mal tapé le code (ou a une ancienne version : rechargez la page).',
    tip1: '🙈 Gardez vos écrans pour vous : décrivez, ne montrez pas.',
    tip2: '🗣️ Dans chaque salle, l\'un manipule le mécanisme et l\'autre a les notes. Vous avez besoin l\'un de l\'autre.',
    tip3: '🍵 Pas de chrono, pas de game over. Prenez votre temps.',
    enter: 'Entrer dans la maison',
    roomOf: (i, n) => `Salle ${i} sur ${n}`,
    solverRole: '🔧 Tu manipules le mécanisme',
    guideRole: '📜 Tu as les notes',
    partnerOpened: 'Mon partenaire a ouvert la porte →',
    doorOpen: 'La porte s\'ouvre !',
    sideDoor: 'Tu te faufiles par une porte dérobée.',
    signGlows: 'Un symbole brille sur le chambranle. Dis à ton partenaire lequel, pour qu\'il te suive :',
    stepThrough: 'Passer la porte →',
    stepOutside: 'Sortir →',
    whichSign: 'Quel symbole brille sur la porte de ton partenaire ?',
    wrongSign: 'Ce symbole n\'est pas sur sa porte. Redemande-lui !',
    notYet: 'Pas encore',
    menu: 'Menu',
    skipRoom: 'Passer cette salle',
    skipSolver: 'Passer la salle t\'affiche le symbole de la porte. Ton partenaire doit quand même le toucher pour te suivre.',
    skipGuide: 'Ton partenaire (qui manipule le mécanisme) passe la salle sur son téléphone et te dit le symbole de la porte.',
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
    createLinkedSub: 'Même Wi-Fi ou partage de connexion : les téléphones se suivent tout seuls, et quelques salles en temps réel rejoignent la maison.',
    createPlain: 'Construire la maison (lire le code à voix haute)',
    pairTitle: 'Connecter les téléphones',
    preparing: 'Préparation…',
    pairHost1: 'Les deux téléphones sur le **même Wi-Fi ou partage de connexion**. Sur l\'autre téléphone : **Rejoindre une partie** → **Scanner le code de l\'autre téléphone**, et vise ce code.',
    pairHost2: 'Ensuite, scanne le code qui apparaît sur son écran.',
    scanReply: '📷 Scanner son code',
    scanCode: '📷 Scanner le code de l\'autre téléphone',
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
    connected: 'Téléphones connectés',
    connectFail: 'Les téléphones n\'ont pas pu se connecter. Vérifiez qu\'ils sont sur le même Wi-Fi ou partage de connexion (certains Wi-Fi publics l\'empêchent), puis réessayez.',
    tryAgain: 'Réessayer',
    playWithout: 'Jouer sans connexion',
    cancel: 'Annuler',
    versionMismatch: 'Les deux téléphones n\'ont pas la même version du jeu. Rechargez la page sur les deux.',
    linkOn: 'Connecté à ton partenaire',
    linkOff: 'Pas connecté : touche pour reconnecter',
    linkLost: 'Connexion perdue. Vous pouvez continuer avec les signes des portes, ou reconnecter depuis le menu ⋯.',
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
      'L\'un de vous touche **Nouvelle partie** et lit le code à voix haute. L\'autre touche **Rejoindre une partie** et le tape. Choisissez des lanternes différentes : Lune et Soleil.',
      'Ne regardez jamais l\'écran de l\'autre. Tout se résout en parlant.',
      'Dans chaque salle, l\'un de vous **manipule le mécanisme** (clavier, leviers, carte…) et l\'autre **a les notes** (manuel, carte du ciel, indications…). Les rôles s\'inversent à chaque salle.',
      'Quand le mécanisme s\'ouvre, un symbole apparaît sur la porte. Dis-le à ton partenaire, qui le touche pour te suivre dans la salle suivante.',
      'Bloqués ? Le menu ⋯ permet de passer une salle. Le temps limite est facultatif (choisi à la création de la partie), et il n\'y a jamais de game over.',
      'Sur le même Wi-Fi ou partage de connexion ? Choisissez **Créer et connecter les téléphones** : un téléphone scanne le QR code de l\'autre, puis l\'inverse. Les salles s\'enchaînent alors toutes seules, et des salles en temps réel rejoignent la maison. Pas besoin d\'internet.',
    ],
    helpFoot: 'Pas de compte, pas de serveur : le code suffit à construire la maison sur les deux téléphones. Chaque téléphone peut avoir sa propre langue. Certaines salles utilisent le son.',
    gotIt: 'Compris',
    open: 'Ouvrir',
    solved: 'Résolu !',
  },
};

export function t(key, ...args) {
  const v = UI[current][key] ?? UI.en[key];
  return typeof v === 'function' ? v(...args) : v;
}
