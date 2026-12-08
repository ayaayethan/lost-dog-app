// Canonical summary labels plus common names and existing aliases. Separators
// are optional when matching, so Australian Shepherd and australianShepherd agree.
export const breedDictionary = [
  ['Labrador Retriever', 'Labrador', 'Lab', 'Lab Retriever'],
  ['Golden Retriever'],
  ['English Cream Retriever', 'English Cream', 'English Cream Golden Retriever'],
  ['German Shepherd', 'German Shepard', 'German Shepherd Dog', 'GSD'],
  ['Australian Shepherd', 'Australian Shepard', 'Aussie'],
  ['Border Collie'],
  ['Collie', 'Rough Collie', 'Smooth Collie'],
  ['Beagle'],
  ['Basset Hound', 'Bassett Hound'],
  ['Bloodhound', 'Blood Hound'],
  ['Greyhound', 'Grey Hound'],
  ['Dachshund', 'Wiener Dog', 'Weiner Dog'],
  ['Corgi', 'Pembroke Welsh Corgi', 'Cardigan Welsh Corgi', 'Welsh Corgi'],
  ['Husky', 'Siberian Husky'],
  ['Alaskan Malamute', 'Malamute'],
  ['Samoyed'],
  ['Akita', 'Akita Inu'],
  ['Shiba Inu', 'Shiba'],
  ['Chow Chow', 'Chow'],
  ['Pomeranian'],
  ['Chihuahua'],
  ['Pug'],
  ['French Bulldog', 'Frenchie', 'French Bull Dog'],
  ['Bulldog', 'Bull Dog', 'English Bulldog'],
  ['Boxer'],
  ['Rottweiler', 'Rottie'],
  ['Doberman', 'Dobermann', 'Doberman Pinscher'],
  ['Great Dane'],
  ['Mastiff', 'English Mastiff'],
  ['Saint Bernard', 'St Bernard', 'St. Bernard'],
  ['Newfoundland', 'Newfie'],
  ['Bernese Mountain Dog', 'Bernese'],
  ['Great Pyrenees', 'Pyrenees'],
  ['Cane Corso'],
  ['Dalmatian'],
  ['Poodle', 'Standard Poodle', 'Miniature Poodle', 'Toy Poodle'],
  ['Bichon Frise', 'Bichon'],
  ['Maltese'],
  ['Havanese'],
  ['Shih Tzu'],
  ['Lhasa Apso'],
  ['Pekingese'],
  ['Papillon'],
  ['Cavalier King Charles Spaniel', 'Cavalier King Charles', 'Cavalier Spaniel', 'CKCS'],
  ['Cocker Spaniel', 'English Cocker Spaniel', 'American Cocker Spaniel'],
  ['Springer Spaniel', 'English Springer Spaniel', 'Welsh Springer Spaniel'],
  ['Brittany', 'Brittany Spaniel'],
  ['Irish Setter'],
  ['English Setter'],
  ['Pointer', 'German Shorthaired Pointer', 'German Short Haired Pointer', 'English Pointer'],
  ['Weimaraner'],
  ['Vizsla'],
  ['Schnauzer', 'Miniature Schnauzer', 'Standard Schnauzer', 'Giant Schnauzer'],
  ['Terrier'],
  ['Yorkshire Terrier', 'Yorkie'],
  ['Jack Russell Terrier', 'Jack Russell'],
  ['Bull Terrier', 'Miniature Bull Terrier'],
  ['Boston Terrier'],
  ['Pit Bull', 'Pit Bull Terrier', 'American Pit Bull Terrier', 'Pittie', 'Staffordshire', 'Staffordshire Terrier', 'American Staffordshire Terrier', 'Staffordshire Bull Terrier', 'Staffy', 'Staffie'],
  ['Shar Pei', 'Chinese Shar Pei'],
  ['Basenji'],
  ['Rhodesian Ridgeback', 'Ridgeback'],
  ['Afghan Hound'],
  ['Irish Wolfhound'],
  ['Whippet'],
  ['Belgian Malinois', 'Malinois'],
  ['Sheepdog', 'Sheep Dog'],
  ['Australian Cattle Dog', 'Cattle Dog', 'Blue Heeler', 'Red Heeler'],
  ['Portuguese Water Dog'],
  ['Tibetan Mastiff'],
  ['Chinese Crested'],
  ['Xoloitzcuintli', 'Xolo', 'Mexican Hairless Dog'],
  ['Keeshond'],
  ['Schipperke'],
  ['Leonberger'],
  ['Dogo Argentino'],
  ['Great Swiss Mountain Dog', 'Greater Swiss Mountain Dog', 'Swiss Mountain Dog'],
  ['Japanese Chin'],
  ['Italian Greyhound', 'Italian Grey Hound'],
  ['Miniature Pinscher', 'Min Pin', 'Mini Pinscher'],
  ['Brussels Griffon'],
  ['English Sheepdog', 'Old English Sheepdog', 'Old English Sheep Dog', 'English Sheep Dog'],
  ['Finnish Spitz'],
  ['Norwegian Elkhound'],
  ['Anatolian Shepherd', 'Anatolian Shepherd Dog'],
  ['Dutch Shepherd', 'Dutch Shepherd Dog'],
  ['Airedale', 'Airedale Terrier'],
  ['Westie', 'West Highland White Terrier', 'West Highland Terrier'],
  ['Scottie', 'Scottish Terrier'],
  ['Cairn Terrier'],
  ['Rat Terrier'],
  ['Labradoodle', 'Labra Doodle'],
  ['Goldendoodle', 'Golden Doodle'],
  ['Bernedoodle', 'Berne Doodle', 'Bernese Doodle'],
  ['Aussiedoodle', 'Aussie Doodle'],
  ['Cockapoo', 'Cock A Poo'],
  ['Cavapoo', 'Cava Poo'],
  ['Maltipoo', 'Malti Poo'],
  ['Pomsky', 'Pom Sky'],
  ['Puggle'],
  ['Schnoodle'],
  ['Sheepadoodle', 'Sheepa Doodle', 'Sheep A Doodle'],
  ['Mixed breed', 'Mixed', 'Mix', 'Mutt', 'Crossbreed', 'Cross Breed'],
];

