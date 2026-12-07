import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'soft' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] border border-transparent',
  secondary: 'bg-[#F3F4F6] text-[#1F2937] hover:bg-[#E5E7EB] border border-[#E5E7EB]',
  outline: 'bg-white text-[#1F2937] hover:bg-[#F9FAFB] border border-[#E5E7EB]',
  soft: 'bg-[#EFF6FF] text-[#2563EB] hover:bg-[#DBEAFE] border border-[#BFDBFE]',
  danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] border border-transparent',
  ghost: 'bg-transparent text-[#6B7280] hover:text-[#1F2937] hover:bg-[#F3F4F6] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs font-medium rounded-md',
  md: 'h-10 px-4 text-sm font-medium rounded-md',
  lg: 'h-11 px-5 text-sm font-semibold rounded-md',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : null}
      {children}
    </button>
  );
}

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
}

export function IconButton({
  label,
  active = false,
  className = '',
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-md border transition-colors cursor-pointer ${
        active
          ? 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]'
          : 'bg-white text-[#1F2937] border-[#E5E7EB] hover:bg-[#F3F4F6]'
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
