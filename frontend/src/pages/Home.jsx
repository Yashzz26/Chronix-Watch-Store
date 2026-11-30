import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { HiArrowLongRight } from 'react-icons/hi2';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import useCartStore from '../store/cartStore';
import ErrorBoundary from '../components/ErrorBoundary';
import NewArrivals from '../components/NewArrivals';
import './home.css';

const WatchModel = lazy(() => import('../components/ui/WatchModel'));

function WatchStage() {
  const stage = useRef(null);
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(false);
  const [requested, setRequested] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [desktopPointer] = useState(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
  const autoStarted = useRef(false);
  const onReady = useCallback(() => setReady(true), []);
  const onFailed = useCallback(() => setFailed(true), []);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting);
      if (entry.isIntersecting && desktopPointer && !reducedMotion && !autoStarted.current) {
        autoStarted.current = true;
        setRequested(true);
      }
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [desktopPointer, reducedMotion]);

  return (
    <figure className="home-hero__visual">
      <div ref={stage} className={`home-hero__canvas ${ready && !failed ? 'is-ready' : ''}`}>
        <img className="home-hero__poster" src="/images/homewatch-poster.webp"
          alt={ready && !failed ? "" : "Front view of the steel watch with a blue bezel"} width="585" height="782" fetchPriority="high" />
        {requested && !failed && (
          <div className="home-hero__interactive" tabIndex={ready ? 0 : undefined}
            role="group" aria-label="Interactive watch. Drag or use the arrow keys to turn it.">
            <ErrorBoundary fallback={null} onError={onFailed}>
              <Suspense fallback={null}>
                <WatchModel onReady={onReady} visible={visible} stage={stage} reducedMotion={reducedMotion} />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
      </div>
      <figcaption className="home-hero__note">
        <span>Dial and bracelet</span>
        {failed ? <span>3D view unavailable</span> : requested ? (
          ready ? (
            <button type="button" className="home-view-control" onClick={() => { setRequested(false); setReady(false); }}>
              Return to still view
            </button>
          ) : <span role="status">Loading 3D view</span>
        ) : (
          <button type="button" className="home-view-control" onClick={() => setRequested(true)}>
            Explore in 3D
          </button>
        )}
      </figcaption>
    </figure>
  );
}

const collections = [
  { title: 'All watches', description: 'Compare watches by case, dial, and strap.', link: '/allcollection' },
  { title: 'Gifts for her', description: 'Browse the gift collection.', link: '/giftsforher' },
  { title: 'Gifts for him', description: 'Browse the gift collection.', link: '/giftsforhim' },
];

const highlights = [
  { tag: 'Movement', title: 'What powers the watch', description: 'Check the movement on the product page before choosing a watch.' },
  { tag: 'Fit', title: 'How it sits on the wrist', description: 'Compare case sizes, bracelet styles, and strap options.' },
  { tag: 'Dial', title: 'How it reads at a glance', description: 'Look at the hands, markers, and contrast in the product photos.' },
];

const materials = [
  { title: 'Steel', description: 'Look at how brushed and polished surfaces catch the light.' },
  { title: 'Crystal', description: 'Check the product specifications for the crystal used on each watch.' },
  { title: 'Leather', description: 'Compare strap textures and colors in the product gallery.' },
  { title: 'Movement', description: 'Check the individual watch listing for its movement and specifications.' },
];

const stories = [
  { title: 'Design notes', description: 'Read about the studio and its approach to watch design.', link: '/about' },
  { title: 'Choosing a watch', description: 'Compare the watches in the current collection.', link: '/allcollection' },
  { title: 'About Chronix', description: 'Get to know the workshop behind the storefront.', link: '/about' },
];

export default function Home() {
  const addItem = useCartStore((state) => state.addItem);
  const [dbProducts, setDbProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(false);

  useEffect(() => {
    const q = query(collection(db, 'products'), orderBy('createdAt', 'desc'), limit(8));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        setDbProducts(snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() })));
        setLoading(false);
      },
      () => { setCatalogError(true); setLoading(false); }
    );

    return () => unsubscribe();
  }, []);

  const newArrivals = useMemo(() => dbProducts.slice(0, 4), [dbProducts]);

  return (
    <div className="home">
      <section className="home-hero" aria-labelledby="home-hero-heading">
        <div className="container home-hero__grid">
          <div className="home-hero__copy">
            <p className="home-eyebrow">Chronix watch collection</p>
            <h1 id="home-hero-heading" className="home-hero__title">Watches built to be worn</h1>
            <p className="home-lead">
              Explore everyday watches and compare the details that matter on the wrist.
            </p>
            <div className="home-hero__actions">
              <Link to="/allcollection" className="btn-chronix btn-chronix-primary">Explore the collection</Link>
              <Link to="/about" className="home-hero__link">
                Meet the workshop <HiArrowLongRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <WatchStage />
        </div>
      </section>

      <section className="home-section home-collections" aria-label="Watch collections">
        <div className="container home-stat-grid">
          {collections.map(({ title, description, link }) => (
            <Link key={link} to={link} className="home-collection-link">
              <span>{title}<HiArrowLongRight size={18} aria-hidden="true" /></span>
              <small>{description}</small>
            </Link>
          ))}
        </div>
      </section>

      <NewArrivals products={newArrivals} loading={loading} unavailable={catalogError} addItem={addItem} />

      <section className="story-section">
        <div className="container">
          <div className="story-grid">
            <div className="story-image">
              <img src="/assets/images/mechanism.png" alt="Close-up of a watch movement" loading="lazy" />
            </div>
            <div className="story-content">
              <p className="tag">From the workshop</p>
              <h2>Inside the watch</h2>
              <p>
                Look closer at the movement, dial, and hands that give a watch its character.
              </p>
              <Link to="/about" className="subtle-link">Read about the workshop <HiArrowLongRight size={18} aria-hidden="true" /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="story-section">
        <div className="container">
          <div className="story-grid reverse">
            <div className="story-content">
              <p className="tag">Materials and finishes</p>
              <h2>Details you can see</h2>
              <p>
                A finish can change how a watch looks and feels on the wrist. Use the product gallery and specifications to compare individual pieces.
              </p>
            </div>
            <div className="story-image">
              <img src="/assets/images/watchmaker.png" alt="Watchmaker working at a bench" loading="lazy" />
            </div>
          </div>
        </div>
      </section>

      <section className="home-section">
        <div className="container">
          <div className="home-section__header">
            <p className="home-eyebrow">Why Chronix</p>
            <h2>What to look for on the wrist</h2>
            <p className="home-lead">
              Start with the details you will notice every day.
            </p>
          </div>
          <div className="home-highlight-grid">
            {highlights.map((item) => (
              <article key={item.title} className="home-highlight-card">
                <span className="tag">{item.tag}</span>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section">
        <div className="container">
          <div className="home-section__header">
            <p className="home-eyebrow">Materials</p>
            <h2>A closer look at materials</h2>
            <p className="home-lead">Use each watch’s product page to confirm its materials and finish.</p>
          </div>
          <div className="home-material-grid">
            {materials.map((item) => (
              <article key={item.title} className="home-material-card">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section home-stories">
        <div className="container">
          <div className="home-section__header">
            <p className="home-eyebrow">Notes from the bench</p>
            <h2>Notes from the workshop</h2>
          </div>
          <div className="home-stories__grid">
            {stories.map((story) => (
              <article key={story.title} className="home-story-card">
                <h3>{story.title}</h3>
                <p>{story.description}</p>
                <Link to={story.link} className="subtle-link">
                  Keep reading <HiArrowLongRight size={18} />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section home-cta">
        <div className="container">
          <div className="cta-card">
            <p className="home-eyebrow">Ready when you are</p>
            <h2>Find your next watch</h2>
            <p className="home-lead">
              Explore the collection or get to know the studio.
            </p>
            <div className="home-hero__actions home-hero__actions--center">
              <Link to="/about" className="btn-chronix btn-gold">
                About the workshop
              </Link>
              <Link to="/allcollection" className="home-hero__link">
                Browse the catalog <HiArrowLongRight size={20} />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}


