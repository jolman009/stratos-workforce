import { useCallback, useEffect, useRef, useState } from 'react';

/** How long a success message stays before it hides itself. Errors stay until the next action. */
const NOTICE_MS = 6_000;

/**
 * One shared way to tell the worker what happened: a red error banner when something fails,
 * and a short-lived blue status message when something worked.
 */
export function useFeedback() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const showError = useCallback((prefix: string, cause?: unknown) => {
    setError(`${prefix} ${cause instanceof Error ? cause.message : ''}`.trim());
  }, []);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const clearError = useCallback(() => setError(null), []);
  const clearNotice = useCallback(() => {
    window.clearTimeout(timer.current);
    setNotice(null);
  }, []);
  const clearAll = useCallback(() => {
    clearError();
    clearNotice();
  }, [clearError, clearNotice]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const banner = <FeedbackBanner error={error} notice={notice} onDismissError={clearError} onDismissNotice={clearNotice} />;

  return { error, notice, showError, showNotice, clearError, clearAll, banner };
}

export type Feedback = ReturnType<typeof useFeedback>;

interface FeedbackBannerProps {
  error: string | null;
  notice: string | null;
  onDismissError: () => void;
  onDismissNotice: () => void;
}

export function FeedbackBanner({ error, notice, onDismissError, onDismissNotice }: FeedbackBannerProps) {
  if (!error && !notice) return null;
  return (
    <>
      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-error/20 bg-error/10 px-4 py-3 text-sm font-medium text-error flex items-start justify-between gap-4">
          <span>{error}</span>
          <button type="button" onClick={onDismissError} className="text-xs font-bold uppercase tracking-widest hover:underline">
            Dismiss
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="mb-6 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm font-medium text-primary flex items-start justify-between gap-4">
          <span>{notice}</span>
          <button type="button" onClick={onDismissNotice} className="text-xs font-bold uppercase tracking-widest hover:underline">
            Dismiss
          </button>
        </div>
      )}
    </>
  );
}
