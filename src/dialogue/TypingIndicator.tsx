interface TypingIndicatorProps {
  label?: string;
  compact?: boolean;
}

export function TypingIndicator({
  label = 'Mina está pensando...',
  compact = false,
}: TypingIndicatorProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`mina-bubble-in inline-flex items-center gap-2.5 rounded-2xl rounded-tl-sm border border-[#C4A7FF]/22 bg-[#1B1338]/84 text-[#E5DAFF] backdrop-blur-xl ${
        compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2.5 text-xs sm:text-sm'
      }`}
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span
          className="mina-typing-dot h-1.5 w-1.5 rounded-full bg-[#F5A8D5]"
          style={{ animationDelay: '0ms' }}
        />
        <span
          className="mina-typing-dot h-1.5 w-1.5 rounded-full bg-[#C4A7FF]"
          style={{ animationDelay: '180ms' }}
        />
        <span
          className="mina-typing-dot h-1.5 w-1.5 rounded-full bg-[#F5A8D5]"
          style={{ animationDelay: '360ms' }}
        />
      </span>
      <span>{label}</span>
    </div>
  );
}
