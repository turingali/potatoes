/** One look through the gallery. */
export type Look = {
  /** When the server first answered. */
  started: number;
  /** Everything found was checked. */
  done?: boolean;
  refused?: boolean;
};

/** A look can be finished, or get more photos, this long. The server allows the same. */
const OPEN_MS = 3 * 24 * 60 * 60_000;

/** Months are in UTC, like the server's. */
const monthOf = (time: number) => new Date(time).toISOString().slice(0, 7);

export const isOpen = (look: Look | undefined, now: number) => !!look && now - look.started < OPEN_MS;

/** Whether the person can look for food now: once a month, or to finish a look. `more` adds photos to one that's done. */
export function canLook(look: Look | undefined, now: number, more = false): boolean {
  if (!look || monthOf(look.started) !== monthOf(now)) return true;
  return !look.refused && isOpen(look, now) && (!look.done || more);
}

/** When the next month starts. */
export function nextLook(now: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}
