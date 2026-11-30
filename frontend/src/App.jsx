// Last updated: 2026-03-22T22:00:00Z (To force Vite rebuild)
import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useShallow } from 'zustand/react/shallow';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import ScrollToTop from './components/layout/ScrollToTop';
import useAuthStore, { initAuthListener } from './store/authStore';
import ErrorBoundary from './components/ErrorBoundary';
import ProtectedRoute from './components/ProtectedRoute';

const Home           = lazy(() => import('./pages/Home'));
const ProductDetail  = lazy(() => import('./pages/ProductDetail'));
const Cart           = lazy(() => import('./pages/Cart'));
const Checkout       = lazy(() => import('./pages/Checkout'));
const Confirmation   = lazy(() => import('./pages/Confirmation'));
const LoginSignup    = lazy(() => import('./pages/LoginSignup'));
const SearchPage     = lazy(() => import('./pages/Search'));
const Profile        = lazy(() => import('./pages/Profile'));
const Orders         = lazy(() => import('./pages/Orders'));
const Products       = lazy(() => import('./pages/Products'));
const About          = lazy(() => import('./pages/About'));
const Invoice        = lazy(() => import('./pages/Invoice'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const NotFound       = lazy(() => import('./pages/NotFound'));

const Loader = () => (
  <div className="d-flex align-items-center justify-content-center min-vh-50 py-5">
    <div className="spinner-border text-gold" role="status" style={{ width: '3rem', height: '3rem' }}>
      <span className="visually-hidden">Loading...</span>
    </div>
  </div>
);

export default function App() {
  const location = useLocation();
  const { loading } = useAuthStore(useShallow((state) => ({
    loading: state.loading,
  })));

  useEffect(() => {
    const unsubscribe = initAuthListener();

    const observer = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          observer.unobserve(e.target);
        }
      });
    }, { threshold: 0.1 });
    
    const timer = setTimeout(() => {
      document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
    }, 100);

    return () => {
      observer.disconnect();
      clearTimeout(timer);
      unsubscribe?.();
    };
  }, []);

  const isInvoicePage = location.pathname.startsWith('/invoice/');

  if (loading) return <Loader />;

  return (
    <div className="min-vh-100 bg-bg text-t1 d-flex flex-column">
      <ScrollToTop />
      {!isInvoicePage && <Navbar />}
      <main id="main-content" className={`flex-grow-1 ${!isInvoicePage ? 'pb-5 mb-5' : ''}`}>

        <ErrorBoundary key={location.pathname}>
        <Suspense fallback={<Loader />}>
          <Routes>
            <Route path="/"                   element={<Home />} />
            <Route path="/product/:id"        element={<ProductDetail />} />
            <Route path="/login"              element={<LoginSignup />} />
            <Route path="/register"           element={<LoginSignup />} />
            <Route path="/search"             element={<SearchPage />} />
            <Route path="/verify-email"       element={<VerifyEmail />} />
            <Route path="/cart"               element={<ProtectedRoute><Cart /></ProtectedRoute>} />
            <Route path="/checkout"           element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
            <Route path="/confirmation"       element={<ProtectedRoute><Confirmation /></ProtectedRoute>} />
            <Route path="/profile"            element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/orders"             element={<ProtectedRoute><Orders /></ProtectedRoute>} />
            <Route path="/invoice/:orderId"   element={<ProtectedRoute><Invoice /></ProtectedRoute>} />
            <Route path="/allcollection"      element={<Products />} />
            <Route path="/giftsforher"        element={<Products filterCategory="Gifts for Her" />} />
            <Route path="/giftsforhim"        element={<Products filterCategory="Gifts for Him" />} />
            <Route path="/about"              element={<About />} />
            <Route path="*"                   element={<NotFound />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      {!isInvoicePage && <Footer />}
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--s1)',
            color: 'var(--t1)',
            border: '1px solid var(--border)',
            borderRadius: '8px',
            fontFamily: "var(--font-body)",
            fontSize: '14px',
          },
          success: { iconTheme: { primary: 'var(--gold)', secondary: 'var(--s1)' } },
          error:   { iconTheme: { primary: 'var(--color-danger)', secondary: 'var(--s1)' } },
        }}
      />
    </div>
  );
}
