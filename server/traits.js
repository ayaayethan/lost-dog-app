import { extractBreeds, normalizeTraitText } from './breeds.js';

import { traitCategories } from '../shared/trait-categories.js';

// Recognize modifiers next to the relevant body part, in either direction.
// This keeps "big ears" separate from "a big dog" and "curly tail" from coat texture.
function bodyPartPattern(adjectives, part, modifiers) {
  const gap = '[\\s\\p{Pd}_]+';
  return new RegExp(`\\b(?:(?:${adjectives})${gap}(?:(?:${modifiers})${gap}){0,2}${part}|${part}${gap}(?:(?:is|are|was|were|looks?|seems?)${gap})?(?:${adjectives}))\\b`, 'iu');
}
const earModifiers = 'medium(?:[- ]length)?|small|tiny|little|large|big|huge|long|short|floppy|droopy|hanging|pointed|pointy|upright|erect|perked|cropped|rounded|round|triangular';
const tailModifiers = 'medium(?:[- ]length)?|long|short|curly|curled|curving|straight|bushy|fluffy|feathery|feathered|docked|bobbed|stubby|stumpy|wagging|thin|thick';
const earPattern = adjectives => bodyPartPattern(adjectives, 'ear(?:s|ed)?', earModifiers);
const tailPattern = adjectives => bodyPartPattern(adjectives, 'tail(?:s|ed)?', tailModifiers);

// Each trait counts once per description. Unrecognized prose is not guessed
// into Other features, which contains the remaining recognized characteristics.
const groups = {
  Color: {
    Black: /\bblack\b/i, White: /\b(white|ivory)\b/i, Cream: /\bcream\b/i,
    Brown: /\b(brown|chocolate)\b/i, Tan: /\b(tan|beige|fawn)\b/i,
    Golden: /\b(golden|gold|yellow)\b/i, Gray: /\b(gray|grey|silver)\b/i,
    Red: /\b(red|reddish|ginger|rust)\b/i,
  },
  Size: { Small: /\b(small|tiny|little)\b/i, Medium: /\bmedium[ -](sized?|dog|build)\b/i, Large: /\b(large|big|huge)\b/i },
  Ears: {
    'Floppy ears': earPattern('floppy|droopy|hanging'),
    'Pointed ears': earPattern('pointed|pointy|upright|erect|perked|triangular'),
    'Long ears': earPattern('long'), 'Short ears': earPattern('short'),
    'Medium ears': earPattern('medium(?:[- ]length)?'),
    'Large ears': earPattern('large|big|huge'), 'Small ears': earPattern('small|tiny|little'),
    'Cropped ears': earPattern('cropped'), 'Rounded ears': earPattern('rounded|round'),
  },
  Tail: {
    'Long tail': tailPattern('long'), 'Short tail': tailPattern('short|stubby|stumpy'),
    'Medium tail': tailPattern('medium(?:[- ]length)?'),
    'Curly tail': tailPattern('curly|curled|curving'), 'Straight tail': tailPattern('straight'),
    'Bushy tail': tailPattern('bushy|fluffy|feathery|feathered'),
    'Docked tail': tailPattern('docked|bobbed'), 'Wagging tail': tailPattern('wagging'),
    'Thin tail': tailPattern('thin'), 'Thick tail': tailPattern('thick'),
    'No tail': /\b(?:tailless|missing (?:a |its )?tail|tail (?:is )?(?:missing|absent))\b/i,
  },
  'Coat length': {
    Short: /\b(short[ -]?(haired|hair|coat|fur)|short (hair|coat|fur))\b/i,
    Medium: /\b(medium[ -]?(haired|hair|coat|fur)|medium[ -]length)\b/i,
    Long: /\b(long[ -]?(haired|hair|coat|fur)|long (hair|coat|fur))\b/i,
    Hairless: /\b(hairless|fur[- ]?less)\b/i,
  },
  Markings: {
    Spotted: /\b(spotted|spots|speckled|speckles)\b/i,
    Brindle: /\bbrindle\b/i, Merle: /\bmerle\b/i,
    Patches: /\b(patches|patched|patchy)\b/i, Striped: /\b(striped|stripes)\b/i,
    Tricolor: /\btri[- ]?colo(?:u)?r(?:ed)?\b/i,
    Bicolor: /\bbi[- ]?colo(?:u)?r(?:ed)?\b/i,
    'White chest': /\bwhite[- ]+(?:chest|bib)\b/i,
    'White paws': /\b(?:white[- ]+(?:paws?|feet)|socks)\b/i,
    'Facial mask': /\b(?:(?:black|dark|facial)[- ]+mask|mask[- ]+on[- ]+(?:its[- ]+|the[- ]+)?face)\b/i,
    'Facial blaze': /\bblaze\b/i,
    'White-tipped tail': /\bwhite[- ]+tipped[- ]+tail\b/i,
    Saddle: /\bsaddle(?:[- ]+(?:marking|pattern))?\b/i,
  },
  'Other features': {
    Fluffy: /\b(fluffy|fluffiness|shaggy)\b/i, Curly: /\b(curly|curls)\b/i,
    Collar: /\bcollars?\b/i, Harness: /\bharness(?:es)?\b/i, Leash: /\b(leash|lead)\b/i,
    'Blue eyes': /\bblue[- ]+eyes?\b/i, 'Brown eyes': /\bbrown[- ]+eyes?\b/i,
    'Different-colored eyes': /\b(?:heterochromia|different[- ]+colo(?:u)?red[- ]+eyes)\b/i,
    'Long legs': /\blong[- ]+legs?\b/i, 'Short legs': /\bshort[- ]+legs?\b/i,
    'Long snout': /\blong[- ]+(?:snout|muzzle)\b/i,
    'Flat face': /\b(?:flat[- ]+(?:face|faced)|short[- ]+snout)\b/i,
  },
};
const anatomyPattern = new RegExp([...Object.values(groups.Ears), ...Object.values(groups.Tail)].map(pattern => pattern.source).join('|'), 'giu');

