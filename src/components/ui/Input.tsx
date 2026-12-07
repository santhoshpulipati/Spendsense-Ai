import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';

interface FormFieldProps {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

export function FormField({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: FormFieldProps) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-slate-700 dark:text-[#CBD5E1] mb-1.5"
      >
        {label}
        {required && (
          <span className="text-rose-500 dark:text-rose-400 ml-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={`${htmlFor}-error`}
          className="mt-1.5 text-xs text-rose-600 dark:text-rose-400 leading-snug"
          role="alert"
        >
          {error}
        </p>
      ) : hint ? (
        <p
          id={`${htmlFor}-hint`}
          className="mt-1.5 text-xs text-slate-500 dark:text-[#7C8BA1] leading-snug"
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const BASE_FIELD_CLASS =
  'w-full min-h-[42px] px-3.5 py-2.5 rounded-xl bg-slate-50/80 dark:bg-[#0B1020] border text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-[#5D6B82] transition-[border-color,box-shadow,background-color] duration-150 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed';

const NORMAL_BORDER_CLASS =
  'border-slate-300/90 dark:border-white/[0.1] hover:border-slate-400 dark:hover:border-white/[0.18] focus:bg-white dark:focus:bg-[#111827] focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/20';

const ERROR_BORDER_CLASS =
  'border-rose-500 dark:border-rose-400 focus:border-rose-500 dark:focus:border-rose-400 focus:ring-2 focus:ring-rose-500/20';

interface FieldValidationProps {
  hasError?: boolean;
}

export function TextInput({
  className = '',
  hasError = false,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & FieldValidationProps) {
  return (
    <input
      aria-invalid={hasError || undefined}
      className={`${BASE_FIELD_CLASS} ${hasError ? ERROR_BORDER_CLASS : NORMAL_BORDER_CLASS} ${className}`}
      {...props}
    />
  );
}

export function SelectInput({
  className = '',
  hasError = false,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & FieldValidationProps) {
  return (
    <select
      aria-invalid={hasError || undefined}
      className={`${BASE_FIELD_CLASS} ${hasError ? ERROR_BORDER_CLASS : NORMAL_BORDER_CLASS} ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function TextAreaInput({
  className = '',
  hasError = false,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldValidationProps) {
  return (
    <textarea
      aria-invalid={hasError || undefined}
      className={`${BASE_FIELD_CLASS} ${hasError ? ERROR_BORDER_CLASS : NORMAL_BORDER_CLASS} resize-none ${className}`}
      {...props}
    />
  );
}
