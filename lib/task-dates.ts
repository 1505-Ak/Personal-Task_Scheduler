import { isValid, parseISO, startOfDay } from 'date-fns';

export function parseTaskDueDate(value: string | null): Date | null {
  if (!value) return null;

  // Preserve the calendar date shown in the task form, including older ISO timestamps.
  const date = parseISO(value.split('T')[0]);
  return isValid(date) ? date : null;
}

export function isPastDue(date: Date | null, now = new Date()): boolean {
  return date !== null && date < startOfDay(now);
}
