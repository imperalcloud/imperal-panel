import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * cn, concatenate + dedupe class names.
 * Combines clsx (conditional construction) with tailwind-merge (deterministic
 * deduplication respecting Tailwind's specificity rules).
 */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
