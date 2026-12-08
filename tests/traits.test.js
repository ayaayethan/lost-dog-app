import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTraits, summarizeCategories } from '../server/traits.js';

test('category percentages count descriptions once per category, including repeat contributors', () => {
  const results = summarizeCategories([
    { participantId: 'a', description: 'A black and white lab mix with short fur and floppy ears' },
    { participantId: 'a', description: 'A black poodle, small and curly' },
    { participantId: 'a', description: 'A brown and tan large dog' },
    { participantId: 'b', description: 'A white husky with long hair' },
    { participantId: 'c', description: 'I cannot remember' },
  ]);
  assert.equal(results.length, 8);
  assert.deepEqual(results.find(row => row.category === 'Color'), {
    category: 'Color', responseCount: 4, responsePercentage: 80,
  });
  assert.deepEqual(results.find(row => row.category === 'Breed'), {
    category: 'Breed', responseCount: 3, responsePercentage: 60,
  });
  assert.deepEqual(results.find(row => row.category === 'Size'), {
    category: 'Size', responseCount: 2, responsePercentage: 40,
  });
  assert.deepEqual(results.find(row => row.category === 'Coat length'), {
    category: 'Coat length', responseCount: 2, responsePercentage: 40,
  });
});

test('empty categories stay visible at zero and unrecognized descriptions remain in denominator', () => {
  for (const row of summarizeCategories([])) {
    assert.equal(row.responseCount, 0);
    assert.equal(row.responsePercentage, 0);
  }
  const results = summarizeCategories([
    { participantId: 'a', description: 'Not black, white with short fur' },
    { participantId: 'b', description: 'I forgot' },
  ]);
  assert.equal(results.find(row => row.category === 'Breed').responsePercentage, 0);
  assert.equal(results.find(row => row.category === 'Color').responsePercentage, 50);
  assert.equal(results.find(row => row.category === 'Coat length').responsePercentage, 50);
});

test('two descriptions mentioning breed out of ten show twenty percent', () => {
  const responses = Array.from({ length: 10 }, (_, index) => ({
    participantId: index < 2 ? 'same-person' : `person-${index}`,
    description: index < 2 ? 'A lab and poodle mix' : 'I do not remember',
  }));
  assert.deepEqual(summarizeCategories(responses).find(row => row.category === 'Breed'), {
    category: 'Breed', responseCount: 2, responsePercentage: 20,
  });
});

test('the eight categories separate ears, tails, markings, and remaining recognized traits', () => {
  const traits = extractTraits('A small black Labrador with large floppy ears, a long curly tail, short fur, white spots, a collar, and a fluffy coat');
  const grouped = category => traits.filter(trait => trait.category === category).map(trait => trait.label);
  assert.deepEqual(grouped('Breed'), ['Labrador Retriever']);
  assert.deepEqual(grouped('Size'), ['Small']);
  assert.ok(grouped('Ears').includes('Floppy ears'));
  assert.ok(grouped('Ears').includes('Large ears'));
  assert.ok(grouped('Tail').includes('Long tail'));
  assert.ok(grouped('Tail').includes('Curly tail'));
  assert.deepEqual(grouped('Coat length'), ['Short']);
  assert.deepEqual(grouped('Markings'), ['Spotted']);
  assert.deepEqual(grouped('Other features').sort(), ['Collar', 'Fluffy']);
  assert.deepEqual(summarizeCategories([]).map(row => row.category), ['Breed', 'Color', 'Size', 'Ears', 'Tail', 'Coat length', 'Markings', 'Other features']);
});

test('ear and tail descriptions do not inflate size, coat-length, or texture categories', () => {
  const traits = extractTraits('Big floppy ears, a medium-length tail that is curly');
  assert.ok(traits.some(trait => trait.category === 'Ears'));
  assert.ok(traits.some(trait => trait.category === 'Tail'));
  assert.ok(!traits.some(trait => trait.category === 'Size' || trait.category === 'Coat length'));
  assert.deepEqual(extractTraits('No tail'), [{ category: 'Tail', label: 'No tail' }]);
  assert.deepEqual(extractTraits('No collar'), []);
  assert.deepEqual(extractTraits('Not a long tail'), []);
  assert.deepEqual(extractTraits('floppy-eared and curly-tailed').map(trait => trait.category), ['Ears', 'Tail']);
});

test('each new category counts once per description and updates percentages', () => {
  const results = summarizeCategories([
    { description: 'Floppy ears, long ears, long tail, curly tail, spots and brindle patches' },
    { description: 'Pointed ears and a short tail with a harness' },
    { description: 'A fluffy dog with blue eyes' },
    { description: 'I cannot remember' },
  ]);
  assert.deepEqual(results.find(row => row.category === 'Ears'), { category: 'Ears', responseCount: 2, responsePercentage: 50 });
  assert.deepEqual(results.find(row => row.category === 'Tail'), { category: 'Tail', responseCount: 2, responsePercentage: 50 });
  assert.deepEqual(results.find(row => row.category === 'Markings'), { category: 'Markings', responseCount: 1, responsePercentage: 25 });
  assert.deepEqual(results.find(row => row.category === 'Other features'), { category: 'Other features', responseCount: 2, responsePercentage: 50 });
});
