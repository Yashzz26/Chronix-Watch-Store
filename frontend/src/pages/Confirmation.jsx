import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { doc, getDocFromServer } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { readStoredAmounts } from '../utils/orderAmounts';
import { formatRupees } from '../utils/formatRupees';
import '../components/catalog.css';

export default function Confirmation() {
  const { state } = useLocation();
  const orderId = typeof state?.orderId === 'string' && !state.orderId.includes('/') ? state.orderId : '';
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = result?.id === orderId && result.attempt === attempt ? result : null;

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    getDocFromServer(doc(db, 'orders', orderId))
      .then(snapshot => {
        const order = snapshot.data();
        if (active) setResult({ id: orderId, attempt, order: order && order.userId === auth.currentUser?.uid ? order : null });
      })
      .catch(() => { if (active) setResult({ id: orderId, attempt, error: true }); });
    return () => { active = false; };
  }, [orderId, attempt]);

  const order = current?.order;
  const status = order?.status?.replaceAll('_', ' ');
  const payment = order?.paymentMethod === 'cod' ? 'Cash on delivery' :
    ['paid', 'shipped', 'delivered'].includes(order?.status) && order?.razorpayDetails ? 'Payment verified' :
    'See order history for payment status';

  return <div className="container ledger-page order-receipt">
    <header className="ledger-heading"><p>Order history</p><h1>{order ? 'Order details' : 'Check your order'}</h1></header>
    {!orderId ? <p>Open order history to find your order.</p> :
      !current ? <p role="status">Checking your order…</p> :
      !order ? <div className="ledger-state"><p role="alert">Order details could not be verified.</p><button className="ledger-button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div> :
      <section className="ledger-state" aria-label="Order summary">
        <dl className="ledger-receipt"><dt>Reference</dt><dd>{order.orderDisplayId || orderId}</dd><dt>Order status</dt><dd>{status || 'Unavailable'}</dd><dt>Payment</dt><dd>{payment}</dd></dl>
        <h2>Purchased watches</h2>
        <ul className="ledger-receipt-items">{(order.items || []).map((item, index) => <li key={index}>{item.name || 'Watch'} × {item.qty}</li>)}</ul>
        <dl className="ledger-receipt"><dt>Total</dt><dd>{formatRupees(readStoredAmounts(order).total)}</dd></dl>
      </section>}
    <div className="ledger-pages"><Link className="ledger-button ledger-primary" to="/orders">View order history</Link><Link className="ledger-button" to="/allcollection">Continue shopping</Link></div>
  </div>;
}
