import { useLayoutEffect, useRef } from 'react';

export default function AccountDialog({ labelledBy, onDismiss, children }) {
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
  return <dialog ref={ref} className="account-modal" aria-labelledby={labelledBy}
    onCancel={event => { event.preventDefault(); onDismiss(); }}>{children}</dialog>;
}
