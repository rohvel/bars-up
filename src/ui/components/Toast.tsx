import { useEffect, useState } from 'preact/hooks';

type ToastMsg = { id: number; text: string };
let nextId = 1;
const subs = new Set<(t: ToastMsg) => void>();

export function toast(text: string) {
  const t = { id: nextId++, text };
  subs.forEach((fn) => fn(t));
}

export function ToastHost() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const on = (t: ToastMsg) => {
      setItems((cur) => [...cur.slice(-2), t]);
      setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== t.id)), 3200);
    };
    subs.add(on);
    return () => {
      subs.delete(on);
    };
  }, []);
  return (
    <div class="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div class="toast" key={t.id}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
