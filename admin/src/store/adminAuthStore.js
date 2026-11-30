import { create } from 'zustand';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

const useAdminAuthStore = create((set) => ({
  admin: null,
  adminProfile: null,
  loading: true,
  isAdmin: false,
  setAdmin: (admin) => set({ admin }),
  setAdminProfile: (profile) => set({ adminProfile: profile }),
  setLoading: (loading) => set({ loading }),
  setIsAdmin: (isAdmin) => set({ isAdmin }),
}));

export const initAdminAuthListener = (clearQueries) => {
  let revision = 0;
  let active = true;
  const unsubscribe = onAuthStateChanged(auth, async user => {
    const request = ++revision;
    clearQueries();
    useAdminAuthStore.setState({ admin: user, adminProfile: null, isAdmin: false, loading: Boolean(user) });
    if (!user) return;

    let profile = null;
    try {
      const snapshot = await getDoc(doc(db, 'users', user.uid));
      if (snapshot.exists() && snapshot.data().role === 'admin') profile = snapshot.data();
    } catch {
      // Keep access denied when the role cannot be verified.
    }
    if (active && revision === request) {
      useAdminAuthStore.setState({ adminProfile: profile, isAdmin: Boolean(profile), loading: false });
    }
  });
  return () => {
    active = false;
    unsubscribe();
  };
};

export default useAdminAuthStore;
