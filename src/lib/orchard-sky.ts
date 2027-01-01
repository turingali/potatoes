export function orchardPhase(now: Date): 'morning' | 'day' | 'evening' | 'night' {
  const hour = now.getHours();
  if (hour < 5 || hour >= 20) return 'night';
  if (hour < 10) return 'morning';
  if (hour < 17) return 'day';
  return 'evening';
}
