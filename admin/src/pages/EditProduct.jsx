import '../components/operations.css';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { apiCall } from '../lib/apiHelper';
import { 
  HiOutlineArrowLeft, HiOutlineSave, HiOutlinePlus, 
  HiOutlineTrash, HiOutlinePhotograph, HiOutlineInformationCircle,
  HiOutlineHashtag, HiOutlineTag,
  HiOutlineCube, HiOutlineClock, HiOutlineEye
} from 'react-icons/hi';
import { 
  HiOutlineBold, HiOutlineItalic, HiOutlineListBullet,
  HiOutlineLink, HiOutlineExclamationCircle 
} from 'react-icons/hi2';
import toast from 'react-hot-toast';
import { motion as Motion, AnimatePresence } from 'framer-motion';

const Categories = ['Analog', 'Smart Watch', 'Luxury', 'Gifts for Him', 'Gifts for Her', 'Limited Edition'];
const StatusOptions = ['Draft', 'Published', 'Scheduled'];
const AvailabilityOptions = ['In Stock', 'Out of Stock', 'Pre-Order'];
const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

const EditProduct = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEdit = Boolean(id);

  const [loading, setLoading] = useState(isEdit);
  const [formData, setFormData] = useState({
    name: '',
    category: 'Luxury',
    brand: 'Chronix Maison',
    productType: 'Watch',
    price: '', stock: '', isOnDeal: false, dealPrice: '',
    gender: 'Unisex',
    description: '',
    featuresMarkdown: '',
    imageGallery: [],
    status: 'Published',
    availability: 'In Stock',
    publishDate: new Date().toISOString().split('T')[0],
    publishTime: '12:00',
    tags: [],
    variants: [],
    attributes: {
      movement: '',
      material: '',
      waterResistance: '',
      glassType: '',
      weight: ''
    }
  });

  const [tagInput, setTagInput] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [dealExpiry, setDealExpiry] = useState(null);
  const [validation, setValidation] = useState('');
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Fetch Product Data if Editing
  useEffect(() => {
    if (isEdit) {
      const fetchProduct = async () => {
        try {
          const docRef = doc(db, 'products', id);
          const snap = await getDoc(docRef);
          if (snap.exists()) {
            const data = snap.data();
            setFormData({
              ...data,
              imageGallery: data.imageGallery || [],
              variants: data.variants || [],
              attributes: data.attributes || { movement: '', material: '', waterResistance: '', glassType: '', weight: '' },
              tags: data.tags || [],
              publishDate: data.publishDate || new Date().toISOString().split('T')[0],
              publishTime: data.publishTime || '12:00',
            });
          } else {
            toast.error('Product not found');
            navigate('/products');
          }
        } catch (err) {
          console.error(err);
          setLoadFailed(true);
        } finally {
          setLoading(false);
        }
      };
      fetchProduct();
    }
  }, [id, isEdit, navigate]);

  const productMutation = useMutation({
    mutationFn: (data) => {
      const method = isEdit ? 'put' : 'post';
      const endpoint = isEdit ? `/api/products/${id}` : '/api/products';
      return apiCall(method, endpoint, data);
    },
    onSuccess: () => {
      toast.success(isEdit ? 'Product updated' : 'Product created');
      queryClient.invalidateQueries(['products']);
      navigate('/products');
    },
    onError: (err) => {
      console.error(err);
      setValidation(err.response?.data?.error || 'The product could not be saved.');
    }
  });

  // ── VARIANT LOGIC ───────────────────────────────────────────

  const addVariant = () => {
    setFormData(prev => ({
      ...prev,
      variants: [
        ...prev.variants,
        { dialSize: '40mm', colorName: 'Midnight Noir', colorHex: '#1A1A1A', strap: 'Oyster Steel', price: '', stock: '', sku: '' }
      ]
    }));
  };

  const removeVariant = (index) => {
    setFormData(prev => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== index)
    }));
  };

  const updateVariant = (index, field, value) => {
    setFormData(prev => {
      const newVariants = [...prev.variants];
      newVariants[index] = { ...newVariants[index], [field]: value };
      
      // 🚀 Auto SKU Generation: ${productId}-${color}-${size}
      if (['colorName', 'dialSize'].includes(field)) {
        const prodPrefix = prev.name ? prev.name.substring(0, 3).toUpperCase() : 'CX';
        const colorCode = newVariants[index].colorName ? newVariants[index].colorName.substring(0, 3).toUpperCase() : 'CLR';
        const sizeCode = newVariants[index].dialSize ? newVariants[index].dialSize.replace('mm', '') : 'XX';
        newVariants[index].sku = `${prodPrefix}-${colorCode}-${sizeCode}-${Math.floor(1000 + Math.random() * 9000)}`;
      }
      
      return { ...prev, variants: newVariants };
    });
  };

  // ── MEDIA LOGIC ──────────────────────────────────────────────

  const handleAddImageUrl = () => {
    const url = imageUrl.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url)) {
      toast.error('Enter a valid public image URL.');
      return;
    }
    if (formData.imageGallery.includes(url)) {
      toast.error('This image URL is already added.');
      return;
    }
    setFormData(prev => ({
      ...prev,
      imageGallery: [...prev.imageGallery, url].slice(0, 8)
    }));
    setImageUrl('');
    toast.success('Image URL added');
  };

  const handleCloudinaryUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
      toast.error('Cloudinary upload is not configured for this admin app.');
      return;
    }
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      toast.error('Use a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Images must be smaller than 10 MB.');
      return;
    }
    if (formData.imageGallery.length >= 8) {
      toast.error('Maximum 8 images per product.');
      return;
    }

    setUploading(true);
    try {
      const body = new FormData();
      body.append('file', file);
      body.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
      body.append('folder', 'chronix/products');
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: 'POST', body }
      );
      const data = await response.json();
      if (!response.ok || !data.secure_url) {
        throw new Error(data.error?.message || 'Cloudinary upload failed');
      }
      setFormData(prev => ({
        ...prev,
        imageGallery: [...prev.imageGallery, data.secure_url].slice(0, 8)
      }));
      toast.success('Image uploaded to Cloudinary');
    } catch (error) {
      console.error('Cloudinary upload failed:', error);
      toast.error(error.message || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (index) => {
    setFormData(prev => ({
      ...prev,
      imageGallery: prev.imageGallery.filter((_, i) => i !== index)
    }));
  };

  // ── TAGS LOGIC ───────────────────────────────────────────────

  const addTag = (e) => {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault();
      if (!formData.tags.includes(tagInput.trim())) {
        setFormData(prev => ({ ...prev, tags: [...prev.tags, tagInput.trim()] }));
      }
      setTagInput('');
    }
  };

  const removeTag = (tag) => {
    setFormData(prev => ({ ...prev, tags: prev.tags.filter(t => t !== tag) }));
  };

  // ── SAVE LOGIC ───────────────────────────────────────────────

  const handleSave = (e) => {
    if (e) e.preventDefault();
    if (productMutation.isPending || uploading || loadFailed) return;
    setValidation('');

    // Validation
    if (!formData.name?.trim()) return setValidation('Enter a product name.');
    
    const skus = formData.variants.map(v => v.sku?.trim()).filter(Boolean);
    if (new Set(skus).size !== skus.length) return setValidation('Each variant needs a unique SKU.');

    const variants = formData.variants.map(v => ({ ...v, price: Number(v.price || 0), stock: Number(v.stock) }));
    if (variants.some(variant => !Number.isFinite(variant.price) || variant.price < 0 || !Number.isSafeInteger(variant.stock) || variant.stock < 0)) {
      return setValidation('Enter whole-number stock and leave the price blank to inherit the base price.');
    }
    const stock = variants.length ? variants.reduce((sum, variant) => sum + variant.stock, 0) : Number(formData.stock);
    const inheritsBase = !variants.length || variants.some(variant => variant.price === 0);
    const price = inheritsBase ? Number(formData.price) : Math.min(...variants.map(variant => variant.price));
    if (!Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(stock) || stock < 0) return setValidation('Enter a positive base price and whole-number stock.');
    const deal = Number(formData.dealPrice);
    if (inheritsBase && formData.isOnDeal && (!Number.isFinite(deal) || deal <= 0 || deal >= price)) {
      return setValidation('The deal price must be positive and below the base price.');
    }
    const payload = { ...formData, price, variants, stock, totalInv: stock, dealPrice: deal > 0 ? deal : null };
    if (dealExpiry !== null && inheritsBase) payload.dealEndsAt = dealExpiry ? `${dealExpiry}T23:59:59.999Z` : null;

    productMutation.mutate(payload);
  };

  // ── RICH TEXT TOOLBAR ────────────────────────────────────────

  const insertText = (before, after = '') => {
    const textarea = document.getElementById('features-textarea');
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const text = textarea.value;
    const beforeText = text.substring(0, start);
    const selectedText = text.substring(start, end);
    const afterText = text.substring(end);

    const newText = beforeText + before + selectedText + after + afterText;
    setFormData({ ...formData, featuresMarkdown: newText });
    
    // Reset focus
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + before.length, end + before.length);
    }, 10);
  };

  if (loadFailed) return <div className="ops-page"><p role="alert">Product details could not load.</p><button className="btn btn-obsidian" onClick={() => window.location.reload()}>Try again</button></div>;
  if (loading) return (
    <div className="d-flex align-items-center justify-content-center min-vh-100 bg-white">
      <div className="spinner-border text-amber" />
    </div>
  );

  const basePrice = Number(formData.price) || 0;
  const variantPrices = formData.variants.map(v => Number(v.price) || basePrice);
  const minVariantPrice = Math.min(...(variantPrices.length ? variantPrices : [basePrice])).toLocaleString();
  const maxVariantPrice = Math.max(...(variantPrices.length ? variantPrices : [basePrice])).toLocaleString();
  const totalInv = variantPrices.length ? formData.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0) : Number(formData.stock) || 0;
  const usesBase = !variantPrices.length || formData.variants.some(v => Number(v.price || 0) === 0);

  return (
    <div className="edit-product-page pb-5">
      <style>{`
        .edit-product-page { background: #F9FAFB; min-height: 100vh; font-family: 'DM Sans', sans-serif; }
        .editor-card { background: #FFFFFF; border: 1px solid #E5E7EB; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,0.02); padding: clamp(16px, 3vw, 28px); margin-bottom: 24px; }
        .section-title { font-size: 14px; font-weight: 700; color: #111827; letter-spacing: normal; margin-bottom: 24px; display: flex; align-items: center; gap: 10px; }
        .form-label { font-size: 13px; font-weight: 600; color: #374151; margin-bottom: 8px; }
        .form-control, .form-select { border-radius: 8px; border: 1px solid #D1D5DB; padding: 10px 14px; font-size: 14px; transition: background-color 120ms, border-color 120ms; }
        .form-control:focus, .form-select:focus { border-color: #F5A623; box-shadow: 0 0 0 3px rgba(245,166,35,0.1); outline: 2px solid var(--color-amber); }
        .variant-table td { padding: 12px 8px; vertical-align: middle; }
        .variant-table th { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #6B7280; font-weight: 700; padding: 8px; border-bottom: 1px solid #F3F4F6; }
        .img-slot { width: 100px; height: 100px; border-radius: 8px; border: 1.5px dashed #D1D5DB; display: flex; align-items: center; justify-content: center; position: relative; cursor: pointer; transition: background-color 120ms, border-color 120ms; overflow: hidden; background: #fafafa; }
        .img-slot:hover { border-color: #F5A623; background: #fff; }
        .img-slot img { width: 100%; height: 100%; object-fit: cover; }
        .remove-img { position: absolute; top: 4px; right: 4px; background: rgba(220,38,38,0.9); color: white; border: none; border-radius: 4px; padding: 6px; display: block; }
        .img-slot:hover .remove-img { display: block; }
        .toolbar-btn { background: transparent; border: none; color: #6B7280; padding: 6px; border-radius: 4px; transition: background-color 120ms, border-color 120ms; }
        .toolbar-btn:hover { background: #F3F4F6; color: #111827; }
        .tag-pill { background: #F3F4F6; color: #374151; border-radius: 6px; padding: 4px 10px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
        .sticky-summary { position: sticky; top: 32px; }
        .status-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
      `}</style>

      {validation && <p role="alert" className="mx-3 mt-3 text-danger">{validation}</p>}
      {/* ── TOP NAVIGATION BAR ─────────────────────────────────── */}
      <div className="bg-white border-bottom py-3 px-4 position-sticky top-0 shadow-sm" style={{ zIndex: 100 }}>
        <div className="container-fluid d-flex justify-content-between align-items-center flex-wrap gap-3">
          <div className="d-flex align-items-center gap-4">
            <button onClick={() => navigate('/products')} className="btn btn-sm btn-link text-t3 p-0 d-flex align-items-center gap-2" style={{ textDecoration: 'none' }}>
              <HiOutlineArrowLeft /> Back
            </button>
            <div>
              <h1 className="h5 m-0 fw-bold text-t1">{isEdit ? `Edit: ${formData.name || 'Product'}` : 'Add product'}</h1>
            </div>
          </div>
          <div className="d-flex gap-2">
             <button className="btn btn-obsidian px-4" onClick={() => navigate('/products')}>Discard</button>
             <button 
              className="btn btn-amber px-4 d-flex align-items-center gap-2" 
              onClick={handleSave}
              disabled={productMutation.isPending || uploading}
             >
               <HiOutlineSave size={18} /> {productMutation.isPending ? 'Syncing...' : 'Save Product'}
             </button>
          </div>
        </div>
      </div>

      <div className="container-fluid mt-4 px-4">
        <div className="row g-4">
          
          {/* ────── LEFT COLUMN (CORE CONTENT) ────── */}
          <div className="col-lg-8">
            
            {/* 1. Basic Information */}
            <div className="editor-card">
              <h2 className="section-title"><HiOutlineInformationCircle /> Basic Information</h2>
              <div className="mb-4">
                <label className="form-label" htmlFor="editor-name">Product Name</label>
                <input 
                  className="form-control" 
                  placeholder="e.g. Royal Oak Selfwinding" 
                  id="editor-name" value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="row">
                <div className="col-md-6 mb-4">
                  <label className="form-label" htmlFor="editor-category">Category</label>
                  <select className="form-select" id="editor-category" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>
                    {Categories.map(c => <option key={c}>{c}</option>)}
                  </select>
                </div>
                <div className="col-md-6 mb-4">
                  <label className="form-label" htmlFor="editor-brand">Brand</label>
                  <input className="form-control" placeholder="Chronix Maison" id="editor-brand" value={formData.brand} onChange={e => setFormData({ ...formData, brand: e.target.value })} />
                </div>
              </div>
              <div className="row">
                <div className="col-md-6 mb-0">
                  <label className="form-label" htmlFor="editor-productType">Product Type</label>
                  <input className="form-control" id="editor-productType" value={formData.productType} readOnly style={{ background: '#f9f9f9' }} />
                </div>
                <div className="col-md-6 mb-0">
                  <label className="form-label" htmlFor="editor-gender">Gender</label>
                  <select className="form-select" id="editor-gender" value={formData.gender} onChange={e => setFormData({ ...formData, gender: e.target.value })}>
                    <option>Men</option><option>Women</option><option>Unisex</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 2. Variant System (CORE) */}
            <div className="editor-card">
              <div className="d-flex justify-content-between align-items-center mb-4">
                <h2 className="section-title m-0"><HiOutlineCube /> Variants</h2>
                <button className="btn btn-sm btn-obsidian" onClick={addVariant}>
                  <HiOutlinePlus className="me-1" /> Add Variant
                </button>
              </div>
              
              <div className="table-responsive">
                <table className="table variant-table w-100">
                  <thead>
                    <tr>
                      <th style={{ width: 100 }}>Size</th>
                      <th>Color</th>
                      <th>Strap</th>
                      <th style={{ width: 120 }}>Price (₹)</th>
                      <th style={{ width: 90 }}>Stock</th>
                      <th style={{ width: 140 }}>SKU</th>
                      <th style={{ width: 40 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {formData.variants.map((v, i) => (
                      <tr key={i}>
                        <td>
                          <select className="form-select form-select-sm" aria-label={`Case size for variant ${i + 1}`} value={v.dialSize} onChange={e => updateVariant(i, 'dialSize', e.target.value)}>
                             <option>38mm</option><option>40mm</option><option>42mm</option><option>44mm</option>
                          </select>
                        </td>
                        <td>
                          <input className="form-control form-control-sm" aria-label={`Finish name for variant ${i + 1}`} value={v.colorName} onChange={e => updateVariant(i, 'colorName', e.target.value)} placeholder="Noir" />
                        </td>
                        <td>
                          <input className="form-control form-control-sm" aria-label={`Strap for variant ${i + 1}`} value={v.strap} onChange={e => updateVariant(i, 'strap', e.target.value)} placeholder="Steel" />
                        </td>
                        <td>
                          <input className="form-control form-control-sm" type="number" min="0" step=".01" placeholder="Base price" aria-label={`Price for variant ${i + 1}`} value={v.price || ''} onChange={e => updateVariant(i, 'price', e.target.value)} />
                        </td>
                        <td>
                          <input className="form-control form-control-sm" type="number" aria-label={`Stock for variant ${i + 1}`} value={v.stock} onChange={e => updateVariant(i, 'stock', e.target.value)} />
                        </td>
                        <td>
                          <input className="form-control form-control-sm border-0 bg-light font-mono x-small" aria-label={`SKU for variant ${i + 1}`} value={v.sku} readOnly style={{ fontSize: '10px' }} />
                        </td>
                        <td>
                          <button className="toolbar-btn text-danger" aria-label={`Remove variant ${i + 1}`} onClick={() => removeVariant(i)}><HiOutlineTrash /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {formData.variants.length === 0 && (
                <div className="text-center py-4 text-t3 opacity-50 small">No variants added. This watch uses the base price and stock.</div>
              )}
            </div>

            {/* 3. Description & Features */}
            <div className="editor-card">
              <h2 className="section-title"><HiOutlineEye /> Product description</h2>
              <div className="mb-4">
                <label className="form-label" htmlFor="editor-description">Product Description</label>
                <textarea 
                  className="form-control" 
                  rows={4} 
                  placeholder="Tell the story of this masterpiece..." 
                  id="editor-description" value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label" htmlFor="features-textarea">Product Features (Rich Syntax)</label>
                <div className="border border-bottom-0 rounded-top p-2 bg-light d-flex gap-1">
                   {[
                     { icon: HiOutlineBold, action: () => insertText('**', '**') },
                     { icon: HiOutlineItalic, action: () => insertText('_', '_') },
                     { icon: HiOutlineListBullet, action: () => insertText('\n- ') },
                     { icon: HiOutlineLink, action: () => insertText('[', '](url)') },
                   ].map((Tool, idx) => (
                     <button key={idx} className="toolbar-btn" aria-label={Tool.label || Tool.title || `Formatting action ${idx + 1}`} onClick={Tool.action} type="button">
                       <Tool.icon size={16} />
                     </button>
                   ))}
                </div>
                <textarea 
                  id="features-textarea"
                  className="form-control rounded-0 rounded-bottom" 
                  rows={6} 
                  placeholder="Key selling points..." 
                  value={formData.featuresMarkdown}
                  onChange={e => setFormData({ ...formData, featuresMarkdown: e.target.value })}
                  style={{ borderTop: 'none', fontFamily: 'var(--font-mono)' }}
                />
              </div>
            </div>

          </div>

          {/* ────── RIGHT COLUMN (METADATA & MEDIA) ────── */}
          <div className="col-lg-4">
            
            {/* 1. Pricing Summary (Auto) */}
            <div className="editor-card sticky-summary">
               <h2 className="section-title"><HiOutlineTag /> Pricing and stock</h2>
               {usesBase ? <div className="d-grid gap-3 mb-3">
                 <label>Base price (₹)<input className="form-control" type="number" min=".01" step=".01" value={formData.price ?? ''} onChange={e => setFormData({...formData, price:e.target.value})} /></label>
                 {!variantPrices.length && <label>Stock<input className="form-control" type="number" min="0" step="1" value={formData.stock ?? ''} onChange={e => setFormData({...formData, stock:e.target.value})} /></label>}
                 <label><input className="form-check-input me-2" type="checkbox" checked={formData.isOnDeal === true} onChange={e => setFormData({...formData, isOnDeal:e.target.checked})} />Apply a deal to the base price</label>
                 {formData.isOnDeal && <>
                   <label>Deal price (₹)<input className="form-control" type="number" min=".01" step=".01" value={formData.dealPrice ?? ''} onChange={e => setFormData({...formData, dealPrice:e.target.value})} /></label>
                   <label>New deal end date (UTC)<input className="form-control" type="date" value={dealExpiry ?? ''} onChange={e => setDealExpiry(e.target.value)} />
                     <small>Leave unchanged to keep the saved expiry.</small>
                   </label>
                 </>}
               </div> : <p className="small text-t3">Each variant uses its saved price.</p>}

               <div className="d-flex justify-content-between mb-2">
                 <span className="small text-t3">Price Range</span>
                 <span className="fw-bold text-t1">₹{minVariantPrice} – ₹{maxVariantPrice}</span>
               </div>
               <div className="d-flex justify-content-between mb-4">
                 <span className="small text-t3">Total Global Stock</span>
                 <span className={`fw-bold ${totalInv < 5 ? 'text-danger' : 'text-success'}`}>{totalInv} Units</span>
               </div>
               <div className="p-3 rounded-3 bg-gold bg-opacity-10 border border-gold border-opacity-20">
                 <p className="m-0 x-small text-gold-dim d-flex align-items-center gap-2">
                   <HiOutlineExclamationCircle /> Leave a variant price blank to use the base price and any active deal.
                 </p>
               </div>
            </div>

            {/* 2. Media Upload */}
            <div className="editor-card">
              <h2 className="section-title"><HiOutlinePhotograph /> Product images</h2>
              <div className="d-flex gap-2 flex-wrap mb-3">
                <AnimatePresence>
                  {formData.imageGallery.map((url, i) => (
                    <Motion.div
                      key={url} 
                      className="img-slot"
                      initial={{ opacity:0, scale:0.8 }}
                      animate={{ opacity:1, scale:1 }}
                      exit={{ opacity:0, scale:0.8 }}
                    >
                      <img src={url} alt="" />
                      {i === 0 && <span className="position-absolute bottom-0 start-0 w-100 py-1 text-center bg-dark text-white x-small opacity-75">Cover</span>}
                      <button className="remove-img" aria-label={`Remove product image ${i + 1}`} onClick={() => removeImage(i)}><HiOutlineTrash size={12} /></button>
                    </Motion.div>
                  ))}
                </AnimatePresence>
              </div>
              <div className="d-flex gap-2 mb-2">
                <label className="btn btn-outline-secondary mb-0">
                  {uploading ? 'Uploading…' : 'Upload image'}
                  <input
                    type="file"
                    hidden
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCloudinaryUpload}
                    disabled={uploading}
                  />
                </label>
                <span className="x-small text-t3 align-self-center">Cloudinary CDN</span>
              </div>
              <div className="input-group">
                <input
                  type="url"
                  className="form-control"
                  value={imageUrl}
                  onChange={e => setImageUrl(e.target.value)}
                  placeholder="https://example.com/watch.jpg"
                  aria-label="Public product image URL"
                />
                <button type="button" className="btn btn-outline-secondary" onClick={handleAddImageUrl}>
                  <HiOutlinePlus size={18} />
                </button>
              </div>
              <p className="x-small text-t3 m-0 mt-2 opacity-75">Upload JPG, PNG, or WebP files through Cloudinary, or add public HTTPS image URLs.</p>
            </div>

            {/* 3. Status & Publishing */}
            <div className="editor-card">
              <h2 className="section-title"><HiOutlineClock /> Publishing</h2>
              <div className="mb-4">
                <label className="form-label">Publishing Status</label>
                <select className="form-select" value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value })}>
                   {StatusOptions.map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="mb-4">
                <label className="form-label">Availability</label>
                <select className="form-select" value={formData.availability} onChange={e => setFormData({ ...formData, availability: e.target.value })}>
                   {AvailabilityOptions.map(a => <option key={a}>{a}</option>)}
                </select>
              </div>
              <div className="row">
                <div className="col-6">
                  <label className="form-label">Date</label>
                  <input type="date" className="form-control" value={formData.publishDate} onChange={e => setFormData({ ...formData, publishDate: e.target.value })} />
                </div>
                <div className="col-6">
                  <label className="form-label">Time</label>
                  <input type="time" className="form-control" value={formData.publishTime} onChange={e => setFormData({ ...formData, publishTime: e.target.value })} />
                </div>
              </div>
            </div>

            {/* 4. Tags & Attributes */}
            <div className="editor-card">
              <h2 className="section-title"><HiOutlineHashtag /> Search tags</h2>
              <div className="mb-4">
                <label className="form-label">Product Tags</label>
                <input 
                  className="form-control" 
                  placeholder="Type and press Enter..." 
                  value={tagInput}
                  onChange={e => setTagInput(e.target.value)}
                  onKeyDown={addTag}
                />
                <div className="d-flex flex-wrap gap-2 mt-3">
                  {formData.tags.map(t => (
                    <span key={t} className="tag-pill">
                      {t} <HiOutlineTrash className="cursor-pointer text-danger" onClick={() => removeTag(t)} />
                    </span>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '20px', marginTop: '20px' }}>
                 <p className="form-label mb-3">Watch Specifications</p>
                 <div className="mb-3">
                   <input className="form-control form-control-sm mb-2" placeholder="Movement (e.g. Automatic)" value={formData.attributes.movement} onChange={e => setFormData({ ...formData, attributes: { ...formData.attributes, movement: e.target.value } })} />
                   <input className="form-control form-control-sm mb-2" placeholder="Material (e.g. Sapphire Crystal)" value={formData.attributes.material} onChange={e => setFormData({ ...formData, attributes: { ...formData.attributes, material: e.target.value } })} />
                   <input className="form-control form-control-sm" placeholder="Water Resistance" value={formData.attributes.waterResistance} onChange={e => setFormData({ ...formData, attributes: { ...formData.attributes, waterResistance: e.target.value } })} />
                 </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
};

export default EditProduct;
