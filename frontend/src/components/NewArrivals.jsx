import { Link } from 'react-router-dom';
import { motion as Motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { HiOutlineShoppingCart, HiArrowLongRight } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import SkeletonCard from './ui/SkeletonCard';
import StarDisplay from './ui/StarDisplay';

const containerVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }
  }
};

export default function NewArrivals({ products, loading, unavailable, addItem }) {
  const reduceMotion = useReducedMotion();
  return (
    <section className="home-arrivals">
      <div className="container">
        <div className="home-arrivals__header">
          <h2>New arrivals</h2>
          <p className="home-lead">The latest watches in the collection</p>
        </div>

        {!loading && !products.length && (
          <p role="status">{unavailable ? "New arrivals could not load" : "No new arrivals to show"}</p>
        )}
        <Motion.div
          className="home-arrivals__grid"
          initial={reduceMotion ? false : "hidden"}
          whileInView="visible"
          viewport={{ once: true, amount: 0.2 }}
          variants={{
            hidden: { opacity: 0 },
            visible: {
              opacity: 1,
              transition: { staggerChildren: 0.1 }
            }
          }}
        >
          <AnimatePresence>
            {loading
              ? Array.from({ length: 4 }).map((_, index) => (
                  <Motion.div key={`skeleton-${index}`} variants={reduceMotion ? undefined : containerVariants}>
                    <SkeletonCard />
                  </Motion.div>
                ))
              : products.map((product) => (
                  <Motion.article
                    key={product.id}
                    className="home-arrival-card"
                    variants={reduceMotion ? undefined : containerVariants}
                  >
                    <button
                      className="home-arrival-card__action"
                      onClick={(e) => {
                        e.preventDefault();
                        const defaultVariant = product.variants?.[0] || null;
                        addItem({
                          ...product,
                          variants: defaultVariant
                            ? {
                                size: defaultVariant.dialSize,
                                color: defaultVariant.colorName,
                                strap: defaultVariant.strap,
                                sku: defaultVariant.sku
                              }
                            : null
                        });
                        toast.success(`${product.name} added to cart`);
                      }}
                      type="button"
                      aria-label={`Add ${product.name} to the shopping bag`}
                    >
                      <HiOutlineShoppingCart size={18} />
                    </button>

                    <Link to={`/product/${product.id}`} className="home-arrival-card__img">
                      {product.imageGallery?.[0] ? (
                        <img src={product.imageGallery[0]} alt={product.name} loading="lazy" />
                      ) : (
                        <span className="home-arrival-card__no-image">View {product.name}</span>
                      )}
                    </Link>

                    <p className="home-arrival-card__meta">{product.category || 'Chronix Original'}</p>
                    <h3 className="home-arrival-card__name">{product.name}</h3>
                    <div style={{ marginBottom: 6 }}>
                      <StarDisplay rating={product.avgRating} count={product.reviewCount} size="0.7rem" />
                    </div>
                    <div className="home-arrival-card__price">
                      ₹{product.price?.toLocaleString('en-IN')}
                    </div>
                  </Motion.article>
                ))}
          </AnimatePresence>
        </Motion.div>

        <div className="home-arrivals__footer">
          <Link to="/allcollection" className="subtle-link">
            Browse the full catalog <HiArrowLongRight size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
}
