import { Link } from 'react-router-dom';
import { HiHeart, HiOutlineHeart } from 'react-icons/hi2';
import useWishlistStore from '../store/wishlistStore';
import StarDisplay from './ui/StarDisplay';
import './catalog.css';

import { displayUnitPrice } from '../utils/orderAmounts';
import { formatRupees } from '../utils/formatRupees';

export default function CatalogCard({ product, onAdd }) {
  const { toggleWishlist, isInWishlist } = useWishlistStore();
  const saved = isInWishlist(product.id);
  const image = product.imageGallery?.[0] || product.image;
  const firstVariant = product.variants?.[0];
  const stock = firstVariant ? firstVariant.stock : product.stock;
  const unitPrice = displayUnitPrice(product, firstVariant);
  const purchasable = unitPrice > 0 && (stock == null || Number(stock) > 0);
  const Heart = saved ? HiHeart : HiOutlineHeart;
  return (
    <article className="ledger-card">
      <Link className="ledger-card__image" to={`/product/${product.id}`} aria-label={`View ${product.name}`}>
        {image ? <img src={image} alt={product.name} loading="lazy" decoding="async" /> : <span>Image unavailable</span>}
      </Link>
      <button type="button" className="ledger-save" aria-pressed={saved} aria-label={`Save ${product.name} to wishlist`} onClick={() => toggleWishlist(product.id)}>
        <Heart size={18} aria-hidden="true" />
      </button>
      <div className="ledger-card__body">
        {(product.brand || product.category) && <p>{product.brand || product.category}</p>}
        <h3><Link to={`/product/${product.id}`}>{product.name}</Link></h3>
        {Number(product.reviewCount) > 0 && <StarDisplay rating={product.avgRating} count={product.reviewCount} />}
        <div className="ledger-card__foot">
          <span>{unitPrice > 0 ? formatRupees(unitPrice) : 'Price unavailable'} {unitPrice > 0 && !firstVariant && unitPrice < Number(product.price) && <del>{formatRupees(product.price)}</del>}</span>
          {onAdd && <button type="button" className="ledger-button" disabled={!purchasable} onClick={() => onAdd(product)}>{purchasable ? 'Add to bag' : 'Unavailable'}</button> }
        </div>
      </div>
    </article>
  );
}
