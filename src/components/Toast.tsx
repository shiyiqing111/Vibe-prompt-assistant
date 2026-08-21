import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useRef, useState } from 'react';

export type ToastType = 'info' | 'success' | 'warning' | 'error';

export type ToastState = {
  id: number;
  message: string;
  type: ToastType;
};

const STYLES: Record<ToastType, { box: string; icon: typeof Info }> = {
  info: { box: 'bg-white text-slate-800', icon: Info },
  success: { box: 'bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
  warning: { box: 'bg-amber-50 text-amber-800', icon: AlertTriangle },
  error: { box: 'bg-red-50 text-red-800', icon: AlertCircle },
};

export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);
  const counterRef = useRef(0);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', duration = 2400) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      counterRef.current += 1;
      setToast({ id: counterRef.current, message, type });
      timerRef.current = window.setTimeout(() => {
        setToast(null);
        timerRef.current = null;
      }, duration);
    },
    [],
  );

  return { toast, showToast };
}

export function Toast({ toast }: { toast: ToastState | null }) {
  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className={`flex items-center gap-3 px-6 py-3 rounded-xl border-4 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] font-bold text-sm max-w-[80vw] ${
              STYLES[toast.type].box
            }`}
          >
            {(() => {
              const Icon = STYLES[toast.type].icon;
              return <Icon size={18} strokeWidth={2.5} className="shrink-0" />;
            })()}
            <span className="truncate">{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
