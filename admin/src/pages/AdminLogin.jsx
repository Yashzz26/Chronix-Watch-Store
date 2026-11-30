import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { HiOutlineLockClosed, HiOutlineUser, HiEye, HiEyeOff } from 'react-icons/hi';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import useAdminAuthStore from '../store/adminAuthStore';

export default function AdminLogin() {
  const navigate = useNavigate();
  const { admin, isAdmin } = useAdminAuthStore();

  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (admin && isAdmin) {
      navigate('/');
    }
  }, [admin, isAdmin, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch {
      setError('Could not sign in. Check your email and password.');
      setLoading(false);
    }
  };

  return (
    <main className="min-vh-100 d-flex align-items-center justify-content-center p-3 p-md-4">
      <section className="admin-login-card p-4 p-md-5" aria-labelledby="admin-login-heading">
        <div className="text-center mb-5">
          <div className="mb-3">
            <span className="font-display fw-bold text-body" style={{ fontSize: '1.6rem' }}>
              Chronix<span className="text-amber">.</span>
            </span>
          </div>
          <h1 id="admin-login-heading" className="font-display h3 fw-bold text-body mb-2">Admin sign-in</h1>
          <p className="text-platinum small mb-0">Sign in with your admin account</p>
        </div>

        <form onSubmit={handleSubmit} aria-busy={loading}>
          {error && <p className="text-danger" role="alert">{error}</p>}
          <div className="mb-4">
            <label htmlFor="admin-email" className="form-label">
              Email address
            </label>
            <div className="position-relative">
              <HiOutlineUser className="position-absolute top-50 translate-middle-y text-platinum"
                style={{ left: '16px', zIndex: 1 }} />
              <input
                id="admin-email" autoComplete="username" type="email"
                required
                className="form-control chronix-input rounded-3 py-3 ps-5 pe-3"
                placeholder="admin@chronix.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="mb-5">
            <label htmlFor="admin-password" className="form-label">
              Password
            </label>
            <div className="position-relative">
              <HiOutlineLockClosed className="position-absolute top-50 translate-middle-y text-platinum"
                style={{ left: '16px', zIndex: 1 }} />
              <input
                id="admin-password" autoComplete="current-password" type={showPass ? 'text' : 'password'}
                required
                className="form-control chronix-input rounded-3 py-3 ps-5 pe-5"
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
              <button
                type="button"
                className="btn border-0 position-absolute top-50 translate-middle-y text-platinum shadow-none p-1"
                style={{ right: '4px', minWidth: 44, minHeight: 44, zIndex: 1, background: 'transparent' }}
                aria-label={showPass ? 'Hide password' : 'Show password'}
                onClick={() => setShowPass(!showPass)}
              >
                {showPass ? <HiEyeOff size={20} /> : <HiEye size={20} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-amber w-100 py-3 rounded-3 fw-semibold"
          >
            {loading ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" />
                Authenticating...
              </>
            ) : (
              'Sign in'
            )}
          </button>
        </form>

      </section>
    </main>
  );
}
