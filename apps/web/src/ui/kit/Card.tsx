import type { ComponentPropsWithRef } from 'react';
import styles from './Card.module.css';

type CardProps = ComponentPropsWithRef<'article'> & { highlight?: 'accent' | 'gold' };

export function Card({ highlight, className = '', ...props }: CardProps) {
  return (
    <article
      {...props}
      className={`${styles.card} ${highlight ? styles[highlight] : ''} ${className}`}
    />
  );
}
