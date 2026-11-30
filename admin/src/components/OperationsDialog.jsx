import { useLayoutEffect, useRef } from 'react';
import './operations.css';

export default function OperationsDialog({ labelledBy, onClose, drawer = false, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (trigger?.isConnected && trigger instanceof HTMLElement) trigger.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={ref} className={drawer ? 'ops-dialog ops-drawer' : 'ops-dialog'} aria-labelledby={labelledBy}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    {children}
  </dialog>;
}
