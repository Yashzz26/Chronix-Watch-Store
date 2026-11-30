import { displayUnitPrice } from '../utils/orderAmounts';
import { formatRupees } from '../utils/formatRupees';
import '../components/catalog.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HiOutlineArrowLeft, HiOutlineBanknotes, HiOutlineCreditCard, HiOutlineShieldCheck } from 'react-icons/hi2';
import toast from 'react-hot-toast';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import { auth } from '../lib/firebase';
import { initiateRazorpayPayment } from '../lib/razorpay';

const emptyAddress = {
  fullName: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  country: 'India',
  zip: ''
};

const toOrderItems = items => items.map(item => ({
  productId: item.id,
  name: item.name,
  image: item.imageGallery?.[0] || '',
  selectedVariant: item.variants || null,
  priceAtPurchase: displayUnitPrice(item, item.variants),
  qty: item.qty,
  sku: item.sku || `CHX-${String(item.id).slice(0, 6)}`,
  variantLabel: item.variants ? Object.values(item.variants).join(' • ') : 'Standard'
}));

export default function Checkout() {
  const navigate = useNavigate();
  const { items, clearCart, appliedCoupon, applyCoupon, removeCoupon } = useCartStore();
  const { profile } = useAuthStore();
  const backendUrl = import.meta.env.VITE_BACKEND_URL;
  const [address, setAddress] = useState(emptyAddress);
  const [method, setMethod] = useState('online');
  const codRequest = useRef(null);
  const submitLock = useRef(false);
  const [paymentUncertain, setPaymentUncertain] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentStage, setPaymentStage] = useState('');
  const [couponPending, setCouponPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponMessage, setCouponMessage] = useState('');

  useEffect(() => {
    if (!items.length) {
      navigate('/cart', { replace: true });
      return;
    }

    const saved = localStorage.getItem('chronix-checkout-address');
    let savedAddress = null;
    try {
      savedAddress = saved ? JSON.parse(saved) : null;
    } catch {
      savedAddress = null;
    }

    setAddress({
      ...emptyAddress,
      ...(savedAddress || {}),
      ...(profile ? {
        fullName: savedAddress?.fullName || profile.name || '',
        phone: savedAddress?.phone || profile.phone || '',
        address: savedAddress?.address || profile.address || '',
        city: savedAddress?.city || profile.city || '',
        state: savedAddress?.state || profile.state || '',
        country: savedAddress?.country || profile.country || 'India',
        zip: savedAddress?.zip || profile.zip || ''
      } : {})
    });
  }, [items.length, navigate, profile]);

  const orderItems = useMemo(() => toOrderItems(items), [items]);
  const appliedCode = appliedCoupon?.code || null;
  const [quoted, setQuoted] = useState(null);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const currentQuote = quoted?.items === orderItems && quoted.code === appliedCode && quoted.attempt === quoteAttempt ? quoted : null;
  const quote = currentQuote?.totals;
  const subtotal = quote?.subtotal;
  const discount = quote?.discountAmount;
  const total = quote?.grandTotal;

  useEffect(() => {
    const controller = new AbortController();
    const user = auth.currentUser;
    if (!user || !orderItems.length) return;
    const context = { items: orderItems, code: appliedCode, attempt: quoteAttempt };
    user.getIdToken()
      .then(token => fetch(`${backendUrl}/api/orders/quote`, {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: orderItems, couponCode: appliedCode }),
      }))
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to verify prices.');
        if (!controller.signal.aborted) setQuoted({ ...context, totals: data });
      })
      .catch(error => {
        if (!controller.signal.aborted) setQuoted({ ...context, error: error.message });
      });
    return () => controller.abort();
  }, [appliedCode, backendUrl, orderItems, quoteAttempt]);

  const updateAddress = (field, value) => setAddress(current => ({ ...current, [field]: value }));

  const applyCouponCode = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return setCouponMessage('Enter a coupon code.');
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (auth.currentUser) headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
      const response = await fetch(`${backendUrl}/api/coupons/apply`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ couponCode: code, cartTotal: subtotal })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || data.success === false) throw new Error(data.error || 'Invalid or expired coupon.');
      applyCoupon({
        code: data.coupon?.code || code,
        discount: data.coupon?.discount ?? null,
        discountAmount: Number(data.breakdown?.discountAmount ?? data.discountAmount ?? data.coupon?.discountAmount ?? 0),
        description: data.coupon?.description || ''
      });
      setCouponCode('');
      setCouponMessage(data.message || 'Coupon applied.');
    } catch (error) {
      setCouponMessage(error.message);
    }
  };

  const orderPayload = () => ({
    items: orderItems,
    totalPrice: total,
    finalAmount: total,
    paymentMethod: method,
    ...(method === 'cod' ? { orderRequestKey: codRequest.current ||= crypto.randomUUID() } : {}),
    address,
    shippingAddress: address,
    couponCode: appliedCoupon?.code || null
  });

  const finishOrder = async (payload, payment) => {
    const response = await fetch(`${backendUrl}/api/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await auth.currentUser.getIdToken()}`
      },
      body: JSON.stringify({ ...payload, razorpayDetails: payment })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 409 && data.error === 'PRICE_UPDATED') setQuoteAttempt(value => value + 1);
      throw new Error(data.error || 'Unable to place order.');
    }
    clearCart();
    navigate('/confirmation', { state: { orderId: data.orderId, displayId: data.orderDisplayId } });
  };

  const placeOrder = async () => {
    if (!quote || submitLock.current || loading || couponPending || paymentUncertain || !auth.currentUser) return;
    setPaymentError('');
    const required = ['fullName', 'phone', 'address', 'city', 'state', 'country', 'zip'];
    const missing = required.find(field => !String(address[field] || '').trim());
    if (missing) {
      setPaymentError('Complete all delivery address fields.');
      document.getElementById(`checkout-${missing}`)?.focus();
      return;
    }

    submitLock.current = true;
    setLoading(true);
    setPaymentStage(method === 'online' ? 'Opening payment…' : 'Placing order…');
    localStorage.setItem('chronix-checkout-address', JSON.stringify(address));
    const payload = orderPayload();
    try {
      if (method === 'cod') {
        await finishOrder(payload);
        toast.success('Order placed');
        return;
      }

      const createResponse = await fetch(`${backendUrl}/api/orders/create-razorpay-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth.currentUser.getIdToken()}`
        },
        body: JSON.stringify({ items: payload.items, couponCode: payload.couponCode, expectedAmountPaise: quote.amountPaise })
      });
      const orderData = await createResponse.json().catch(() => ({}));
      if (createResponse.status === 409 && orderData.error === 'PRICE_UPDATED') {
        setQuoteAttempt(value => value + 1);
        throw new Error('The order total changed. Review the updated total before paying.');
      }
      if (!createResponse.ok) throw new Error(orderData.error || 'Unable to start payment.');

      if (orderData.amount !== quote.amountPaise) {
        setQuoteAttempt(value => value + 1);
        throw new Error('The order total changed. Review the updated total before paying.');
      }

      let paymentCallbackStarted = false;
      await initiateRazorpayPayment({
        orderData,
        userInfo: { name: address.fullName, email: auth.currentUser.email, phone: address.phone },
        onSuccess: async payment => {
          if (paymentCallbackStarted) return;
          paymentCallbackStarted = true;
          setPaymentStage('Verifying payment…');
          const verifyingToast = toast.loading('Confirming payment...');
          try {
            await finishOrder(payload, payment);
            toast.success('Order placed', { id: verifyingToast });
          } catch {
            toast.dismiss(verifyingToast);
            setPaymentUncertain(true);
            setPaymentError('Payment or order confirmation is incomplete. Check your order history and payment status before trying again.');
          } finally {
            submitLock.current = false;
            setLoading(false);
          }
        },
        onFailure: error => {
          if (paymentCallbackStarted) return;
          submitLock.current = false;
          setPaymentError(String(error || 'Payment was interrupted. Review your order and try again.'));
          setLoading(false);
        }
      });
    } catch (error) {
      submitLock.current = false;
      setPaymentError(error.message || 'Unable to place order.');
      setLoading(false);
    }
  };

  if (!items.length) return <div className="container ledger-page"><h1>Your shopping bag is empty</h1><button className="ledger-button" onClick={() => navigate('/allcollection')}>Explore the collection</button></div>;

  return (
    <div className="checkout-page">
      <style>{`
        .checkout-page { background: var(--bg); color: var(--t1); min-height: 100vh; padding: clamp(32px, 6vw, 80px) 16px; }
        .checkout-container { width: min(100%, 1120px); margin: 0 auto; }
        .checkout-grid { display: grid; grid-template-columns: minmax(0, 7fr) minmax(320px, 5fr); gap: 32px; align-items: start; }
        .checkout-card, .checkout-summary { background: var(--s1); border: 1px solid var(--border); border-radius: 12px; min-width: 0; padding: 24px; }
        .checkout-summary { position: sticky; top: 32px; }
        .checkout-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 18px 24px; }
        .checkout-field.full { grid-column: 1 / -1; }
        .checkout-field input { height: 48px; padding: 0 16px; }
        .payment-choice { border: 1px solid var(--border); padding: 18px; cursor: pointer; display: flex; gap: 14px; align-items: center; }
        .payment-choice.active { border-color: var(--gold); background: var(--bg-1); }
        .coupon-row { display: flex; gap: 8px; }
        .coupon-row input { flex: 1; min-width: 0; height: 44px; padding: 0 14px; }
        @media (max-width: 991px) {
          .checkout-grid { grid-template-columns: 1fr; gap: 2rem; }
          .checkout-summary { position: static; }
        }
        @media (max-width: 575px) {
          .checkout-page { padding-left: 16px; padding-right: 16px; }
          .checkout-card, .checkout-summary { padding: 16px; }
          .checkout-fields { grid-template-columns: 1fr; }
          .checkout-field.full { grid-column: auto; }
        }
      `}</style>
      <div className="checkout-container">
        <button className="btn p-0 text-t3 x-small fw-bold tracking-widest uppercase mb-4" onClick={() => navigate('/cart')}>
          <HiOutlineArrowLeft className="me-2" /> Back to cart
        </button>
        <div className="checkout-grid">
          <section className="checkout-card">
            <div className="d-flex justify-content-between align-items-baseline mb-4">
              <h1 className="font-display h2 m-0">Complete your order</h1>

            </div>
            <p className="text-t3 small mb-3">Add your delivery address and choose a payment method.</p>
            {auth.currentUser?.email && <p className="small mb-4" style={{ overflowWrap: 'anywhere' }}>Signed in as {auth.currentUser.email}</p>}
            <h2 className="h5 mb-3">Delivery address</h2>
            <div className="checkout-fields">
              {[
                ['fullName', 'Full name', 'Anastasia Grey'],
                ['phone', 'Phone number', '+91 00000 00000'],
                ['address', 'Street address', 'Suite 42, Global Plaza'],
                ['city', 'City', 'Pune'],
                ['state', 'State / Province', 'Maharashtra'],
                ['country', 'Country', 'India'],
                ['zip', 'PIN / ZIP', '411011']
              ].map(([field, label, placeholder]) => (
                <div className={`checkout-field ${field === 'address' ? 'full' : ''}`} key={field}>
                  <label htmlFor={`checkout-${field}`} className="label-refined mb-2">{label}</label>
                  <input id={`checkout-${field}`} type={field === 'phone' ? 'tel' : 'text'} className="input-refined w-100" value={address[field]} disabled={loading} required placeholder={placeholder} onChange={event => updateAddress(field, event.target.value)} />
                </div>
              ))}
            </div>
            <div className="border-top border-border mt-5 pt-4">
              <h2 className="h5 mb-3">Payment method</h2>
              <div className="d-grid gap-3">
                <label className={`payment-choice ${method === 'online' ? 'active' : ''}`}><input type="radio" name="payment" checked={method === 'online'} disabled={loading} onChange={() => setMethod('online')} />
                  <HiOutlineCreditCard className="h4 text-gold m-0" />
                  <div><strong className="small">Razorpay checkout</strong><div className="x-small text-t3">UPI, cards and net banking</div></div>
                </label>
                <label className={`payment-choice ${method === 'cod' ? 'active' : ''}`}><input type="radio" name="payment" checked={method === 'cod'} disabled={loading} onChange={() => setMethod('cod')} />
                  <HiOutlineBanknotes className="h4 text-gold m-0" />
                  <div><strong className="small">Cash on delivery</strong><div className="x-small text-t3">Pay when your order arrives</div></div>
                </label>
              </div>
            </div>
          </section>

          <aside className="checkout-summary">
            <h2 className="h5 border-bottom border-border pb-3">Order summary</h2>
            {items.map((item, index) => (
              <div className="d-flex justify-content-between gap-3 py-2 small" key={`${item.id}-${item.variants?.sku || 'base'}`}>
                <span>{item.name} × {item.qty}</span>
                <strong>{formatRupees(quote?.lines?.[index] ? Math.round(quote.lines[index].unitPrice * 100) * item.qty / 100 : null)}</strong>
              </div>
            ))}
            <div className="coupon-row mt-4">
              <input aria-label="Coupon code" className="input-refined" placeholder="Coupon code" disabled={!quote || loading || couponPending} value={couponCode} onChange={event => setCouponCode(event.target.value)} />
              <button className="btn btn-outline-dark px-3" disabled={!quote || loading || couponPending} onClick={async () => { setCouponPending(true); try { await applyCouponCode(); } finally { setCouponPending(false); } }}>Apply</button>
            </div>
            {couponMessage && <p role="status" className="small text-t3 mt-2 mb-0">{couponMessage}</p>}
            {appliedCoupon && <button className="btn p-0 x-small text-t3 mt-2" disabled={loading || couponPending} onClick={() => { removeCoupon(); setCouponMessage('Coupon removed.'); }}>Remove coupon</button>}
            {currentQuote?.error ? <div role="alert" className="mt-3">{currentQuote.error} <button className="ledger-button" onClick={() => setQuoteAttempt(value => value + 1)}>Retry pricing</button></div> : !quote && <p role="status" className="mt-3">Verifying order prices…</p>}
            {quote && appliedCode && !quote.couponApplied && <p role="status" className="mt-3">This coupon is no longer applicable to the bag.</p>}
            <dl className="ledger-receipt mt-4"><dt>Subtotal</dt><dd>{formatRupees(subtotal)}</dd>{discount > 0 && <><dt>Discount</dt><dd>−{formatRupees(Math.min(discount, subtotal))}</dd></>}<dt>GST</dt><dd>{formatRupees(quote?.tax)}</dd></dl>
            <div className="border-top border-border mt-4 pt-4 d-flex justify-content-between">
              <span>Order total</span>
              <strong className="h4 m-0">{formatRupees(total)}</strong>
            </div>
            <div className="d-flex justify-content-center align-items-center gap-2 text-t3 x-small mt-4 pt-3 border-top border-border">
              <HiOutlineShieldCheck className="text-gold" /> Secure payment and verified order
            </div>
              {paymentError && <p role="alert" className="text-danger mt-3">{paymentError} <Link to="/orders">Order history</Link></p>}
              {loading && <p role="status" className="mt-3">{paymentStage}</p>}
              <button className="btn-gold w-100 py-3 mt-4" onClick={placeOrder} disabled={!quote || loading || couponPending || paymentUncertain}>
                {loading ? paymentStage : method === 'online' ? 'Continue to Razorpay' : 'Confirm COD order'}
              </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