export function extractTraits(description) {
  // Missing tails are a positive observation; preserve that phrase before
  // suppressing simple local negations such as "not black" or "no collar".
  const text = normalizeTraitText(description)
    .replace(/\b(?:no|without)\s+(?:(?:a|any|its)\s+)?tail\b/gi, 'tailless')
    .replace(/\b(?:not|no|without|isn't|wasn't)\s+(?:a\s+|an\s+|any\s+)?[\w-]+(?:\s+(?:ears?|hair|fur|coat|collar))?/gi, '');
  const bodyText = text.replace(anatomyPattern, ' ');
  return [
    ...extractBreeds(description).map(label => ({ category: 'Breed', label })),
    ...Object.entries(groups).flatMap(([category, traits]) => {
      const source = ['Size', 'Coat length', 'Other features'].includes(category) ? bodyText : text;
      return Object.entries(traits).filter(([, pattern]) => pattern.test(source)).map(([label]) => ({ category, label }));
    }),
  ];
}
export function summarize(responses) {
  const counts = new Map();
  for (const response of responses) for (const trait of extractTraits(response.description)) {
    const key = `${trait.category}:${trait.label}`;
    counts.set(key, { ...trait, count: (counts.get(key)?.count || 0) + 1 });
  }
  return [...counts.values()].map(t => ({ ...t, percentage: Math.round(t.count / responses.length * 100) })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export function summarizeCategories(responses) {
  const categories = traitCategories;
  const counts = new Map(categories.map(category => [category, 0]));
  for (const response of responses) {
    // Several colors or breeds in one description still count once per category.
    const mentioned = new Set(extractTraits(response.description).map(trait => trait.category));
    for (const category of mentioned) counts.set(category, counts.get(category) + 1);
  }
  return categories.map(category => ({
    category,
    responseCount: counts.get(category),
    responsePercentage: responses.length ? Math.round(counts.get(category) / responses.length * 100) : 0,
  })).sort((a, b) => b.responseCount - a.responseCount);
}
