function createReviewCache({ ttlMs = 30_000, maxEntries = 100, now = Date.now } = {}) {
  const entries = new Map();

  function get(productId, limit, read) {
    const key = JSON.stringify([productId, limit]);
    const cached = entries.get(key);
    if (cached && cached.expiresAt > now()) return cached.promise;

    entries.delete(key);
    if (entries.size >= maxEntries) entries.delete(entries.keys().next().value);
    const entry = { productId, expiresAt: Infinity };
    entry.promise = Promise.resolve().then(read).then(data => {
      entry.expiresAt = now() + ttlMs;
      return data;
    }, error => {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    });
    entries.set(key, entry);
    return entry.promise;
  }

  function invalidate(productId) {
    for (const [key, entry] of entries) {
      if (entry.productId === productId) entries.delete(key);
    }
  }

  return { get, invalidate };
}

module.exports = { createReviewCache };