export function normalizeTraitText(text) {
  // Fold case without splitting on capitals: optional separators in the breed
  // patterns handle camelCase without breaking unusual casing such as hUsKy.
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

function phrasePattern(phrase) {
  const words = normalizeTraitText(phrase).trim().split(/\s+/);
  // Pluralize the final word while keeping word boundaries, so "lab" doesn't
  // accidentally match labradoodle, laboratory, or other larger words.
  const last = words.pop();
  const escape = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const ending = /[^aeiou]y$/.test(last)
    ? `${escape(last.slice(0, -1))}(?:y|ies)`
    : `${escape(last)}s?`;
  return [...words.map(escape), ending].join('[\\s\\p{Pd}_]*');
}
const patterns = breedDictionary.map(([label, ...aliases]) => ({
  label,
  pattern: new RegExp(`\\b(?:${[label, ...aliases].sort((a, b) => b.length - a.length).map(phrasePattern).join('|')})\\b`, 'gu'),
}));

export function extractBreeds(text) {
  const normalized = normalizeTraitText(text);
  const candidates = patterns.flatMap(({ label, pattern }) => [...normalized.matchAll(pattern)].map(match => ({
    label, start: match.index, end: match.index + match[0].length,
  }))).sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  const accepted = [];
  for (const candidate of candidates) {
    // Prefer the full breed at each location: Border Collie shouldn't also add
    // Collie, while "a Collie or a Border Collie" can still mention both.
    if (accepted.some(match => candidate.start < match.end && candidate.end > match.start)) continue;
    const prefix = normalized.slice(0, candidate.start);
    const negated = /\b(?:not|no|without|isn't|wasn't)\s+(?:(?:a|an|any)\s+)?$/.test(prefix);
    accepted.push({ ...candidate, negated });
  }
  return [...new Set(accepted.sort((a, b) => a.start - b.start).filter(match => !match.negated).map(match => match.label))];
}
