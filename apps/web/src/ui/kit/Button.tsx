import type { ComponentPropsWithRef, ReactNode } from 'react';
import styles from './Button.module.css';

type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
};

export function Button({
  variant = 'secondary',
  size = 'md',
  type = 'button',
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      className={`${styles.button} ${styles[variant]} ${styles[size]} ${className}`}
    />
  );
}

type IconButtonProps = Omit<ButtonProps, 'children' | 'aria-label' | 'title'> & {
  label: string;
  children: ReactNode;
};

export function IconButton({ label, className = '', ...props }: IconButtonProps) {
  return (
    <Button
      size="sm"
      {...props}
      aria-label={label}
      title={label}
      className={`${styles.iconOnly} ${className}`}
    />
  );
}
