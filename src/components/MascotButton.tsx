import { Bot } from 'lucide-react';

interface MascotButtonProps {
  onClick: () => void;
  size?: number;
}

export function MascotButton({ onClick, size = 58 }: MascotButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="باز کردن دستیار هوشمند"
      title="دستیار هوشمند"
      className="inline-flex items-center justify-center rounded-full border border-emerald-400/40 bg-slate-950 text-emerald-300 shadow-lg shadow-black/20 transition-[transform,background-color,border-color] duration-200 hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 active:translate-y-0"
      style={{ width: size, height: size }}
    >
      <Bot size={Math.round(size * 0.48)} strokeWidth={1.8} aria-hidden="true" />
    </button>
  );
}
