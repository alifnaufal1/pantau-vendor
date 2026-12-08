import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { ConfirmDialogState } from '../types/procurement';

interface ConfirmModalProps {
  dialog: ConfirmDialogState | null;
  onClose: () => void;
}

export function ConfirmModal({ dialog, onClose }: ConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setSubmitError(null);
  }, [dialog]);

  if (!dialog) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      await dialog.onConfirm();
      onClose();
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : 'Terjadi kesalahan saat menyimpan perubahan.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const buttonClasses =
    dialog.tone === 'danger'
      ? 'bg-red-600 text-white hover:bg-red-700'
      : dialog.tone === 'accent'
        ? 'bg-[#ef8423] text-[#0a172e] hover:bg-[#df7718]'
        : 'bg-[#033367] text-white hover:bg-[#0a172e]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div
        className="fixed inset-0 bg-[#0a172e]/45 backdrop-blur-[1px]"
        onClick={() => !submitting && onClose()}
      />

      <div className="relative z-10 w-full max-w-md rounded-xl border border-[#e6e8ec] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                dialog.tone === 'danger'
                  ? 'bg-red-50 text-red-600'
                  : dialog.tone === 'accent'
                    ? 'bg-[#fde7c2] text-[#0a172e]'
                    : 'bg-[#033367]/10 text-[#033367]'
              }`}
            >
              {dialog.tone === 'danger' ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3
                id="confirm-modal-title"
                className="text-base font-bold text-[#0a172e]"
              >
                {dialog.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#272422]/80">
                {dialog.description}
              </p>
              {submitError && (
                <p role="alert" className="mt-3 text-sm font-medium text-red-700">
                  {submitError}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Batal"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#272422]/60 hover:bg-[#f7f8fa] hover:text-[#0a172e] disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex h-10 items-center justify-center rounded-lg border border-[#d6dae2] bg-white px-4 text-sm font-semibold text-[#272422] transition-colors hover:bg-[#f7f8fa] disabled:opacity-50 whitespace-nowrap"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${buttonClasses}`}
          >
            {submitting ? 'Memproses...' : dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
