import AccountDialog from '../components/AccountDialog';
import { readStoredAmounts } from '../utils/orderAmounts';
import { formatRupees } from '../utils/formatRupees';
import './accountLedger.css';
import { useState, useEffect, useCallback } from 'react';
import { motion as Motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { 
  HiOutlineShoppingBag, 
  HiOutlineClock, 
  HiOutlineCheckCircle, 
  HiOutlineTruck, 
  HiOutlineXCircle,
  HiOutlineCreditCard,
  HiOutlineBanknotes,
  HiOutlineDocumentText
} from 'react-icons/hi2';
import { auth } from '../lib/firebase';
import useAuthStore from '../store/authStore';
import useCartStore from '../store/cartStore';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

const StatusBadge = ({ status }) => {
  const configs = {
    pending: { color: '#B45309', bg: '#FEF3C7', icon: <HiOutlineClock /> },
    paid: { color: '#059669', bg: '#D1FAE5', icon: <HiOutlineCheckCircle /> },
    shipped: { color: '#2563EB', bg: '#DBEAFE', icon: <HiOutlineTruck /> },
    delivered: { color: '#7C3AED', bg: '#EDE9FE', icon: <HiOutlineCheckCircle /> },
    cancelled: { color: '#DC2626', bg: '#FEE2E2', icon: <HiOutlineXCircle /> }
  };
  const config = configs[status] || configs.pending;

  return (
    <div className="d-flex align-items-center gap-1 px-3 py-1 rounded-pill" style={{ backgroundColor: config.bg, color: config.color, fontSize: '0.6rem', fontWeight: 700, textTransform: 'uppercase' }}>
      {config.icon}
      <span>{String(status || 'Unavailable').replaceAll('_', ' ')}</span>
    </div>
  );
};

export default function Orders() {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const [loadError, setLoadError] = useState(false);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedOrderId, setExpandedOrderId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const { user } = useAuthStore();
  const [cancelLoadingId, setCancelLoadingId] = useState(null);
  const [returnLoadingId, setReturnLoadingId] = useState(null);
  const [returnModalOrder, setReturnModalOrder] = useState(null);
  const [returnForm, setReturnForm] = useState({ reason: '', description: '' });
  const [returnFormError, setReturnFormError] = useState(null);
  const backendUrl = import.meta.env.VITE_BACKEND_URL;
  const { addItem } = useCartStore();

  const updateOrderState = useCallback((orderId, updates) => {
    setOrders(prev =>
      prev.map(order => (order.id === orderId ? { ...order, ...updates } : order))
    );
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!auth.currentUser) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(`${backendUrl}/api/orders/my`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch orders');
      }
      // Bug #5 fix: sort orders by date, newest first
      const sorted = (data.orders || []).sort((a, b) => {
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });
      setOrders(sorted);
    } catch (error) {
      console.error('Fetch orders error:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [backendUrl]);

  useEffect(() => {
    if (user) fetchOrders();
  }, [user, fetchOrders]);

  // Bug #3 fix: Reorder handler — adds items back to cart
  const handleReorder = (order) => {
    if (!order?.items?.length) {
      toast.error('No items to reorder');
      return;
    }
    order.items.forEach(item => {
      addItem({
        id: item.productId || item.id,
        name: item.name,
        price: item.priceAtPurchase || item.dealPrice || item.price || 0,
        dealPrice: item.dealPrice || null,
        imageGallery: item.image ? [item.image] : (item.imageGallery || []),
        category: item.category || '',
        qty: item.qty || 1,
        variants: item.selectedVariant || null,
      });
    });
    toast.success(`${order.items.length} item(s) added to cart`);
    navigate('/cart');
  };

  const returnReasons = [
    'Damaged product',
    'Wrong item received',
    'Not as described',
    'Quality issues',
    'Other'
  ];

  const handleCancelOrder = async (order) => {
    if (!auth.currentUser) return;
    setCancelLoadingId(order.id);
    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(`${backendUrl}/api/orders/${order.id}/cancel`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to cancel order');
      }
      toast.success(data.message || 'Order cancelled');
      updateOrderState(order.id, {
        status: 'cancelled',
        cancelledAt: new Date().toISOString()
      });
    } catch (error) {
      toast.error(error.message || 'Unable to cancel order');
    } finally {
      setCancelLoadingId(null);
    }
  };

  const openReturnModal = (order) => {
    setReturnForm({ reason: '', description: '' });
    setReturnFormError(null);
    setReturnModalOrder(order);
  };

  const handleReturnSubmit = async (event) => {
    event.preventDefault();
    if (!returnModalOrder) return;
    if (!returnForm.reason) {
      setReturnFormError('Select a reason for the return.');
      return;
    }
    if (!auth.currentUser) return;
    setReturnFormError(null);
    setReturnLoadingId(returnModalOrder.id);
    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(`${backendUrl}/api/orders/${returnModalOrder.id}/return`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(returnForm)
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Unable to submit return request');
      }
      toast.success('Return request submitted');
      updateOrderState(returnModalOrder.id, {
        returnRequested: true,
        returnStatus: 'pending',
        returnReason: returnForm.reason,
        returnDescription: returnForm.description,
        returnRequestedAt: new Date().toISOString()
      });
      setReturnModalOrder(null);
    } catch (error) {
      toast.error(error.message || 'Unable to submit return request');
    } finally {
      setReturnLoadingId(null);
    }
  };

  const filteredOrders = orders.filter(order => {
    const matchesSearch = order.id.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: orders.length,
    pending: orders.filter(o => o.status === 'pending').length,
    completed: orders.filter(o => ['delivered', 'paid'].includes(o.status)).length
  };

  const toggleExpand = (id) => {
    setExpandedOrderId(expandedOrderId === id ? null : id);
  };

  if (loadError) return <section className="container account-ledger"><h1>Orders</h1><p role="alert">Your orders could not load.</p><button className="ledger-button" onClick={fetchOrders}>Try again</button></section>;
  if (loading) {
    return (
      <div className="container py-5 my-5 text-center">
        <div className="spinner-border text-gold" role="status">
          <span className="visually-hidden">Loading...</span>
        </div>
      </div>
    );
  }

  return (
    <>
    <div className="orders-standalone-page py-5">
      <style>{`
        .orders-standalone-page { background: var(--bg); min-height: 100vh; padding-top: 100px; color: var(--t1); font-family: var(--font-body); }
        .order-card { border-radius: 20px; border: 1px solid var(--border); background: #fff; transition: border-color 120ms; }
        .order-card:hover { border-color: var(--gold); transform: translateY(-3px); box-shadow: 0 15px 40px rgba(0,0,0,0.03); }
        .order-card-header { padding: 30px 40px; }
        .order-card-detail { background: var(--bg-2); padding: 40px; border-top: 1px solid var(--border); }
        .action-btn { font-size: 0.65rem; font-weight: 700; padding: 8px 12px; border-radius: 8px; transition: background-color 120ms, color 120ms, border-color 120ms; white-space: nowrap; }
        .action-btn-primary { background: var(--t1); color: #fff; border: 1px solid var(--t1); }
        .action-btn-primary:hover { background: #000; transform: translateY(-1px); }
        .action-btn-outline { background: transparent; color: var(--t2); border: 1px solid var(--border); }
        .action-btn-outline:hover { background: var(--bg-2); border-color: var(--t1); }
        
        .invoice-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          background: transparent;
          border: 1.5px solid var(--border, #E0DED9);
          border-radius: 6px;
          font-size: 0.75rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.1em;
          color: var(--t2, #444444);
          cursor: pointer;
          transition: color 120ms, border-color 120ms;
        }
        .invoice-btn:hover {
          border-color: var(--gold, #D4AF37);
          color: var(--gold, #D4AF37);
          background: rgba(212,175,55,0.04);
        }
        
        .input-refined { width: 100%; border: 1px solid var(--border); border-radius: 14px; padding: 14px 20px; font-size: 0.95rem; background: #fff; outline: none; transition: var(--transition); color: var(--t1); }
        .input-refined:focus { border-color: var(--gold); box-shadow: 0 0 15px rgba(212,175,55,0.05); }
        .modal-card { background: #fff; width: min(480px, 92%); border-radius: 20px; padding: 32px; box-shadow: 0 40px 70px rgba(0,0,0,0.2); max-height: 90vh; overflow-y: auto; }
        .modal-card select,
        .modal-card textarea { width: 100%; border: 1px solid var(--border); border-radius: 12px; padding: 12px; font-size: 0.9rem; }
        .modal-card textarea { min-height: 120px; resize: vertical; }
        .modal-actions { display: flex; gap: 12px; justify-content: flex-end; margin-top: 12px; }

        @media (max-width: 768px) {
          .order-card-header { padding: 24px; }
          .order-card-detail { padding: 24px; }
        }
      `}</style>

      <div className="container" style={{ maxWidth: 1100 }}>
        {/* Header Section */}
        <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end mb-5 pb-4 border-bottom border-border">
          <div>
            <h1 className="font-display display-4 text-t1 mb-2">Orders</h1>
            <p className="text-t3 tracking-widest text-uppercase m-0" style={{ fontSize: '0.75rem' }}>Track and manage your orders</p>
          </div>
          <div className="d-flex gap-4 mt-4 mt-md-0">
            <div className="text-center">
              <span className="h3 m-0 fw-bold">{stats.total}</span>
              <p className="x-small text-t3 uppercase tracking-widest m-0">Total</p>
            </div>
            <div className="text-center border-start border-border ps-4">
              <span className="h3 m-0 fw-bold text-warning">{stats.pending}</span>
              <p className="x-small text-t3 uppercase tracking-widest m-0">Pending</p>
            </div>
            <div className="text-center border-start border-border ps-4">
              <span className="h3 m-0 fw-bold text-success">{stats.completed}</span>
              <p className="x-small text-t3 uppercase tracking-widest m-0">Completed</p>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="row g-3 mb-5">
          <div className="col-md-9">
             <input 
               type="text" 
               className="input-refined" 
               placeholder="Search by Order ID..." 
               value={searchQuery}
               onChange={e => setSearchQuery(e.target.value)}
             />
          </div>
          <div className="col-md-3">
             <select className="input-refined" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="all">All Orders</option>
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="shipped">Shipped</option>
                <option value="delivered">Delivered</option>
             </select>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <div className="text-center py-5 rounded-4 bg-white border border-border">
            <HiOutlineShoppingBag size={80} className="text-t3 opacity-10 mb-4" />
            <h3 className="text-t2">No matching orders</h3>
            <p className="text-t3 mb-4">No orders match your current filter.</p>
            <button onClick={() => { setSearchQuery(''); setStatusFilter('all'); }} className="btn-gold px-5 py-2">Reset filters</button>
          </div>
        ) : (
          <div className="d-flex flex-column gap-5">
            {filteredOrders.map((order) => (
              <Motion.div
                key={order.id}
                layout
                initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={`order-card overflow-hidden ${expandedOrderId === order.id ? 'expanded' : ''}`}
              >
                {/* Header View — Bug #4 fix: click to expand/collapse */}
                <div className="order-card-header" onClick={() => toggleExpand(order.id)} style={{ cursor: 'pointer' }}>
                  <div className="row align-items-center g-4">
                    <div className="col-lg-4">
                      <div className="d-flex align-items-center gap-4">
                        <div className="bg-bg-2 rounded-4 p-2 border border-border" style={{ width: 80, height: 80 }}>
                          <img src={order.items?.[0]?.image || order.items?.[0]?.imageGallery?.[0]} alt="" className="w-100 h-100 object-fit-contain" />
                        </div>
                        <div>
                          <h4 className="h5 m-0 fw-bold">{order.items?.[0]?.name}</h4>
                          <span className="small text-t3 font-mono opacity-50 d-block mt-1">ID: {order.id.toUpperCase()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="col-lg-4 text-lg-center">
                       <div className="d-inline-flex flex-column align-items-center gap-2">
                          <StatusBadge status={order.status} />
                          {order.returnStatus && (
                            <span className="x-small text-uppercase fw-bold" style={{ color: '#6D28D9' }}>
                              Return {order.returnStatus}
                            </span>
                          )}
                          <span className="small text-t3 mt-1 fw-medium">Ordered on {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                       </div>
                    </div>

                    <div className="col-lg-4 text-lg-end">
                       <div>
                          <p className="h4 m-0 fw-bold mb-3 font-mono">{formatRupees(readStoredAmounts(order).total)}</p>
                          <div className="d-flex justify-content-lg-end gap-2 flex-wrap" onClick={e => e.stopPropagation()}>
                             <button className="action-btn action-btn-primary" onClick={() => navigate(`/invoice/${order.id}`)}>
                               View Invoice
                             </button>
                             {order.status === 'delivered' && (
                               <button className="action-btn action-btn-outline" onClick={() => handleReorder(order)}>
                                 Reorder
                               </button>
                             )}
                             {['pending', 'paid'].includes(order.status) && (
                               <button
                                 className="action-btn action-btn-outline text-danger border-danger border-opacity-25"
                                 onClick={() => handleCancelOrder(order)}
                                 disabled={cancelLoadingId === order.id}
                               >
                                 {cancelLoadingId === order.id ? 'Cancelling...' : 'Cancel Order'}
                               </button>
                             )}
                             {order.status === 'delivered' && !order.returnRequested && (
                               <button
                                 className="action-btn action-btn-outline"
                                 onClick={() => openReturnModal(order)}
                                 disabled={returnLoadingId === order.id}
                               >
                                 Request Return
                               </button>
                             )}
                          </div>
                       </div>
                    </div>
                  </div>
                </div>

                {/* Details View */}
                <AnimatePresence>
                  {expandedOrderId === order.id && (
                    <Motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="order-card-detail">
                       <div className="row g-5">
                          <div className="col-lg-7">
                             <h5 className="section-label mb-4 opacity-50">Items</h5>
                             <div className="d-flex flex-column gap-3">
                                {order.items.map((item, idx) => (
                                  <div key={idx} className="d-flex align-items-center justify-content-between p-3 bg-white rounded-3 border border-border border-opacity-50 transition-all hover:border-gold">
                                     <div className="d-flex align-items-center gap-4">
                                        <img src={item.image || item.imageGallery?.[0]} style={{ width: 50 }} alt="" />
                                        <div>
                                           <p className="m-0 fw-bold">{item.name}</p>
                                           <span className="small text-t3 opacity-50">Quantity: {item.qty} | Model Ref: CH-{idx+102}</span>
                                        </div>
                                     </div>
                                     <span className="fw-bold font-mono">{formatRupees(item.priceAtPurchase != null ? Math.round(Number(item.priceAtPurchase) * 100) * item.qty / 100 : null)}</span>
                                  </div>
                                ))}
                             </div>
                          </div>
                          <div className="col-lg-5">
                             <div className="mb-5">
                                <h5 className="section-label mb-3 opacity-50">Delivery details</h5>
                                <div className="p-4 bg-white rounded-4 border border-border border-opacity-50">
                                   <p className="mb-2 text-t1 fw-bold h6">{order.address?.fullName || user?.name || 'Authorized Recipient'}</p>
                                   <p className="small text-t3 mb-0">{order.address?.address}, {order.address?.city}</p>
                                   <p className="small text-t3 mb-0">{order.address?.zip} • Contact: {order.address?.phone}</p>
                                </div>
                             </div>
                             <div>
                                <h5 className="section-label mb-3 opacity-50">Payment</h5>
                                <div className="p-4 bg-white rounded-4 border border-border border-opacity-50 d-flex align-items-center gap-4">
                                   <div className="bg-bg-2 p-3 rounded-circle text-gold border border-border">
                                      {order.paymentMethod === 'online' ? <HiOutlineCreditCard size={24} /> : <HiOutlineBanknotes size={24} />}
                                   </div>
                                   <div>
                                      <p className="small fw-bold m-0 text-uppercase tracking-widest">{order.paymentMethod === 'online' ? 'Online payment' : 'Cash on delivery'}</p>
                                      <span className="x-small text-t3 opacity-50">Status: Confirmed</span>
                                   </div>
                                </div>
                             </div>
                          </div>
                       </div>
                    </Motion.div>
                  )}
                </AnimatePresence>
              </Motion.div>
            ))}
          </div>
        )}
      </div>
    </div>

    {returnModalOrder && (
      <AccountDialog labelledBy="return-heading" onDismiss={() => { if (!returnLoadingId) setReturnModalOrder(null); }}>
          <h2 id="return-heading" className="h4 mb-2">Request a return</h2>
          <p className="text-t3 small mb-4">
            Order reference · <strong>{returnModalOrder.orderDisplayId || returnModalOrder.id}</strong>
          </p>
          <form onSubmit={handleReturnSubmit}>
            <label htmlFor="return-reason" className="d-block mb-2">Reason</label>
            <select id="return-reason" autoFocus className="form-select"
              value={returnForm.reason}
              onChange={(e) => setReturnForm((prev) => ({ ...prev, reason: e.target.value }))}
              required
            >
              <option value="">Select reason</option>
              {returnReasons.map((reason) => (
                <option key={reason} value={reason}>
                  {reason}
                </option>
              ))}
            </select>

            <label htmlFor="return-description" className="d-block mt-3 mb-2">Description (optional)</label>
            <textarea id="return-description" className="form-control"
              placeholder="Tell us more about the issue..."
              value={returnForm.description}
              onChange={(e) => setReturnForm((prev) => ({ ...prev, description: e.target.value }))}
            />
            {returnFormError && (
              <p role="alert" className="text-danger small mb-0">{returnFormError}</p>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="action-btn action-btn-outline"
                onClick={() => setReturnModalOrder(null)}
                disabled={returnLoadingId === returnModalOrder.id}
              >
                Close
              </button>
              <button
                type="submit"
                className="action-btn action-btn-primary"
                disabled={returnLoadingId === returnModalOrder.id}
              >
                {returnLoadingId === returnModalOrder.id ? 'Submitting...' : 'Submit request'}
              </button>
            </div>
          </form>
      </AccountDialog>
    )}
    </>
  );
}
