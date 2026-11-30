import SkeletonCard from '../components/ui/SkeletonCard';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import CatalogCard from '../components/CatalogCard';

const backendUrl = import.meta.env.VITE_BACKEND_URL;

function SearchForm({ keyword, submit }) {
  const [input, setInput] = useState(keyword);
  return <form className="ledger-search" role="search" onSubmit={event => { event.preventDefault(); submit(input.trim()); }}>
    <label>Search watches<input type="search" value={input} onChange={event => setInput(event.target.value)} /></label>
    <button className="ledger-button ledger-primary" type="submit">Search</button>
  </form>;
}

export default function Search() {
  const [params, setParams] = useSearchParams();
  const keyword = (params.get('q') || '').trim();
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = result?.keyword === keyword && result.attempt === attempt ? result : null;
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ limit: '48' });
    if (keyword) query.set('keyword', keyword);
    fetch(`${backendUrl}/api/products?${query}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Search unavailable');
        const data = await response.json();
        if (!controller.signal.aborted) setResult({ keyword, attempt, products: Array.isArray(data.products) ? data.products : [] });
      })
      .catch(() => { if (!controller.signal.aborted) setResult({ keyword, attempt, error: true }); });
    return () => controller.abort();
  }, [keyword, attempt]);

  return <div className="container ledger-page">
    <header className="ledger-heading"><p>Chronix collection</p><h1>Find a watch</h1></header>
    <SearchForm key={keyword} keyword={keyword} submit={value => value === keyword ? setAttempt(current => current + 1) : setParams(value ? { q:value } : {})} />
    <div className="ledger-toolbar"><h2>{keyword ? `Results for “${keyword}”` : 'Browse the catalog'}</h2><p role="status">{!current ? 'Searching' : current.products ? `${current.products.length} watches` : ''}</p></div>
    {!current ? <div className="ledger-grid" aria-hidden="true">{Array.from({length:6}, (_, index) => <SkeletonCard key={index} />)}</div> :
    current.error ? <div className="ledger-state"><p role="alert">Search could not load.</p><button className="ledger-button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div> :
    current.products.length ? <div className="ledger-grid">{current.products.map(product => <CatalogCard key={product.id} product={product} />)}</div> :
    <div className="ledger-state">{keyword ? 'No watches match your search. Try another term.' : 'There are no watches to show yet.'}</div>}
  </div>;
}
