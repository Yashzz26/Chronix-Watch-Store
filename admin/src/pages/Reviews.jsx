import OperationsDialog from '../components/OperationsDialog';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { collection, getDocs, query, orderBy, doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiCall } from '../lib/apiHelper';
import { HiOutlineTrash } from 'react-icons/hi';
import toast from 'react-hot-toast';

const Reviews = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [rating, setRating] = useState('');
  const [removing, setRemoving] = useState(null);
  const [expandedId, setExpandedId] = useState(null);

  const { data: reviews = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: async () => {
      const snapshot = await getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc')));
      const revs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const enrichedRevs = await Promise.all(revs.map(async (r) => {
        try {
          const pDoc = await getDoc(doc(db, 'products', r.productId));
          return { ...r, productName: pDoc.exists() ? pDoc.data().name : 'Unknown Piece' };
        } catch {
          return { ...r, productName: 'Archived Piece' };
        }
      }));
      return enrichedRevs;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => apiCall('delete', `/api/reviews/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries(['admin-reviews']);
      setRemoving(null);
      toast.success('Review removed');
    },
    onError: () => toast.error('Delete failed')
  });

  if (isError) return <div className="ops-page"><p role="alert">Reviews could not load. <button className="btn btn-obsidian" onClick={() => refetch()}>Try again</button></p></div>;
  if (isLoading) return (
    <div className="d-flex align-items-center justify-content-center" style={{ height: '300px' }}>
      <div className="spinner-border" role="status" aria-label="Loading reviews" style={{ color: '#D97706' }} />
    </div>
  );

  const LIMIT = 70;
  const visible = reviews.filter(review => (!rating || Number(review.rating) === Number(rating)) &&
    [review.comment, review.productName, review.userName].some(value => String(value || '').toLowerCase().includes(search.trim().toLowerCase())));

  return (
    <div className="ops-page">
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontFamily: 'DM Sans, sans-serif', fontWeight: 700, fontSize: '1.6rem', color: '#111827', marginBottom: '4px' }}>Reviews</h1>
        <p style={{ color: '#6B7280', fontSize: '14px', margin: 0 }}>Read and moderate product reviews.</p>
      </div>

      <div className="ops-toolbar mb-3">
        <label>Search reviews<input type="search" className="form-control" value={search} onChange={event => setSearch(event.target.value)} /></label>
        <label>Rating<select className="form-select" value={rating} onChange={event => setRating(event.target.value)}>
          <option value="">All ratings</option>{[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5</option>)}
        </select></label>
      </div>
      <div className="ops-panel">
        <div className="ops-scroll" tabIndex={0} role="region" aria-label="Review table">
          <table className="table table-chronix align-middle mb-0">
            <thead>
              <tr>
                {['Patron', 'Timepiece', 'Rating', 'Review', 'Date', 'Actions'].map(h => (
                  <th key={h} className="ps-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(r => {
                const isExpanded = expandedId === r.id;
                const isLong = (r.comment || '').length > LIMIT;
                const displayComment = isExpanded || !isLong
                  ? r.comment
                  : `${r.comment.slice(0, LIMIT)}…`;

                return (
                  <tr key={r.id} className="review-row">
                    <td className="ps-4">
                      <p style={{ fontSize: '14px', fontWeight: 600, color: '#111827', margin: '0 0 2px' }}>{r.userName}</p>
                      <p style={{ fontSize: '10px', fontFamily: 'DM Mono, monospace', color: '#D1D5DB', margin: 0 }}>
                        REV-{r.id.slice(0, 8).toUpperCase()}
                      </p>
                    </td>
                    <td>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {r.productName}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                        <span>{r.rating == null ? 'Unavailable' : `${r.rating} / 5`}</span>
                      </div>
                    </td>
                    <td style={{ minWidth: '200px', maxWidth: '300px' }}>
                      <p style={{ fontSize: '13px', color: '#6B7280', margin: '0 0 2px', fontStyle: 'italic' }}>
                        "{displayComment}"
                      </p>
                      {isLong && (
                        <button
                          aria-expanded={isExpanded} onClick={() => setExpandedId(isExpanded ? null : r.id)}
                          style={{ border: 'none', background: 'transparent', color: '#D97706', fontSize: '12px', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                        >
                          {isExpanded ? '← Less' : 'Read more →'}
                        </button>
                      )}
                    </td>
                    <td style={{ color: '#9CA3AF', fontSize: '12px' }}>
                      {r.createdAt ? new Date(r.createdAt.toDate?.() ?? r.createdAt).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="pe-4 text-end">
                      <button
                        onClick={() => { deleteMutation.reset(); setRemoving(r); }}
                        aria-label={`Remove review for ${r.productName}`}
                        style={{ width: 34, height: 34, border: 'none', background: '#F3F4F6', color: '#6B7280', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'background-color 120ms, color 120ms' }}
                        onMouseEnter={e => { e.currentTarget.style.background = '#FEE2E2'; e.currentTarget.style.color = '#991B1B'; }}
                        onMouseLeave={e => { e.currentTarget.style.background = '#F3F4F6'; e.currentTarget.style.color = '#6B7280'; }}
                      >
                        <HiOutlineTrash size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length === 0 && (
            <div style={{ padding: '48px', textAlign: 'center', color: '#D1D5DB', fontStyle: 'italic', fontSize: '14px' }}>
              {reviews.length ? 'No reviews match the filters.' : 'No reviews submitted yet.'}
            </div>
          )}
        </div>
      </div>
      {removing && <OperationsDialog labelledBy="review-remove" onClose={() => { if (!deleteMutation.isPending) setRemoving(null); }}>
        <h2 id="review-remove">Remove review</h2><p>The review for {removing.productName} will be removed.</p>
        {deleteMutation.isError && <p role="alert">The review could not be removed.</p>}
        <div className="ops-toolbar"><button className="btn btn-obsidian" autoFocus disabled={deleteMutation.isPending} onClick={() => setRemoving(null)}>Cancel</button>
          <button className="btn btn-danger" disabled={deleteMutation.isPending} onClick={() => deleteMutation.mutate(removing.id)}>{deleteMutation.isPending ? 'Removing…' : 'Remove review'}</button></div>
      </OperationsDialog>}
    </div>
  );
};

export default Reviews;
