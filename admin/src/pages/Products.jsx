import OperationsDialog from '../components/OperationsDialog';
import { createElement, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation} from '@tanstack/react-query';
import { collection, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiCall } from '../lib/apiHelper';
import { 
  HiOutlinePlus, HiOutlinePencil, HiOutlineTrash, 
  HiOutlineSearch
} from 'react-icons/hi';
import toast from 'react-hot-toast';


const Categories = ['Analog', 'Smart Watch', 'Luxury', 'Gifts for Him', 'Gifts for Her', 'Limited Edition'];
const Tabs = ['All', 'Active', 'Out of Stock'];

const Products = () => {
  const navigate = useNavigate();
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sort, setSort] = useState('recent');
  const [activeTab, setActiveTab] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState(new Set());

  useEffect(() => {
    // Fetch all products without orderBy to avoid hiding docs missing the field
    const q = query(collection(db, 'products'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allProducts = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      
      // Sort client-side: updatedAt desc, then createdAt desc
      allProducts.sort((a, b) => {
        const timeA = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
        const timeB = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
        return timeB - timeA;
      });

      setProducts(allProducts);
      setIsLoading(false);
    }, () => { setLoadError(true); setIsLoading(false); });
    return () => unsubscribe();
  }, [attempt]);

  const deleteMutation = useMutation({
    mutationFn: (id) => apiCall('delete', `/api/products/${id}`),
    onSuccess: () => { toast.success('Deleted'); setDeleteConfirm(null); },
    onError: () => toast.error('Delete failed')
  });

  const toggleSelection = (id) => setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => selectedIds.size === filteredProducts.length ? setSelectedIds(new Set()) : setSelectedIds(new Set(filteredProducts.map(p => p.id)));

  const filteredProducts = products.filter(p => {
    const matchesSearch = (p.name || '').toLowerCase().includes((searchQuery || '').toLowerCase());
    const stock = Number(p.stock) || 0;
    const matchesTab = activeTab === 'All' ? true : activeTab === 'Active' ? stock > 0 : stock === 0;
    return matchesSearch && matchesTab;
  });
  if (sort === 'name') filteredProducts.sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  if (sort === 'stock') filteredProducts.sort((a, b) => (Number(a.stock) || 0) - (Number(b.stock) || 0));

  if (loadError) return <div className="ops-page"><p role="alert">Inventory could not load.</p><button className="btn btn-obsidian" onClick={() => { setLoadError(false); setIsLoading(true); setAttempt(value => value + 1); }}>Try again</button></div>;
  return (
    <div className="ops-page">
      {/* Header */}
      <div className="ops-heading">
        <div>
          <h1 style={{ fontFamily: 'DM Sans, sans-serif', fontWeight: 700, fontSize: '1.6rem', color: '#111827', marginBottom: '4px' }}>
            Products <span style={{ color: '#9CA3AF', fontSize: '1.2rem' }}>({products.length})</span>
          </h1>
          <p style={{ color: '#6B7280', fontSize: '14px', margin: 0 }}>Manage your timepiece inventory.</p>
        </div>
        <button onClick={() => navigate('/products/new')} className="btn btn-amber d-flex align-items-center gap-2">
          <HiOutlinePlus size={18} /> Add Product
        </button>
      </div>

      <div className="ops-panel">
        {/* Filter Bar */}
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-center gap-3 p-3" style={{ borderBottom: '1px solid #F3F4F6' }}>
          <div className="d-flex gap-3">
            {Tabs.map(tab => (
              <button
                key={tab}
                aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}
                style={{
                  border: 'none', background: 'transparent', cursor: 'pointer',
                  fontSize: '12px', fontWeight: activeTab === tab ? 700 : 500,
                  color: activeTab === tab ? '#111827' : '#9CA3AF',
                  padding: '4px 0',
                  textTransform: 'uppercase', letterSpacing: '0.06em',
                  borderBottom: activeTab === tab ? '2px solid #111827' : '2px solid transparent',
                  transition: 'background-color 120ms, color 120ms',
                }}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="ops-toolbar">
            <div style={{ position: 'relative' }}>
              <HiOutlineSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF' }} size={15} />
              <input
                type="text"
                aria-label="Search products" placeholder="Search products"
                style={{
                  height: '40px', paddingLeft: '36px', paddingRight: '12px',
                  border: '1px solid #E5E7EB', borderRadius: '10px', fontSize: '13px',
                  background: '#FFFFFF', color: '#111827', width: 'min(100%, 220px)',
                }}
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onFocus={e => e.target.style.borderColor = '#111827'}
                onBlur={e => e.target.style.borderColor = '#E5E7EB'}
              />
            </div>
            <label className="d-flex align-items-center gap-2">Sort
              <select className="form-select" value={sort} onChange={event => setSort(event.target.value)}>
                <option value="recent">Recently updated</option><option value="name">Name</option><option value="stock">Lowest stock</option>
              </select>
            </label>
          </div>
        </div>

        {/* Table */}
        <div className="ops-scroll" tabIndex={0} role="region" aria-label="Inventory table">
          <table className="table table-chronix mb-0 align-middle">
            <thead>
              <tr>
                <th style={{ width: 40 }} className="ps-4">
                  <input type="checkbox" className="form-check-input cursor-pointer" style={{ borderColor: '#D1D5DB' }}
                    aria-label="Select all visible products" checked={selectedIds.size > 0 && selectedIds.size === filteredProducts.length} onChange={toggleAll} />
                </th>
                <th>Product</th>
                <th>Category</th>
                <th>Status</th>
                <th>Stock</th>
                <th className="text-end pe-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}><td colSpan={6} className="py-3 px-4">
                    <div className="placeholder-glow"><span className="placeholder col-12 rounded-2" style={{ height: 44, background: '#F3F4F6' }}></span></div>
                  </td></tr>
                ))
              ) : filteredProducts.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-5" style={{ color: '#D1D5DB', fontStyle: 'italic', fontSize: '14px' }}>No products match the current filters.</td></tr>
              ) : filteredProducts.map(p => (
                <tr key={p.id}>
                  <td className="ps-4">
                    <input type="checkbox" className="form-check-input cursor-pointer" style={{ borderColor: '#D1D5DB' }}
                      aria-label={`Select ${p.name}`} checked={selectedIds.has(p.id)} onChange={() => toggleSelection(p.id)} />
                  </td>
                  <td>
                    <div className="d-flex align-items-center gap-3">
                      <div style={{ width: 56, height: 56, borderRadius: '10px', border: '1px solid #E5E7EB', background: '#F9FAFB', padding: 6, flexShrink: 0 }}>
                        <img src={p.imageGallery?.[0] || ''} style={{ width: '100%', height: '100%', objectFit: 'contain' }} alt="" />
                      </div>
                      <div>
                        <span style={{ fontSize: '14px', fontWeight: 600, color: '#111827' }}>{p.name}</span>
                        {p.isOnDeal && <span style={{ display: 'block', fontSize: '11px', color: '#D97706', fontWeight: 600 }}>★ Deal — ₹{p.dealPrice?.toLocaleString('en-IN')}</span>}
                      </div>
                    </div>
                  </td>
                  <td style={{ color: '#6B7280', fontSize: '13px' }}>{p.category}</td>
                  <td>
                    {p.stock > 0
                      ? <span className="status-badge status-badge-active">Active</span>
                      : <span className="status-badge status-badge-cancelled">Out of Stock</span>}
                  </td>
                  <td>
                    <span style={{ fontWeight: 700, fontSize: '14px', color: p.stock > 5 ? '#065F46' : p.stock > 0 ? '#92400E' : '#991B1B' }}>{p.stock}</span>
                    <span style={{ color: '#9CA3AF', fontSize: '13px', marginLeft: 4 }}>units</span>
                  </td>
                  <td className="text-end pe-4">
                    <div className="d-flex justify-content-end gap-2">
                      {[
                        { icon: HiOutlinePencil, title: 'Edit', action: () => navigate(`/products/edit/${p.id}`), hoverBg: '#FEF3C7', hoverColor: '#92400E' },
                        { icon: HiOutlineTrash, title: 'Delete', action: () => { deleteMutation.reset(); setDeleteConfirm(p.id); }, hoverBg: '#FEE2E2', hoverColor: '#991B1B' },
                      ].map(({ icon: ActionIcon, title, action, hoverBg, hoverColor }) => (
                        <button
                          key={title} onClick={action} title={title} aria-label={`${title} ${p.name}`}
                          style={{ width: 36, height: 36, border: 'none', background: '#F3F4F6', color: '#6B7280', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 120ms, color 120ms' }}
                          onMouseEnter={e => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.color = hoverColor; }}
                          onMouseLeave={e => { e.currentTarget.style.background = '#F3F4F6'; e.currentTarget.style.color = '#6B7280'; }}
                        >
                          {createElement(ActionIcon, { size: 15, 'aria-hidden': true })}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {deleteConfirm && (
        <OperationsDialog labelledBy="delete-product-heading" onClose={() => { if (!deleteMutation.isPending) setDeleteConfirm(null); }}>
          <h2 id="delete-product-heading">Delete product</h2>
          <p>This action cannot be undone.</p>
          {deleteMutation.isError && <p role="alert">The product could not be deleted. Try again.</p>}
          <div className="ops-toolbar">
            <button autoFocus disabled={deleteMutation.isPending} onClick={() => setDeleteConfirm(null)} className="btn btn-obsidian">Cancel</button>
            <button disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate(deleteConfirm)} className="btn btn-danger">{deleteMutation.isPending ? 'Deleting…' : 'Delete product'}</button>
          </div>
        </OperationsDialog>
      )}
    </div>
  );
};

export default Products;
