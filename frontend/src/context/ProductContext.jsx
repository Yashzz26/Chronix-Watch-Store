import React, { useState, useEffect } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';

import { ProductContext } from './productContextValue';

export const ProductProvider = ({ children }) => {
  const [requested, setRequested] = useState(false);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!requested) return;
    let active = true;
    const fetchProducts = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, 'products'));
        const productsData = querySnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        if (!active) return;
        setProducts(productsData);
        setError(null);
      } catch (err) {
        if (!active) return;
        console.error('Error fetching products from Firestore:', err);
        setError('Failed to load products. Please try again later.');
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchProducts();
    return () => { active = false; };
  }, [requested]);

  return (
    <ProductContext.Provider value={{ products, loading, error, requestProducts: setRequested }}>
      {children}
    </ProductContext.Provider>
  );
};
