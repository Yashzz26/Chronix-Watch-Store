import '../components/catalog.css';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { doc, getDocFromServer } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import InvoiceDocument from '../components/InvoiceDocument';
import './accountLedger.css';

export default function Invoice() {
  const { orderId } = useParams();
  const [response, setResponse] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const invoice = useRef(null);
  const result = response?.id === orderId && response.attempt === attempt ? response : null;

  useEffect(() => {
    let active = true;
    getDocFromServer(doc(db, 'orders', orderId)).then(snapshot => {
      const order = snapshot.data();
      if (active) setResponse({ id: orderId, attempt, order: order?.userId === auth.currentUser?.uid ? order : undefined });
    }).catch(() => { if (active) setResponse({ id: orderId, attempt }); });
    return () => { active = false; };
  }, [orderId, attempt]);

  async function download() {
    if (exporting || !invoice.current) return;
    setExporting(true);
    setExportError(false);
    try {
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const canvas = await html2canvas(invoice.current, {
        scale: 2,
        windowWidth: 1024,
        onclone: (_, element) => element.classList.add('invoice-export'),
      });
      const pdf = new jsPDF('p', 'mm', 'a4');
      const margin = 12;
      const width = pdf.internal.pageSize.getWidth() - margin * 2;
      const pageHeight = pdf.internal.pageSize.getHeight() - margin * 2;
      const pixelHeight = Math.floor(pageHeight * canvas.width / width);
      for (let offset = 0; offset < canvas.height; offset += pixelHeight) {
        if (offset > 0) pdf.addPage();
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = Math.min(pixelHeight, canvas.height - offset);
        slice.getContext('2d').drawImage(canvas, 0, offset, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
        pdf.addImage(slice.toDataURL('image/png'), 'PNG', margin, margin, width, slice.height * width / canvas.width);
      }
      pdf.save(`Chronix-${result.order.invoiceId || orderId}.pdf`);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  const order = result?.order;

  return <div className="container account-ledger invoice-route">
    <div className="account-actions invoice-screen-only">
      <Link className="account-link" to="/orders">Back to orders</Link>
      {order && <><button className="ledger-button" onClick={() => window.print()}>Print</button>
        <button className="ledger-button ledger-primary" onClick={download} disabled={exporting}>{exporting ? 'Preparing PDF…' : 'Download PDF'}</button></>}
    </div>
    {exportError && <p role="alert" className="invoice-screen-only">PDF export failed. Try again or use Print.</p>}
    {!result ? <p role="status">Loading invoice…</p> : !order ? <div role="alert">Invoice unavailable. <button className="ledger-button" onClick={() => setAttempt(value => value + 1)}>Try again</button></div> :
      <InvoiceDocument order={order} orderId={orderId} documentRef={invoice} />}
  </div>;
}
