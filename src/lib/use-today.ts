import { startOfToday, startOfTomorrow } from 'date-fns';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** Today's date, checked again at midnight and each time the app comes back to the front. */
export function useToday() {
  const [today, setToday] = useState(startOfToday);
  useEffect(() => {
    const check = () => setToday((current) => (current.getTime() === startOfToday().getTime() ? current : startOfToday()));
    const midnight = setTimeout(check, startOfTomorrow().getTime() - Date.now() + 1000);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') check();
    });
    return () => {
      clearTimeout(midnight);
      subscription.remove();
    };
  }, [today]);
  return today;
}
