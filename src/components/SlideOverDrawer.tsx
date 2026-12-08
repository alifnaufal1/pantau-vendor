import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

interface SlideOverDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function SlideOverDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
}: SlideOverDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0a172e]/40 backdrop-blur-[1px]"
          />

          <motion.aside
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 flex max-h-[calc(100vh-24px)] w-full flex-col overflow-hidden rounded-2xl border border-[#e6e8ec] bg-white shadow-2xl sm:max-h-[calc(100vh-48px)] sm:max-w-[560px]"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[#e6e8ec] px-5 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <h2
                  id="drawer-title"
                  className="text-lg font-bold tracking-tight text-[#0a172e]"
                >
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-1 text-sm text-[#272422]/75 leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup panel"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#e6e8ec] text-[#272422]/70 transition-colors hover:bg-[#f7f8fa] hover:text-[#0a172e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#033367]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 sm:py-6">
              {children}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
