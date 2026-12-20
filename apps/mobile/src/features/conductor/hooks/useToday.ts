import { useQuery } from '@tanstack/react-query';

import { conductorService } from '../api';

export function useToday(routeId: string) {
  return useQuery({
    queryKey: ['conductorToday', routeId],
    queryFn: () => conductorService.getToday(routeId),
  });
}
