const test = require('node:test');
const assert = require('node:assert/strict');
const { createReviewCache } = require('../src/services/reviewCache');

test('public reviews coalesce reads per product and limit, then expire', async () => {
  let now = 0;
  let reads = 0;
  const cache = createReviewCache({ ttlMs: 30, now: () => now });
  const read = async () => ++reads;
  assert.deepEqual(await Promise.all([cache.get('a', 5, read), cache.get('a', 5, read)]), [1, 1]);
  assert.equal(await cache.get('a', 10, read), 2);
  assert.equal(await cache.get('b', 5, read), 3);
  now = 30;
  assert.equal(await cache.get('a', 5, read), 4);
});

test('review changes invalidate every size for the product and errors remain visible', async () => {
  const cache = createReviewCache();
  await cache.get('a', 1, () => ['old']);
  await cache.get('a', 5, () => ['old']);
  cache.invalidate('a');
  await assert.rejects(cache.get('a', 1, () => { throw new Error('quota exceeded'); }), /quota/);
  assert.deepEqual(await cache.get('a', 1, () => ['new']), ['new']);
  assert.deepEqual(await cache.get('a', 5, () => ['new']), ['new']);
});
