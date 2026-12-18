import type { Category } from './types';

/**
 * Every `categories/*.category.ts` is a category: add a ticket's file there and nothing else. Vite resolves the
 * glob at build time (and vitest the same way), so the registry is a list nobody edits.
 */
const modules = import.meta.glob<{ category: Category }>('./categories/*.category.ts', { eager: true });

export const CATEGORIES: readonly Category[] = Object.values(modules)
  .map((m) => m.category)
  .sort((a, b) => a.order - b.order);
