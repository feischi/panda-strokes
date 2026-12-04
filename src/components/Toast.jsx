import { AlertCircle, Sparkles, X } from 'lucide-react';

export default function Toast({ toast, onDismiss }) {
  if (!toast?.message) return null;

  const isError = toast.type === 'error';

  return (
    <div className="fixed bottom-5 inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
      <div
        key={toast.id}
        role={isError ? 'alert' : 'status'}
        aria-live={isError ? 'assertive' : 'polite'}
        className={`pointer-events-auto flex items-center gap-2.5 max-w-md rounded-2xl border-2 px-4 py-2.5 text-sm font-bold shadow-lg backdrop-blur-xs animate-pop-in ${
          isError
            ? 'border-rose-300 bg-rose-50/95 text-rose-800'
            : 'border-emerald-300 bg-emerald-50/95 text-emerald-900'
        }`}
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 text-rose-600 flex-shrink-0" aria-hidden="true" />
        ) : (
          <Sparkles className="h-4 w-4 text-emerald-600 flex-shrink-0" aria-hidden="true" />
        )}
        <span className="leading-snug">{toast.message}</span>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="关闭通知"
            className={`ml-1 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-lg transition cursor-pointer ${
              isError
                ? 'text-rose-500 hover:bg-rose-100'
                : 'text-emerald-600 hover:bg-emerald-100'
            }`}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
