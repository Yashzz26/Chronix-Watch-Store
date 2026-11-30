import OperationsDialog from '../components/OperationsDialog';
import { useState } from 'react';
import { collection, getDocs, writeBatch, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import toast from 'react-hot-toast';

const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generateDisplayId = () => {
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
};

const Migration = () => {
  const [scanned, setScanned] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [activity, setActivity] = useState('');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ total: 0, pending: 0, completed: 0 });

  const scanOrders = async () => {
    setLoading(true);
    setScanned(false);
    setError('');
    setActivity('Scanning orders…');
    try {
      const snapshot = await getDocs(collection(db, 'orders'));
      const orders = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const pending = orders.filter(o => !o.orderDisplayId);
      setStats({ total: orders.length, pending: pending.length, completed: 0 });
      setScanned(true);
    } catch {
      setError('The preview could not load. Try scanning again.');
    } finally {
      setLoading(false);
    }
  };

  const executeMigration = async () => {
    setConfirm(false);
    setLoading(true);
    setError('');
    setActivity('Updating order references…');
    try {
      const snapshot = await getDocs(collection(db, 'orders'));
      const pendingDocs = snapshot.docs.filter(d => !d.data().orderDisplayId);
      
      const batch = writeBatch(db);
      pendingDocs.forEach(d => {
        const suffix = generateDisplayId();
        batch.update(doc(db, 'orders', d.id), {
          orderDisplayId: `ORD-${suffix}`,
          invoiceId: `INV-${suffix}`
        });
      });

      await batch.commit();
      setStats(prev => ({ ...prev, pending: 0, completed: pendingDocs.length }));
      toast.success(`Updated ${pendingDocs.length} orders`);
    } catch {
      setError('The update failed. Scan again to check which records still need references.');
      setScanned(false);
    } finally {
      setLoading(false);
    }
  };

  return <div className="ops-page">
    <header className="ops-heading"><div><h1>Order reference migration</h1><p>Assign order and invoice references to legacy records that lack an order reference.</p></div><a href="/orders">Back to orders</a></header>
    <section className="ops-panel p-3 p-md-4" aria-labelledby="migration-preview">
      <h2 id="migration-preview">Read-only preview</h2>
      <p>Scan the connected database to count eligible records before approving a write.</p>
      <div className="ops-toolbar"><button className="btn btn-obsidian" disabled={loading} onClick={scanOrders}>Scan orders</button>
        {scanned && stats.pending > 0 && <button className="btn btn-amber" disabled={loading} onClick={() => setConfirm(true)}>Review database write</button>}</div>
      {loading && <p role="status" className="mt-3">{activity}</p>}
      {error && <p role="alert" className="mt-3">{error}</p>}
      {scanned && <p role="status" className="mt-3">{stats.total} scanned · {stats.pending} without references{stats.completed > 0 && ` · ${stats.completed} updated`}</p>}
    </section>
    {confirm && <OperationsDialog labelledBy="confirm-migration" onClose={() => setConfirm(false)}>
      <h2 id="confirm-migration">Update order references</h2><p>The utility will scan again and write references to orders still missing one in the connected database.</p>
      <div className="ops-toolbar"><button autoFocus className="btn btn-obsidian" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-danger" onClick={executeMigration}>Write references</button></div>
    </OperationsDialog>}
  </div>;
};

export default Migration;
