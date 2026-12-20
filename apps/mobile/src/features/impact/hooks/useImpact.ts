import { useQuery } from '@tanstack/react-query';

import { impactService } from '../api';

export const IMPACT_KEY = ['impact'];

export function useImpact() {
  return useQuery({ queryKey: IMPACT_KEY, queryFn: () => impactService.getImpact() });
}
