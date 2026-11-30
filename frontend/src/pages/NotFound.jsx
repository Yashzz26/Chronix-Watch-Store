import { motion as Motion } from 'framer-motion';
import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', textAlign: 'center', padding: '60px 24px' }}>
      <Motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <p style={{ fontFamily: '"DM Mono", monospace', fontSize: '4rem',
          fontWeight: 500, color: 'var(--gold)', lineHeight: 1, marginBottom: 16 }}>
          404
        </p>
        <h1 style={{ fontFamily: 'var(--font-heading)',
          fontSize: '2rem', fontWeight: 400, color: 'var(--t1)', marginBottom: 12 }}>
          Timepiece Not Found
        </h1>
        <p style={{ color: 'var(--t3)', marginBottom: 32, fontSize: '0.9rem' }}>
          The page you're looking for doesn't exist or has moved.
        </p>
        <Link to="/allcollection" className="btn-chronix-primary py-3 px-5 text-decoration-none">
          Return to Collection
        </Link>
      </Motion.div>
    </div>
  );
}
