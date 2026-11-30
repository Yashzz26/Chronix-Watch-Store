import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { HiOutlineEnvelope, HiOutlineLockClosed, HiOutlineUser } from 'react-icons/hi2';
import { FcGoogle } from 'react-icons/fc';
import useAuthStore from '../store/authStore';

const initialLogin = { email: '', password: '' };
const initialSignup = { name: '', email: '', password: '', confirm: '' };

export default function LoginSignup() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isLoggedIn, login, signup, googleSignIn, loading } = useAuthStore();

  const [formError, setFormError] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [loginForm, setLoginForm] = useState(initialLogin);
  const [signupForm, setSignupForm] = useState(initialSignup);
  const [busy, setBusy] = useState({ login: false, signup: false, google: false, facebook: false });

  const redirectTarget = useMemo(() => {
    if (location.state?.from?.pathname) return location.state.from.pathname;
    const stored = sessionStorage.getItem('chronix_post_verify_path');
    if (stored) return stored;
    return '/';
  }, [location.state]);

  useEffect(() => {
    if (isLoggedIn) navigate(redirectTarget, { replace: true });
  }, [isLoggedIn, navigate, redirectTarget]);

  const handlePostAuth = () => {
    navigate(redirectTarget, { replace: true });
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setFormError('');
    setBusy((curr) => ({ ...curr, login: true }));
    const result = await login(loginForm.email.trim(), loginForm.password);
    setBusy((curr) => ({ ...curr, login: false }));
    if (result?.success) {
      toast.success('Signed in');
      handlePostAuth();
    } else {
      setFormError(result?.message || 'Could not sign in');
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setFormError('');
    if (signupForm.password !== signupForm.confirm) {
      setFormError('Passwords do not match');
      return;
    }
    if (signupForm.password.length < 8) {
      setFormError('Password must be at least 8 characters');
      return;
    }
    setBusy((curr) => ({ ...curr, signup: true }));
    const result = await signup(signupForm.email.trim(), signupForm.password, { name: signupForm.name.trim() });
    setBusy((curr) => ({ ...curr, signup: false }));
    if (result?.success) {
      toast.success('Verification email sent. Verify your email, then sign in.');
      navigate('/login', { replace: true });
    } else {
      setFormError(result?.message || 'Could not create account');
    }
  };

  const handleGoogle = async () => {
    setFormError('');
    setBusy((curr) => ({ ...curr, google: true }));
    const result = await googleSignIn();
    setBusy((curr) => ({ ...curr, google: false }));
    if (result?.success) {
      toast.success('Signed in with Google');
      handlePostAuth();
    } else {
      setFormError(result?.message || 'Google sign-in failed');
    }
  };

  const activeTab = location.pathname === '/register' ? 'register' : 'login';

  const goToTab = (tab) => {
    const targetPath = tab === 'register' ? '/register' : '/login';
    if (location.pathname !== targetPath) {
      navigate(`${targetPath}${location.search}`, { replace: true });
    }
  };

  const loginView = (
    <>
      <h2>Sign in to Chronix</h2>
      <p>Sign in with your verified email and password.</p>
      <form onSubmit={handleLogin}>
        <div className="auth-field">
          <label htmlFor="login-email" className="auth-label">Email</label>
          <div className="auth-input-wrap">
            <HiOutlineEnvelope size={18} />
            <input id="login-email" autoComplete="email"
              type="email"
              className="auth-input"
              placeholder="you@email.com"
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
              required
              autoComplete="email"
            />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="login-password" className="auth-label">Password</label>
          <div className="auth-input-wrap">
            <HiOutlineLockClosed size={18} />
            <input id="login-password" autoComplete="current-password"
              type={showPasswords ? 'text' : 'password'}
              className="auth-input"
              placeholder="Password"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              required
              autoComplete="current-password"
            />
          </div>
        </div>
        <button type="button" className="auth-password-toggle" onClick={() => setShowPasswords(value => !value)}>
          {showPasswords ? 'Hide password' : 'Show password'}
        </button>
        <button className="auth-submit" disabled={busy.login || loading}>
          {busy.login ? 'Signing in…' : 'Login'}
        </button>
      </form>
      <p className="auth-note">New accounts must verify their email before the first sign-in.</p>
      <div className="auth-divider">OR</div>
      <div className="social-stack">
        <button type="button" className="social-btn" onClick={handleGoogle} disabled={busy.google || loading}>
          <FcGoogle size={20} /> Google
        </button>
      </div>
    </>
  );

  const signupView = (
    <>
      <h2>Create account</h2>
      <p>Set up your account. We will email you a verification link before saving your profile.</p>
      <form onSubmit={handleSignup}>
        <div className="auth-field">
          <label htmlFor="register-name" className="auth-label">Full name</label>
          <div className="auth-input-wrap">
            <HiOutlineUser size={18} />
            <input id="register-name" autoComplete="name"
              className="auth-input"
              placeholder="Your name"
              value={signupForm.name}
              onChange={(e) => setSignupForm({ ...signupForm, name: e.target.value })}
              required
              autoComplete="name"
            />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="register-email" className="auth-label">Email</label>
          <div className="auth-input-wrap">
            <HiOutlineEnvelope size={18} />
            <input id="register-email" autoComplete="email"
              type="email"
              className="auth-input"
              placeholder="you@email.com"
              value={signupForm.email}
              onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
              required
              autoComplete="email"
            />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="register-password" className="auth-label">Password</label>
          <div className="auth-input-wrap">
            <HiOutlineLockClosed size={18} />
            <input id="register-password" autoComplete="new-password"
              type={showPasswords ? 'text' : 'password'}
              className="auth-input"
              placeholder="At least 8 characters"
              value={signupForm.password}
              onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
              required
              autoComplete="new-password"
            />
          </div>
        </div>
        <div className="auth-field">
          <label htmlFor="register-confirm" className="auth-label">Confirm password</label>
          <div className="auth-input-wrap">
            <HiOutlineLockClosed size={18} />
            <input id="register-confirm" autoComplete="new-password"
              type={showPasswords ? 'text' : 'password'}
              className="auth-input"
              placeholder="Repeat password"
              value={signupForm.confirm}
              onChange={(e) => setSignupForm({ ...signupForm, confirm: e.target.value })}
              required
              autoComplete="new-password"
            />
          </div>
        </div>
        <button type="button" className="auth-password-toggle" onClick={() => setShowPasswords(value => !value)}>
          {showPasswords ? 'Hide password' : 'Show password'}
        </button>
        <button className="auth-submit" disabled={busy.signup || loading}>
          {busy.signup ? 'Creating…' : 'Sign up'}
        </button>
      </form>
      <p className="auth-note">We only activate the profile after you verify your email address.</p>
    </>
  );

  return (
    <div className="auth-shell d-flex align-items-center justify-content-center p-4">
      <style>{`
        .auth-shell {
          min-height: 70svh;
          background: var(--bg);
        }
        .auth-grid {
          width: min(480px, 100%);
        }
        .auth-card {
          background: var(--s1);
          border: 1px solid var(--border);
          border-radius: var(--radius-lg);
          padding: clamp(24px, 4vw, 36px);
          box-shadow: var(--shadow-gold);
        }
        .auth-tabs {
          display: grid;
          grid-template-columns: 1fr 1fr;
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 4px;
          margin-bottom: 24px;
          background: var(--bg-2);
        }
        .auth-tab {
          border: none;
          border-radius: var(--radius-md);
          padding: 12px;
          font-weight: 600;
          background: transparent;
          color: var(--t3);
        }
        .auth-tab.active {
          background: var(--t1);
          color: #fff;
        }
        .auth-card h2 {
          font-family: var(--font-heading);
          font-size: 2rem;
          margin-bottom: 8px;
        }
        .auth-card p {
          color: var(--t3);
          margin-bottom: 24px;
          font-size: 0.9rem;
        }
        .auth-card .auth-error { color: var(--color-danger); }
        .auth-field {
          margin-bottom: 16px;
        }
        .auth-label {
          font-size: 0.875rem;
          color: var(--t3);
          font-weight: 600;
          margin-bottom: 8px;
        }
        .auth-input-wrap {
          position: relative;
        }
        .auth-input-wrap svg {
          position: absolute;
          top: 50%;
          left: 14px;
          transform: translateY(-50%);
          color: var(--t3);
        }
        .auth-input {
          width: 100%;
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 12px 14px 12px 42px;
          font-size: 0.95rem;
          background: var(--bg-2);
        }
        .auth-input:focus {
          outline: 2px solid var(--focus-ring);
          outline-offset: 2px;
          border-color: var(--gold);
          background: var(--s1);
        }
        .auth-password-toggle {
          display: block; margin-bottom: 12px; padding: 8px 0; min-height: 44px;
          background: transparent; border: 0; color: var(--gold); text-decoration: underline;
        }
        .auth-submit {
          width: 100%;
          border: none;
          border-radius: var(--radius-sm);
          padding: 12px;
          background: var(--t1);
          color: #fff;
          font-weight: 600;
        }
        .social-stack {
          display: flex;
          flex-direction: column;
          gap: 12px;
          margin-top: 20px;
        }
        .social-btn {
          width: 100%;
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 12px 16px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          background: var(--s1);
          font-weight: 600;
          color: var(--t2);
        }
        .auth-note {
          font-size: 0.75rem;
          margin-top: 16px;
          color: var(--t3);
        }
        .auth-divider {
          text-align: center;
          margin: 20px 0;
          font-size: 0.75rem;
          letter-spacing: 0.2em;
          color: var(--t3);
        }
      `}</style>

      <div className="auth-grid">
        <section className="auth-card">
          <div className="auth-tabs">
            <button
              type="button"
              className={`auth-tab ${activeTab === 'login' ? 'active' : ''}`}
              aria-pressed={activeTab === 'login'} onClick={() => goToTab('login')}
            >
              Login
            </button>
            <button
              type="button"
              className={`auth-tab ${activeTab === 'register' ? 'active' : ''}`}
              aria-pressed={activeTab === 'register'} onClick={() => goToTab('register')}
            >
              Register
            </button>
          </div>
          {formError && <p className="auth-error" role="alert">{formError}</p>}
          {activeTab === 'login' ? loginView : signupView}
        </section>
      </div>
    </div>
  );
}
