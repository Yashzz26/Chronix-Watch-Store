import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { initAdminAuthListener } from './store/adminAuthStore';
import Sidebar from './components/Sidebar';
import ScrollToTop from './components/layout/ScrollToTop';
import AdminProtectedRoute from './components/AdminProtectedRoute';

const AdminLogin  = lazy(() => import('./pages/AdminLogin'));
const Dashboard   = lazy(() => import('./pages/Dashboard'));
const Products    = lazy(() => import('./pages/Products'));
const Orders      = lazy(() => import('./pages/Orders'));
const Customers   = lazy(() => import('./pages/Customers'));
const Reviews     = lazy(() => import('./pages/Reviews'));
const Coupons     = lazy(() => import('./pages/Coupons'));
const SeedFirestore = lazy(() => import('./pages/SeedFirestore'));
const EditProduct   = lazy(() => import('./pages/EditProduct'));
const Migration     = lazy(() => import('./pages/Migration'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2 * 60 * 1000,
      retry: (failureCount, error) => failureCount < 1 && ['unavailable', 'deadline-exceeded'].includes(error?.code),
      retryDelay: 2_000,
    },
  },
});

const Spinner = () => (
  <div className="min-vh-100 bg-obsidian-900 d-flex align-items-center justify-content-center">
    <div className="spinner-border text-amber" role="status">
      <span className="visually-hidden">Loading...</span>
    </div>
  </div>
);

const AdminLayout = ({ children }) => (
  <div className="admin-shell">
    <Sidebar />
    <main className="overflow-auto">
      <ScrollToTop />
      {children}
    </main>
  </div>
);

export default function App() {
  useEffect(() => initAdminAuthListener(() => queryClient.clear()), []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTop />
        <Suspense fallback={<Spinner />}>
          <Routes>
            <Route path="/login" element={<AdminLogin />} />
            <Route path="/*" element={
              <AdminProtectedRoute>
                <AdminLayout>
                  <Routes>
                    <Route path="/"          element={<Dashboard />} />
                    <Route path="/products"  element={<Products />} />
                    <Route path="/orders"    element={<Orders />} />
                    <Route path="/customers" element={<Customers />} />
                    <Route path="/reviews"   element={<Reviews />} />
                    <Route path="/coupons"   element={<Coupons />} />
                    <Route path="/seed"      element={<SeedFirestore />} />
                    <Route path="/migration" element={<Migration />} />
                    <Route path="/products/new" element={<EditProduct />} />
                    <Route path="/products/edit/:id" element={<EditProduct />} />
                    <Route path="*"          element={<Navigate to="/" replace />} />
                  </Routes>
                </AdminLayout>
              </AdminProtectedRoute>
            } />
          </Routes>
        </Suspense>
      </BrowserRouter>

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--color-surface)',
            color: 'var(--color-text)',
            border: '1px solid var(--color-border)',
            borderRadius: '12px',
            fontFamily: "'DM Sans', sans-serif",
          },
          success: { iconTheme: { primary: 'var(--color-amber)', secondary: 'var(--color-surface)' } },
        }}
      />
    </QueryClientProvider>
  );
}
