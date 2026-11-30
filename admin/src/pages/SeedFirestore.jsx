import OperationsDialog from '../components/OperationsDialog';
import { useState } from 'react';
import { collection, writeBatch, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import toast from 'react-hot-toast';

const CATEGORIES = [
  'Analog', 
  'Smart Watch', 
  'Luxury', 
  'Gifts for Him', 
  'Gifts for Her', 
  'Limited Edition'
];

const placeholderImg = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?q=80&w=1000&auto=format&fit=crop';

const SeedFirestore = () => {
  const [loading, setLoading] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [failure, setFailure] = useState(false);
  const [progress, setProgress] = useState(0);

  const handleSeed = async () => {
    if (loading) return;
    setLoading(true);
    setProgress(0);
    setFailure(false);
    setConfirmed(false);

    try {
      const batch = writeBatch(db);
      let total = 0;

      CATEGORIES.forEach(cat => {
        for (let i = 1; i <= 10; i++) {
          const productData = {
            name: `${cat} Series ${String.fromCharCode(64 + i)} ${2024 + i}`,
            price: 5000 + (total * 2500) % 50000,
            category: cat,
            description: `An exquisite timepiece from our ${cat} collection. Crafted with precision and designed for the modern connoisseur.`,
            imageGallery: [placeholderImg, placeholderImg],
            tags: [cat.toLowerCase().replace(' ', ''), 'timepiece', 'chronix'],
            stock: 10 + (total % 40),
            isOnDeal: i === 1,
            dealPrice: i === 1 ? (Math.floor((5000 + (total * 2500) % 50000) * 0.8)) : null,
            createdAt: new Date().toISOString()
          };
          
          const newDocRef = doc(collection(db, 'products'));
          batch.set(newDocRef, productData);
          total++;
        }
      });

      await batch.commit();
      toast.success(`Added ${total} sample products`);
      setProgress(100);
    } catch (err) {
      console.error(err);
      setFailure(true);
    } finally {
      setLoading(false);
    }
  };

  return <div className="ops-page">
    <header className="ops-heading"><div><h1>Seed sample products</h1><p>Use this tool with an isolated test database.</p></div><a href="/">Back to dashboard</a></header>
    <section className="ops-panel p-3 p-md-4" aria-labelledby="seed-preview">
      <h2 id="seed-preview">Read-only preview</h2>
      <p>The existing generator adds 10 sample products per category. This preview performs no database writes.</p>
      <ul>{CATEGORIES.map(category => <li key={category}>{category} · 10 products</li>)}</ul>
      <p>Each run adds 60 new records to the connected Firestore project.</p>
      {failure && <p role="alert">The write failed. Verify the connected test project before trying again.</p>}
      {loading && <p role="status">Writing sample products…</p>}
      {progress === 100 && <p role="status">60 sample products were added.</p>}
      <button className="btn btn-amber" disabled={loading} onClick={() => setConfirmed(true)}>Review database write</button>
    </section>
    {confirmed && <OperationsDialog labelledBy="confirm-seed" onClose={() => setConfirmed(false)}>
      <h2 id="confirm-seed">Add sample products</h2><p>Confirm that this app is connected to the intended test project. This will write 60 new records.</p>
      <div className="ops-toolbar"><button autoFocus className="btn btn-obsidian" onClick={() => setConfirmed(false)}>Cancel</button><button className="btn btn-danger" onClick={handleSeed}>Write 60 products</button></div>
    </OperationsDialog>}
  </div>;
};

export default SeedFirestore;
