import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../utils/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'md' | 'lg';

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: ReactNode;
}

type ActionButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: undefined;
  };

interface LinkButtonProps extends BaseProps {
  to: string;
  onClick?: () => void;
}

export type ButtonProps = ActionButtonProps | LinkButtonProps;

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-indigo-500 via-blue-500 to-indigo-500 text-white shadow-lg shadow-indigo-500/25 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-blue-400',
  secondary:
    'border border-slate-700/80 bg-slate-900/70 text-slate-100 hover:border-indigo-400/50 hover:bg-slate-800/80 focus-visible:ring-2 focus-visible:ring-indigo-400',
  ghost:
    'text-slate-300 hover:bg-slate-800/60 hover:text-white focus-visible:ring-2 focus-visible:ring-indigo-400',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: 'px-4 py-2 text-sm',
  lg: 'px-6 py-3 text-sm sm:text-base',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...rest
}: ButtonProps) {
  const classes = cn(
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 focus:outline-none cursor-pointer',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className
  );

  if ('to' in rest && typeof rest.to === 'string') {
    return (
      <Link to={rest.to} onClick={rest.onClick} className={classes}>
        {children}
      </Link>
    );
  }

  const buttonProps = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={buttonProps.type ?? 'button'} className={classes} {...buttonProps}>
      {children}
    </button>
  );
}
