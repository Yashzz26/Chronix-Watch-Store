import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { collection, getDocs } from 'firebase/firestore';
import OperationsDialog from '../components/OperationsDialog';
import { db } from '../lib/firebase';
import { apiCall } from '../lib/apiHelper';
import toast from 'react-hot-toast';

const empty = { code:'', discountType:'percentage', discountValue:'', description:'', minimumSpend:'', maxRedemptions:'', expiry:'', isActive:false };
const count = coupon => coupon.redemptionCount ?? coupon.timesUsed ?? coupon.usageCount ?? 0;
const limit = coupon => coupon.maxRedemptions ?? coupon.usageLimit ?? coupon.maxUses ?? coupon.limit;
const type = coupon => ['flat','amount','flat_rate'].includes(coupon.discountType || coupon.type) ? 'flat' : 'percentage';
const value = coupon => coupon.discountValue ?? coupon.discount ?? coupon.value;
const rawExpiry = c => c.expiresAt || c.expiryDate || c.validTill || c.validUntil;
const date = c => {
  const raw = rawExpiry(c);
  const value = raw ? (raw.toDate?.() || new Date(raw)) : null;
  if (value && typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw)) value.setUTCHours(23,59,59,999);
  return value;
};
const rupees = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const expiryText = c => { const end = date(c); return end && Number.isFinite(end.getTime()) ? end.toLocaleDateString('en-IN',{timeZone:'UTC'}) : 'No expiry'; };

