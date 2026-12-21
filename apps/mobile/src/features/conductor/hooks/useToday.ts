import { useQuery } from '@tanstack/react-query';

import { conductorService } from '../api';

/** Buses start and end all day, also those of other conductors. */
const EVERY_MS = 60_000;

export function useToday(routeId: string) {
  return useQuery({
    queryKey: ['conductorToday', routeId],
    queryFn: () => conductorService.getToday(routeId),
    refetchInterval: EVERY_MS,
  });
}
