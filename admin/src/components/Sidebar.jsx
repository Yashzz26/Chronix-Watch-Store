import { createElement, useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation, Link } from 'react-router-dom';
import { signOut } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import useAdminAuthStore from '../store/adminAuthStore';
import {
  HiOutlineChartBar, HiOutlineShoppingBag, HiOutlineClipboardList,
  HiOutlineUsers, HiOutlineStar, HiOutlineLogout, HiOutlineTicket, HiOutlineMenuAlt2
} from 'react-icons/hi';
import toast from 'react-hot-toast';

const NAV = [
  { label: 'Dashboard', icon: HiOutlineChartBar, to: '/' },
  { label: 'Products',  icon: HiOutlineShoppingBag, to: '/products' },
  { label: 'Orders',    icon: HiOutlineClipboardList, to: '/orders' },
  { label: 'Coupons',   icon: HiOutlineTicket, to: '/coupons' },
  { label: 'Customers', icon: HiOutlineUsers, to: '/customers' },
  { label: 'Reviews',   icon: HiOutlineStar, to: '/reviews' },
];

const Sidebar = () => {
  const { adminProfile, admin } = useAdminAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [todayRevenue, setTodayRevenue] = useState(0);
  const [todayOrders, setTodayOrders] = useState(0);

  useEffect(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, where('createdAt', '>=', startOfToday.toISOString()));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let r = 0, count = 0;
      snapshot.forEach(doc => {
        const data = doc.data();
        if (['paid', 'shipped', 'delivered'].includes(data.status)) r += data.totalPrice || 0;
        count++;
      });
      setTodayRevenue(r);
      setTodayOrders(count);
    }, err => console.error('Sidebar listener error', err));
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    toast.success('Signed out');
    navigate('/login');
  };

  const initials = adminProfile?.name
    ? adminProfile.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    : 'AD';

  return (
    <>
    <details className="admin-mobile-nav" key={location.pathname}>
      <summary>Chronix navigation</summary>
      <nav aria-label="Admin navigation">
        {NAV.map(({label, to}) => (
          <NavLink key={to} to={to} end={to === '/'} className="sidebar-nav-link"
            onClick={event => { event.currentTarget.closest('details').open = false; }}>{label}</NavLink>
        ))}
        <button type="button" className="btn btn-obsidian" onClick={handleLogout}>Sign out</button>
      </nav>
    </details>
    <aside
      className="admin-sidebar d-flex flex-column"
      style={{
        width: collapsed ? '72px' : '256px',
        minHeight: '100vh',
        flexShrink: 0,
        zIndex: 100,
        background: '#FFFFFF',
        borderRight: '1px solid #E5E7EB',
      }}
    >
      {/* ── Header ── */}
      <div
        className="d-flex align-items-center justify-content-between"
        style={{ height: '64px', padding: collapsed ? '0 16px' : '0 20px', borderBottom: '1px solid #E5E7EB' }}
      >
        {!collapsed && (
          <Link to="/" className="text-decoration-none">
            <span className="fw-bold" style={{ fontSize: '1.15rem', color: 'var(--color-text)', fontFamily: 'DM Sans, sans-serif' }}>
              Chronix<span style={{ color: 'var(--color-amber)' }}>.</span>
            </span>
          </Link>
        )}
        <button
          className="btn border-0 p-1 d-flex align-items-center justify-content-center"
          aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}
          style={{
            color: 'var(--color-text-2)', borderRadius: '8px',
            background: 'transparent',
            marginLeft: collapsed ? 'auto' : 0,
          }}
          onMouseEnter={e => e.currentTarget.style.background = '#F3F4F6'}
          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
        >
          <HiOutlineMenuAlt2 size={18} />
        </button>
      </div>

      {/* ── Navigation ── */}
      <nav aria-label="Admin navigation" className="flex-grow-1 overflow-hidden" style={{ padding: '12px 10px' }}>
        {NAV.map(({ label, icon: Icon, to }) => (
          <NavLink
            key={label}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `sidebar-nav-link ${isActive ? 'active' : ''} ${collapsed ? 'justify-content-center' : ''}`
            }
            title={collapsed ? label : undefined}
          >
            {({ isActive }) => (
              <span
                className="d-flex align-items-center gap-3 w-100"
                style={{ pointerEvents: 'none' }}
              >
                {createElement(Icon, { size: 18, 'aria-hidden': true, style: { flexShrink: 0, color: isActive ? 'var(--color-text)' : 'var(--color-text-2)' } })}
                {!collapsed && <span>{label}</span>}
              </span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* ── Pulse Today ── */}
      {!collapsed && (
        <div
          style={{
            margin: '0 10px 12px',
            padding: '14px 16px',
            background: '#F9FAFB',
            border: '1px solid #E5E7EB',
            borderRadius: '12px',
          }}
        >
          <p style={{ fontSize: '10px', fontWeight: 700, color: 'var(--color-text-2)', marginBottom: '10px' }}>
            Today
          </p>
          <div className="d-flex justify-content-between align-items-center mb-2">
            <span style={{ fontSize: '13px', color: 'var(--color-text-2)' }}>Revenue</span>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', fontFamily: 'DM Mono, monospace' }}>
              ₹{todayRevenue.toLocaleString('en-IN')}
            </span>
          </div>
          <div className="d-flex justify-content-between align-items-center">
            <span style={{ fontSize: '13px', color: 'var(--color-text-2)' }}>Orders</span>
            <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-text)', fontFamily: 'DM Mono, monospace' }}>
              {todayOrders}
            </span>
          </div>
        </div>
      )}

      {/* ── User Info ── */}
      <div style={{ padding: collapsed ? '12px 10px' : '12px 10px', borderTop: '1px solid #E5E7EB' }}>
        {!collapsed ? (
          <div
            className="d-flex align-items-center gap-3 mb-2"
            style={{ padding: '10px 12px', borderRadius: '10px', background: '#F9FAFB', border: '1px solid #E5E7EB' }}
          >
            <div
              className="d-flex align-items-center justify-content-center rounded-circle fw-bold flex-shrink-0"
              style={{ width: '36px', height: '36px', fontSize: '12px', background: 'var(--color-text)', color: '#FFFFFF' }}
            >
              {initials}
            </div>
            <div style={{ minWidth: 0 }}>
              <p className="mb-0 text-truncate" style={{ fontSize: '13px', fontWeight: 600, color: 'var(--color-text)' }}>
                {adminProfile?.name || 'Admin'}
              </p>
              <p className="mb-0 text-truncate" style={{ fontSize: '11px', color: 'var(--color-text-2)' }}>
                {admin?.email}
              </p>
            </div>
          </div>
        ) : (
          <div
            className="d-flex align-items-center justify-content-center rounded-circle fw-bold mx-auto mb-2 cursor-pointer"
            style={{ width: '38px', height: '38px', fontSize: '12px', background: 'var(--color-text)', color: '#FFFFFF' }}
            title={adminProfile?.name || 'Admin'}
          >
            {initials}
          </div>
        )}

        <button
          onClick={handleLogout}
          className={`btn border-0 w-100 d-flex align-items-center py-2 shadow-none  ${collapsed ? 'justify-content-center px-2' : 'gap-3 px-3'}`}
          style={{ fontSize: '13px', borderRadius: '10px', color: 'var(--color-text-2)', fontWeight: 500 }}
          title={collapsed ? 'Sign Out' : undefined}
          onMouseEnter={e => {
            e.currentTarget.style.color = '#991B1B';
            e.currentTarget.style.backgroundColor = '#FEE2E2';
          }}
          onMouseLeave={e => {
            e.currentTarget.style.color = 'var(--color-text-2)';
            e.currentTarget.style.backgroundColor = '';
          }}
        >
          <HiOutlineLogout size={18} />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </aside>
    </>
  );
};

export default Sidebar;
