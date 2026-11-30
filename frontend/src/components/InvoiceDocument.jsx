import { formatRupees } from '../utils/formatRupees';
import { readStoredAmounts } from '../utils/orderAmounts';

export default function InvoiceDocument({ order, orderId, documentRef }) {
  const amounts = readStoredAmounts(order);
  const address = order.shippingAddress || order.address || {};
  const date = order.createdAt ? new Date(order.createdAt.toDate?.() ?? order.createdAt) : null;
  return (
      <article className="invoice-document" ref={documentRef}>
        <header className="invoice-header"><div><p>Chronix</p><h1>Invoice</h1></div>
          <dl><dt>Invoice reference</dt><dd>{order.invoiceId || 'Unavailable'}</dd><dt>Order reference</dt><dd>{order.orderDisplayId || orderId}</dd>
          {date && Number.isFinite(date.getTime()) && <><dt>Order date</dt><dd>{date.toLocaleDateString('en-IN')}</dd></>}</dl>
        </header>
        <section className="invoice-customer"><h2>Customer and delivery</h2>
          <p>{address.fullName || address.name || 'Name unavailable'}</p>
          {order.userEmail && <p>{order.userEmail}</p>}
          <p>{[address.address || address.street, address.city, address.state, address.zip || address.postalCode, address.country].filter(Boolean).join(', ') || 'Delivery address unavailable'}</p>
          {order.paymentMethod && <p>Payment method {order.paymentMethod === 'cod' ? '· Cash on delivery' : '· Online'}</p>}
          {order.status && <p>Order status · {order.status.replaceAll('_', ' ')}</p>}
        </section>
        <div className="invoice-table-wrap" tabIndex={0} role="region" aria-label="Invoice items">
          <table><thead><tr><th scope="col">Item</th><th scope="col">Quantity</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
            <tbody>{(order.items || []).map((item, index) => {
              const unit = item.priceAtPurchase == null || item.priceAtPurchase === '' ? null : Number(item.priceAtPurchase);
              const price = Number.isFinite(unit) && unit >= 0 ? unit : null;
              return <tr key={index}><th scope="row">{item.name || 'Watch'}{item.variantLabel && <small>{item.variantLabel}</small>}</th>
                <td>{item.qty ?? '—'}</td><td>{formatRupees(price)}</td><td>{formatRupees(price != null && item.qty > 0 ? Math.round(price * 100) * item.qty / 100 : null)}</td></tr>;
            })}</tbody>
          </table>
        </div>
        <dl className="invoice-totals">
          <dt>Subtotal</dt><dd>{formatRupees(amounts.subtotal)}</dd>
          {amounts.discount != null && <><dt>Discount</dt><dd>{formatRupees(amounts.discount)}</dd></>}
          <dt>GST</dt><dd>{formatRupees(amounts.tax)}</dd>
          <dt className="invoice-total">Order total</dt><dd className="invoice-total">{formatRupees(amounts.total)}</dd>
        </dl>
        {(amounts.subtotal == null || amounts.tax == null || amounts.total == null) && <p className="invoice-note">Some amounts were not recorded on this order.</p>}
      </article>
  );
}
