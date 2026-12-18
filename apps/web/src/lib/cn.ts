import { clsx, type ClassValue } from "clsx";

/** Joins class names, skipping empty and false values. */
export function cn(...classes: ClassValue[]): string {
  return clsx(classes);
}
