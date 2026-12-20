import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Toast } from 'radix-ui';
import { cn } from '@/lib/cn';

const ToastContext = createContext(null);

const TONES = {
  neutral: 'border-l-line-strong',
  success: 'border-l-success',
  danger: 'border-l-danger',
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const notify = useCallback((toast) => {
    nextId.current += 1;
    const id = nextId.current;
    setToasts((current) => [...current, { id, ...toast }]);
  }, []);

  const remove = (id) => setToasts((current) => current.filter((toast) => toast.id !== id));

  return (
    <ToastContext.Provider value={notify}>
      <Toast.Provider swipeDirection="right" duration={5000}>
        {children}
        {toasts.map(({ id, title, description, tone = 'neutral' }) => (
          <Toast.Root
            key={id}
            onOpenChange={(open) => !open && remove(id)}
            className={cn(
              'bg-raised border-line shadow-float data-[state=open]:animate-rise flex items-start gap-3 rounded-xl border border-l-4 p-3.5',
              TONES[tone],
            )}
          >
            <div className="grid flex-1 gap-0.5">
              <Toast.Title className="font-semibold">{title}</Toast.Title>
              {description && (
                <Toast.Description className="text-muted">{description}</Toast.Description>
              )}
            </div>
            <Toast.Close aria-label="Dismiss" className="text-muted hover:text-ink -m-1.5 p-1.5">
              <X className="size-4" aria-hidden="true" />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed inset-x-4 bottom-4 z-60 flex flex-col gap-2 sm:left-auto sm:w-80" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const notify = useContext(ToastContext);
  if (!notify) throw new Error('useToast requires ToastProvider');
  return notify;
}
