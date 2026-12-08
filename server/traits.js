// Transparent, conservative keyword matching. Each trait counts once per response.
const groups = {
  Breed: {
    Labrador: /\b(labrador|labs?)\b/i, 'Golden retriever': /\bgolden retriever\b/i,
    'German shepherd': /\b(german shepherd|german shepard|gsd)\b/i,
    Husky: /\bhusk(y|ies)\b/i, Poodle: /\bpoodles?\b/i,
    'Pit bull': /\b(pit\s?bull|pittie|staffordshire)\b/i, Chihuahua: /\bchihuahuas?\b/i,
    Beagle: /\bbeagles?\b/i, Bulldog: /\b(bulldog|frenchie)s?\b/i,
    Terrier: /\bterriers?\b/i, Collie: /\bcollies?\b/i, Corgi: /\bcorgis?\b/i,
    Dachshund: /\b(dachshund|wiener dog)s?\b/i, 'Mixed breed': /\b(mix|mixed|mutt|crossbreed)\b/i,
  },
  Color: {
    Black: /\bblack\b/i, White: /\b(white|ivory)\b/i, Cream: /\bcream\b/i,
    Brown: /\b(brown|chocolate)\b/i, Tan: /\b(tan|beige|fawn)\b/i,
    Golden: /\b(golden|gold|yellow)\b/i, Gray: /\b(gray|grey|silver)\b/i,
    Red: /\b(red|reddish|ginger|rust)\b/i,
  },
  'Coat length': {
    Short: /\b(short[ -]?(haired|hair|coat|fur)|short (hair|coat|fur))\b/i,
    Medium: /\b(medium[ -]?(haired|hair|coat|fur)|medium[ -]length)\b/i,
    Long: /\b(long[ -]?(haired|hair|coat|fur)|long (hair|coat|fur))\b/i,
  },
  'Other features': {
    Fluffy: /\b(fluffy|fluffiness|shaggy)\b/i, Curly: /\b(curly|curls)\b/i,
    Spotted: /\b(spotted|spots|speckled)\b/i, Brindle: /\bbrindle\b/i,
    'Floppy ears': /\b(floppy|droopy|hanging) ears?\b/i,
    'Pointed ears': /\b(pointed|pointy|upright|erect|perked) ears?\b/i,
    Collar: /\bcollars?\b/i,
  },
  Size: { Small: /\b(small|tiny|little)\b/i, Medium: /\bmedium[ -](sized?|dog|build)\b/i, Large: /\b(large|big|huge)\b/i },
};
export function extractTraits(description) {
  // Avoid obvious local negations; nuanced language still needs human review.
  const text = description.replace(/\b(?:not|no|without|isn't|wasn't)\s+(?:a\s+|any\s+)?[\w-]+(?:\s+(?:ears?|hair|fur|coat|collar))?/gi, '');
  return Object.entries(groups).flatMap(([category, traits]) => Object.entries(traits).filter(([, re]) => re.test(text)).map(([label]) => ({ category, label })));
}
export function summarize(responses) {
  const counts = new Map();
  for (const response of responses) for (const trait of extractTraits(response.description)) {
    const key = `${trait.category}:${trait.label}`;
    counts.set(key, { ...trait, count: (counts.get(key)?.count || 0) + 1 });
  }
  return [...counts.values()].map(t => ({ ...t, percentage: Math.round(t.count / responses.length * 100) })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}
