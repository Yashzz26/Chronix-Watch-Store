import { displayUnitPrice } from '../utils/orderAmounts';
import SkeletonCard from '../components/ui/SkeletonCard';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { HiAdjustmentsHorizontal, HiXMark } from 'react-icons/hi2';
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import useCartStore from '../store/cartStore';
import CatalogCard from '../components/CatalogCard';
import toast from 'react-hot-toast';

const sorts = [['default', 'Newest'], ['price-low', 'Price, low to high'], ['price-high', 'Price, high to low'], ['rating', 'Top rated']];
const price = product => displayUnitPrice(product, product.variants?.[0]);

function Filters({ prefix, options, filters, update, fixedCategory }) {
  return (
    <div className="ledger-filters">
      {!fixedCategory && <label htmlFor={prefix + 'cat'}>Category<select id={prefix + 'cat'} value={filters.cat} onChange={e => update('cat', e.target.value)}>
        <option value="All">All categories</option>{options.categories.map(value => <option key={value}>{value}</option>)}
      </select></label>}
      {options.brands.length > 0 && <label htmlFor={prefix + 'brand'}>Brand<select id={prefix + 'brand'} value={filters.brand} onChange={e => update('brand', e.target.value)}>
        <option value="">All brands</option>{options.brands.map(value => <option key={value}>{value}</option>)}
      </select></label>}
      <div className="ledger-price-filter">
        <label>Min price (₹)<input type="number" min="0" value={filters.min} onChange={e => update('min', e.target.value)} /></label>
        <label>Max price (₹)<input type="number" min="0" value={filters.max} onChange={e => update('max', e.target.value)} /></label>
      </div>
      <label>Sort by<select value={filters.sort} onChange={e => update('sort', e.target.value)}>
        {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
  );
}

export default function Products({ filterCategory }) {
  const [params, setParams] = useSearchParams();
  const [catalog, setCatalog] = useState({ products: [], status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const drawer = useRef(null);
  const addItem = useCartStore(state => state.addItem);
  useEffect(() => onSnapshot(query(collection(db, 'products'), orderBy('createdAt', 'desc')),
    snapshot => setCatalog({ status: 'ready', products: snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) }),
    () => setCatalog({ status: 'error', products: [] })
  ), [attempt]);

  const filters = Object.fromEntries(['cat', 'brand', 'min', 'max', 'sort'].map(key => [key, params.get(key) || ({cat:'All',sort:'default'}[key] || '')]));
  const category = filterCategory || filters.cat;
  const unique = field => [...new Set(catalog.products.map(product => product[field]).filter(value => typeof value === 'string' && value.trim()))].sort();
  const options = { categories: unique('category'), brands: unique('brand') };
  const filtered = catalog.products.filter(product =>
    (category === 'All' || product.category === category) &&
    (!filters.brand || product.brand === filters.brand) &&
    (!filters.min || price(product) >= Number(filters.min)) &&
    (!filters.max || price(product) <= Number(filters.max)));
  if (filters.sort === 'price-low') filtered.sort((a, b) => price(a) - price(b));
  if (filters.sort === 'price-high') filtered.sort((a, b) => price(b) - price(a));
  if (filters.sort === 'rating') filtered.sort((a, b) => Number(b.avgRating || 0) - Number(a.avgRating || 0));
  const pageCount = Math.ceil(filtered.length / 9);
  const page = Math.max(1, Math.min(pageCount || 1, Math.floor(Number(params.get('page'))) || 1));
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next, { preventScrollReset: true });
  }
  const reset = () => setParams({});
  const add = product => {
    const variant = product.variants?.[0];
    addItem({
      ...product,
      price: displayUnitPrice(product, variant),
      dealPrice: null,
      availableStock: variant ? variant.stock : product.stock,
      variants: variant ? { size: variant.dialSize, color: variant.colorName, strap: variant.strap, sku: variant.sku } : null
    });
    toast.success('Added to bag');
  };
  return (
    <div className="container ledger-page">
      <header className="ledger-heading"><p>Chronix collection</p><h1>{filterCategory || 'Every reference'}</h1>
        <p>Compare watches by their case, dial and bracelet.</p></header>
      <div className="ledger-catalog">
        <aside className="ledger-sidebar" aria-label="Collection filters"><Filters prefix="catalog-" options={options} filters={filters} update={update} fixedCategory={filterCategory} /></aside>
        <section aria-label="Watches">
          <div className="ledger-toolbar">
            <p role="status">{catalog.status === 'ready' ? `${filtered.length} watches` : catalog.status === 'loading' ? 'Loading watches' : 'Collection unavailable'}</p>
            <button type="button" className="ledger-button ledger-mobile-filter" aria-haspopup="dialog" onClick={() => drawer.current.showModal()}><HiAdjustmentsHorizontal aria-hidden="true" /> Filters</button>
          </div>
          {catalog.status === 'error' ? <div className="ledger-state"><p role="alert">The collection could not load.</p><button className="ledger-button" onClick={() => { setCatalog({ status: 'loading', products: [] }); setAttempt(value => value + 1); }}>Try again</button></div> :
            catalog.status === 'loading' ? <div className="ledger-grid" aria-hidden="true">{Array.from({length: 6}, (_, index) => <SkeletonCard key={index} />)}</div> :
            filtered.length ? <div className="ledger-grid">{filtered.slice((page - 1) * 9, page * 9).map(product => <CatalogCard key={product.id} product={product} onAdd={add} />)}</div> :
            <div className="ledger-state"><p>{catalog.products.length ? 'No watches match these filters.' : 'There are no watches in the collection yet.'}</p>{(filters.brand || filters.min || filters.max || (!filterCategory && filters.cat !== 'All')) && <button className="ledger-button" onClick={reset}>Clear filters</button>}</div>}
          {pageCount > 1 && <nav className="ledger-pages" aria-label="Collection pages">
            {Array.from({length: pageCount}, (_, index) => <button key={index} className="ledger-button" aria-current={page === index + 1 ? 'page' : undefined} onClick={() => { update('page', index + 1); window.scrollTo({top:0,behavior:'instant'}); }}>{index + 1}</button>)}
          </nav>}
        </section>
      </div>
      <dialog ref={drawer} className="ledger-dialog" aria-labelledby="catalog-filter-heading">
        <div className="ledger-toolbar"><h2 id="catalog-filter-heading">Filters</h2><button className="ledger-button" aria-label="Close filters" onClick={() => drawer.current.close()}><HiXMark size={18} /></button></div>
        <Filters prefix="drawer-" options={options} filters={filters} update={update} fixedCategory={filterCategory} />
        <div className="ledger-pages"><button className="ledger-button" onClick={reset}>Clear filters</button><button className="ledger-button ledger-primary" onClick={() => drawer.current.close()}>Show {filtered.length} watches</button></div>
      </dialog>
    </div>
  );
}
