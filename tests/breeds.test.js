import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTraits, summarize, summarizeCategories } from '../server/traits.js';

// Independent checklist of the requested labels, to catch missing dictionary rows.
const requestedBreeds = `Labrador Retriever
Golden Retriever
German Shepherd
Australian Shepherd
Border Collie
Collie
Beagle
Basset Hound
Bloodhound
Greyhound
Dachshund
Corgi
Husky
Alaskan Malamute
Samoyed
Akita
Shiba Inu
Chow Chow
Pomeranian
Chihuahua
Pug
French Bulldog
Bulldog
Boxer
Rottweiler
Doberman
Great Dane
Mastiff
Saint Bernard
Newfoundland
Bernese Mountain Dog
Great Pyrenees
Cane Corso
Dalmatian
Poodle
Bichon Frise
Maltese
Havanese
Shih Tzu
Lhasa Apso
Pekingese
Papillon
Cavalier King Charles Spaniel
Cocker Spaniel
Springer Spaniel
Brittany
Irish Setter
English Setter
Pointer
Weimaraner
Vizsla
Schnauzer
Terrier
Yorkshire Terrier
Jack Russell Terrier
Bull Terrier
Boston Terrier
Pit Bull
Shar Pei
Basenji
Rhodesian Ridgeback
Afghan Hound
Irish Wolfhound
Whippet
Belgian Malinois
Sheepdog
Australian Cattle Dog
Portuguese Water Dog
Tibetan Mastiff
Chinese Crested
Xoloitzcuintli
Keeshond
Schipperke
Leonberger
Dogo Argentino
Great Swiss Mountain Dog
Japanese Chin
Italian Greyhound
Miniature Pinscher
Brussels Griffon
English Sheepdog
Finnish Spitz
Norwegian Elkhound
Anatolian Shepherd
Dutch Shepherd
Airedale
Westie
Scottie
Cairn Terrier
Rat Terrier
Labradoodle
Goldendoodle
Bernedoodle
Aussiedoodle
Cockapoo
Cavapoo
Maltipoo
Pomsky
Puggle
Schnoodle
Sheepadoodle`.split('\n');
const breedsIn = description => extractTraits(description).filter(trait => trait.category === 'Breed').map(trait => trait.label);

test('every requested breed matches case, whitespace, hyphens, and joined words', () => {
  for (const breed of [...requestedBreeds, 'English Cream Retriever']) {
    const variants = [
      breed, breed.toLowerCase(), breed.toUpperCase(),
      [...breed].map((letter, index) => index % 2 ? letter.toUpperCase() : letter.toLowerCase()).join(''),
      breed.replaceAll(' ', ' \t\n  '), breed.replaceAll(' ', '-'),
      breed.replaceAll(' ', '\u2011'), breed.replaceAll(' ', '_'),
      breed.replaceAll(' ', ''), breed.replaceAll(' ', '').toLowerCase(),
      breed.replaceAll(' ', '').toUpperCase(),
    ];
    for (const variant of variants) {
      assert.deepEqual(breedsIn(`I saw a ${variant} nearby.`), [breed], variant);
    }
  }
});

test('common aliases and englishCream map to canonical labels', () => {
  for (const [label, aliases] of [
    ['English Cream Retriever', ['englishCream', 'ENGLISHCREAM', 'English  Cream', 'english-cream', 'English Cream Golden Retriever']],
    ['Labrador Retriever', ['lab', 'LABS', 'labrador', 'LabradorRetriever']],
    ['German Shepherd', ['GSD', 'German Shepard', 'germanShepherdDog']],
    ['Australian Shepherd', ['Aussie', 'AUSTRALIAN\tSHEPHERD']],
    ['French Bulldog', ['Frenchie', 'French Bull Dog']],
    ['English Sheepdog', ['Old English Sheepdog', 'oldEnglishSheepDog']],
    ['Great Swiss Mountain Dog', ['Greater Swiss Mountain Dog']],
    ['Bichon Frise', ['Bichon Frisé']],
    ['Yorkshire Terrier', ['Yorkie', 'YORKIES']],
    ['Pit Bull', ['pittie', 'staffordshire', 'American Staffordshire Terrier']],
    ['Husky', ['huskies', 'Siberian Huskies']],
    ['Goldendoodle', ['Golden Doodle']],
  ]) {
    for (const alias of aliases) assert.deepEqual(breedsIn(alias), [label], alias);
  }
});

test('specific mentions suppress overlapping generic labels without losing separate mentions', () => {
  for (const name of ['Border Collie', 'Yorkshire Terrier', 'Jack Russell Terrier', 'Bull Terrier', 'Boston Terrier', 'Tibetan Mastiff', 'Italian Greyhound', 'English Sheepdog', 'French Bulldog']) {
    assert.deepEqual(breedsIn(name), [name]);
  }
  assert.deepEqual(breedsIn('A collie or a border collie'), ['Collie', 'Border Collie']);
  assert.deepEqual(breedsIn('a terrier, possibly a Yorkshire Terrier'), ['Terrier', 'Yorkshire Terrier']);
  assert.deepEqual(breedsIn('A poodle and a goldendoodle'), ['Poodle', 'Goldendoodle']);
});

test('word boundaries, local negations, and repeated names behave consistently', () => {
  assert.deepEqual(breedsIn('A laboratory near a boxerwood tree'), []);
  assert.deepEqual(breedsIn('Not a Border Collie, a beagle'), ['Beagle']);
  assert.deepEqual(breedsIn('No French Bulldog'), []);
  assert.deepEqual(breedsIn('not an englishCream'), []);
  assert.deepEqual(breedsIn('A lab, labrador retriever, or LAB'), ['Labrador Retriever']);
  assert.deepEqual(breedsIn('A husky mix'), ['Husky', 'Mixed breed']);
});

test('expanded names update individual breed summaries and description percentages', () => {
  const responses = [
    { description: 'englishCream, maybe an English Cream Retriever' },
    { description: 'An Australian Shepherd or Border Collie' },
    { description: 'A black dog' },
    { description: 'I cannot remember' },
  ];
  const summary = summarize(responses);
  assert.equal(summary.find(trait => trait.label === 'English Cream Retriever').count, 1);
  assert.equal(summary.find(trait => trait.label === 'Australian Shepherd').percentage, 25);
  assert.ok(!summary.some(trait => trait.label === 'Collie'));
  assert.deepEqual(summarizeCategories(responses).find(trait => trait.category === 'Breed'), {
    category: 'Breed', responseCount: 2, responsePercentage: 50,
  });
});
