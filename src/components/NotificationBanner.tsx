import { AlertTriangle, BarChart3, Bell, X } from 'lucide-react';
import {
  dismissActiveToast,
  markAllNotificationsRead,
  useNotificationCenter,
} from '../core/notificationManager';

interface NotificationBannerProps {
  onOpenUsage: () => void;
}

export function NotificationBanner({ onOpenUsage }: NotificationBannerProps) {
  const { activeToast } = useNotificationCenter();

  if (!activeToast) return null;

  const isWarning = activeToast.severity === 'warning';

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-16 z-40 flex justify-center sm:inset-x-auto sm:right-5 sm:top-20 sm:justify-end"
    >
      <div
        className={`pointer-events-auto flex w-full max-w-[380px] items-start gap-3 rounded-2xl border p-3.5 backdrop-blur-xl shadow-[0_18px_48px_rgba(6,4,16,0.8)] ${
          isWarning
            ? 'border-amber-400/45 bg-[#1B102E]/94 text-[#F5F0FF]'
            : 'border-[#C4A7FF]/35 bg-[#140D2A]/94 text-[#F5F0FF]'
        }`}
      >
        <div
          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${
            isWarning
              ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
              : 'border-[#F5A8D5]/35 bg-[#8B5CF6]/20 text-[#F5A8D5]'
          }`}
        >
          {isWarning ? (
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Bell className="h-4 w-4" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-xs sm:text-sm font-semibold text-[#F5F0FF] leading-snug">
              {activeToast.title}
            </p>
            <button
              type="button"
              onClick={dismissActiveToast}
              aria-label="Fechar notificação"
              className="rounded-lg p-1 text-[#C4A7FF]/70 hover:bg-[#231942] hover:text-white shrink-0"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[#E5DAFF]/85">
            {activeToast.body}
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                markAllNotificationsRead();
                dismissActiveToast();
                onOpenUsage();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C4A7FF]/25 bg-[#8B5CF6]/25 px-2.5 py-1 text-[11px] font-medium text-[#F5F0FF] hover:bg-[#8B5CF6]/40"
            >
              <BarChart3 className="h-3 w-3 text-[#F5A8D5]" aria-hidden="true" />
              <span>Ver consumo</span>
            </button>
            {typeof activeToast.percentage === 'number' && (
              <span className="font-mono-tabular text-[11px] text-[#C4A7FF]/75">
                {activeToast.percentage}% do limite
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
