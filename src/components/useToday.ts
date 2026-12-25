import { useEffect, useState } from 'react';
import { todayIso } from '../domain/dates';

/** Today's date. Pondo can stay open overnight, so it is read again when someone comes back to it. */
export function useToday(): string {
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const refresh = () => setToday(todayIso());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return today;
}
