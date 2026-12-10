// Secret words for the rooms that spell one (the lighthouse, the Cardan
// grille), in the house's language, by level. Letters A–Y only, no accents.
const WORDS_EN = [
  ['LAMP', 'MOON', 'FERN', 'LEAF', 'BOOK', 'DOOR', 'BELL', 'WIND', 'RAIN', 'STAR', 'SNOW', 'TREE', 'BIRD', 'FISH',
    'ROSE', 'GOLD', 'MINT', 'PEAR', 'KITE', 'NEST', 'SAIL', 'TIDE', 'WAVE', 'CAKE', 'HOME', 'SOUP', 'WOLF', 'OWLS'],
  ['HONEY', 'CLOUD', 'STONE', 'RIVER', 'MAPLE', 'OCEAN', 'TULIP', 'GRAPE', 'FROST', 'EMBER', 'BLOOM', 'CABIN',
    'LEMON', 'MELON', 'PIANO', 'ROBIN', 'SPOON', 'CHAIR', 'TOWER', 'CANDY', 'FLUTE', 'QUILT', 'TORCH', 'OTTER'],
  ['CANDLE', 'GARDEN', 'FOREST', 'VELVET', 'PILLOW', 'MEADOW', 'BUTTER', 'COPPER', 'WILLOW', 'KITTEN', 'CASTLE',
    'ORCHID', 'POCKET', 'SILVER', 'TEAPOT', 'PLANET', 'SUMMER', 'WINTER', 'AUTUMN', 'LANTERN', 'BLANKET', 'MUFFIN'],
];
// French words, written without accents (the grid has no accented letters
// and the answer check ignores accents).
const WORDS_FR = [
  ['LUNE', 'CHAT', 'LOUP', 'MIEL', 'NUIT', 'BOIS', 'VENT', 'PAIN', 'CIEL', 'LAIT', 'ROSE', 'CAFE', 'PONT', 'TOUR',
    'NOIX', 'OURS', 'CERF', 'LIRE', 'SOIE'],
  ['LAMPE', 'NEIGE', 'PLUIE', 'POMME', 'FLEUR', 'NUAGE', 'PERLE', 'PLUME', 'LIVRE', 'PORTE', 'SOUPE', 'TIGRE',
    'PIANO', 'BALLE', 'SAPIN', 'VOILE', 'TASSE', 'FORET', 'GIVRE', 'HIBOU', 'POIRE'],
  ['BOUGIE', 'JARDIN', 'MOULIN', 'CLOCHE', 'MIROIR', 'SOLEIL', 'RENARD', 'CERISE', 'ETOILE', 'CUIVRE', 'ARGENT',
    'CHATEAU', 'ABEILLE', 'AUTOMNE', 'COUSSIN', 'GRENIER', 'VELOURS', 'TARTINE', 'BISCUIT', 'CITRON', 'LANTERNE'],
];
export const WORDS = { en: WORDS_EN, fr: WORDS_FR };
