const STORAGE_KEY = 'chronix_recently_viewed';
const MAX_ITEMS = 10;

/**
 * Read recently viewed product IDs from localStorage.
 * Returns: [{ productId, viewedAt }]
 */
export const getRecentlyViewed = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const items = raw ? JSON.parse(raw) : [];
    return Array.isArray(items) ? items.filter(item => typeof item?.productId === 'string') : [];
  } catch {
    return [];
  }
};

/**
 * Add a product to recently viewed (dedup, cap, newest first).
 */
export const addToRecentlyViewed = (productId) => {
  if (!productId) return;
  try {
    let list = getRecentlyViewed();
    list = list.filter(item => item.productId !== productId);
    list.unshift({ productId, viewedAt: Date.now() });
    list = list.slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('[RecentlyViewed] Storage error:', err.message);
  }
};

export function clearRecentlyViewed() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // The carousel can still reset when storage is unavailable.
  }
}