export default function Coupons() {
 const client = useQueryClient();
 const [editor,setEditor] = useState(null);
 const [removing,setRemoving] = useState(null);
 const [search,setSearch] = useState('');
 const [status,setStatus] = useState('all');
 const [viewedAt] = useState(() => Date.now());
 const query = useQuery({ queryKey:['admin-coupons'], queryFn:async()=>{
   const snap=await getDocs(collection(db,'coupons'));
   return snap.docs.map(ref=>({...ref.data(),id:ref.id})).sort((a,b)=>String(a.code).localeCompare(String(b.code)));
 }});
 const save=useMutation({ mutationFn:({id,form})=>apiCall(id?'put':'post',id?`/api/coupons/${id}`:'/api/coupons',form),
   onSuccess:()=>{ client.invalidateQueries({queryKey:['admin-coupons']});setEditor(null);toast.success('Coupon saved'); }});
 const remove=useMutation({ mutationFn:id=>apiCall('delete',`/api/coupons/${id}`),
   onSuccess:()=>{ client.invalidateQueries({queryKey:['admin-coupons']});setRemoving(null);toast.success('Coupon removed'); }});
 function open(coupon) {
   save.reset();
   setEditor(coupon ? {id:coupon.id,form:{...empty,code:coupon.code || '',discountType:type(coupon),discountValue:value(coupon) ?? '',
     description:coupon.description || '',minimumSpend:coupon.minimumSpend ?? '',maxRedemptions:limit(coupon) || '',isActive:coupon.isActive === true}} : {form:{...empty}});
 }
 const update=(name,newValue)=>setEditor(previous=>({...previous,form:{...previous.form,[name]:newValue}}));
 const coupons=(query.data || []).filter(c=>String(c.code || '').toLowerCase().includes(search.trim().toLowerCase()) &&
    (status==='all' || Boolean(c.isActive)===(status==='active')));
 const form=editor?.form;
 return <div className="ops-page">
   <header className="ops-heading"><div><h1>Coupons</h1><p>Manage discounts, limits and expiry dates.</p></div><button className="btn btn-amber" onClick={()=>open()}>Create coupon</button></header>
   <div className="ops-toolbar mb-3"><label>Search by code<input type="search" className="form-control" value={search} onChange={e=>setSearch(e.target.value)} /></label>
     <label>Status<select className="form-select" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All</option><option value="active">Active flag</option><option value="inactive">Inactive</option></select></label></div>
   {query.isPending ? <p role="status">Loading coupons…</p> : query.isError ? <p role="alert">Coupons could not load. <button className="btn btn-obsidian" onClick={()=>query.refetch()}>Try again</button></p> :
   coupons.length ? <div className="ops-panel ops-scroll" tabIndex={0} role="region" aria-label="Coupon table"><table className="table table-chronix mb-0">
     <thead><tr>{['Code','Discount','Minimum spend','Uses','Expiry','Status','Actions'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
     <tbody>{coupons.map(c=><tr key={c.id}><th scope="row">{c.code}</th><td>{value(c) == null ? '—' : type(c)==='flat' ? rupees.format(value(c)) : `${value(c)}%`}</td><td>{rupees.format(c.minimumSpend || 0)}</td>
       <td>{count(c)} / {limit(c) || 'Unlimited'}</td><td>{expiryText(c)}</td><td>{!c.isActive?'Inactive':date(c)?.getTime()<viewedAt?'Expired':limit(c)&&count(c)>=limit(c)?'Limit reached':'Active'}</td>
       <td><div className="ops-toolbar"><button className="btn btn-obsidian" aria-label={`Edit ${c.code}`} onClick={()=>open(c)}>Edit</button><button className="btn btn-link" aria-label={`Delete ${c.code}`} onClick={()=>{remove.reset();setRemoving(c);}}>Delete</button></div></td></tr>)}</tbody>
   </table></div> : <p>{query.data?.length ? 'No coupons match the filters.' : 'No coupons yet.'}</p>}
   {editor && <OperationsDialog labelledBy="coupon-editor" onClose={()=>{if(!save.isPending)setEditor(null);}}>
     <h2 id="coupon-editor">{editor.id ? 'Edit coupon' : 'Create coupon'}</h2>
     <form className="d-grid gap-3" onSubmit={e=>{e.preventDefault(); if(!save.isPending) save.mutate({id:editor.id,form});}}>
       <label>Code<input className="form-control" required maxLength={64} value={form.code} onChange={e=>update('code',e.target.value.toUpperCase())} /></label>
       <label>Discount type<select className="form-select" value={form.discountType} onChange={e=>update('discountType',e.target.value)}><option value="percentage">Percentage</option><option value="flat">Fixed amount (₹)</option></select></label>
       <label>Discount amount<input className="form-control" required type="number" step=".01" min=".01" max={form.discountType==='percentage'?100:undefined} value={form.discountValue} onChange={e=>update('discountValue',e.target.value)} /></label>
       <label>Minimum spend (₹)<input className="form-control" type="number" min="0" step=".01" value={form.minimumSpend} onChange={e=>update('minimumSpend',e.target.value)} /></label>
       <label>Usage limit<input className="form-control" type="number" min="0" step="1" value={form.maxRedemptions} onChange={e=>update('maxRedemptions',e.target.value)} /><small>Leave blank for unlimited uses.</small></label>
       <label>{editor.id ? 'Set a new expiry date (UTC)' : 'Expiry date (UTC)'}<input className="form-control" type="date" value={form.expiry} onChange={e=>update('expiry',e.target.value)} />{editor.id && <small>Leave blank to keep the existing expiry.</small>}</label>
       <label>Description<textarea className="form-control" value={form.description} onChange={e=>update('description',e.target.value)} /></label>
       <label><input type="checkbox" className="form-check-input me-2" checked={form.isActive} onChange={e=>update('isActive',e.target.checked)} />Active</label>
       {save.isError && <p role="alert">{save.error.message || 'Coupon could not be saved.'}</p>}
       <div className="ops-toolbar"><button type="button" className="btn btn-obsidian" disabled={save.isPending} onClick={()=>setEditor(null)}>Cancel</button><button type="submit" className="btn btn-amber" disabled={save.isPending}>{save.isPending?'Saving…':'Save coupon'}</button></div>
     </form>
   </OperationsDialog>}
   {removing && <OperationsDialog labelledBy="coupon-delete" onClose={()=>{if(!remove.isPending)setRemoving(null);}}>
     <h2 id="coupon-delete">Delete coupon {removing.code}</h2><p>Customers will no longer be able to use this code.</p>
     {remove.isError && <p role="alert">The coupon could not be deleted.</p>}
     <div className="ops-toolbar"><button autoFocus className="btn btn-obsidian" disabled={remove.isPending} onClick={()=>setRemoving(null)}>Cancel</button>
       <button className="btn btn-danger" disabled={remove.isPending} onClick={()=>remove.mutate(removing.id)}>{remove.isPending?'Deleting…':'Delete coupon'}</button></div>
   </OperationsDialog>}
 </div>;
}
