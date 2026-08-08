import { ReactNode } from 'react';
import { classNames } from '../../utils/helpers';

interface ButtonProps {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'icon' | 'icon-lg';
  className?: string;
  disabled?: boolean;
  title?: string;
}

export default function Button({
  children,
  onClick,
  variant = 'primary',
  className,
  disabled,
  title,
}: ButtonProps) {
  return (
    <button
      className={classNames(`btn btn-${variant}`, className)}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}