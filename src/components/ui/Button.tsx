import type { ButtonHTMLAttributes, ReactNode } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-[#8B5CF6] to-[#7C3AED] hover:from-[#966BF8] hover:to-[#8546F3] active:from-[#7C3AED] active:to-[#6D28D9] text-white border border-violet-500/40 dark:border-white/[0.14] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_1px_2px_rgba(124,58,237,0.32)] hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.28),0_6px_16px_-4px_rgba(139,92,246,0.45)]',
  secondary:
    'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] text-slate-900 border border-slate-200/90 hover:border-slate-300 dark:bg-white/[0.055] dark:hover:bg-white/[0.095] dark:text-[#F8FAFC] dark:border-white/[0.09] dark:hover:border-white/[0.16] dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.045)]',
  outline:
    'bg-transparent hover:bg-slate-100/80 text-slate-700 hover:text-slate-900 border border-slate-300/90 hover:border-slate-400 dark:hover:bg-white/[0.045] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:border-white/[0.11] dark:hover:border-white/[0.22]',
  ghost:
    'bg-transparent hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-transparent dark:hover:bg-white/[0.055] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]',
  danger:
    'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-[#F87171]/12 dark:hover:bg-[#F87171]/20 dark:text-[#FCA5A5] dark:border-[#F87171]/25',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] sm:min-h-[34px] px-3 py-1.5 text-xs gap-1.5 rounded-lg',
  md: 'min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm gap-2 rounded-xl',
  lg: 'min-h-[46px] px-5 py-2.5 text-sm gap-2 rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] duration-150 hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-offset-[#0B1020] disabled:opacity-50 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {leftIcon}
      {children}
      {rightIcon}
    </button>
  );
}
