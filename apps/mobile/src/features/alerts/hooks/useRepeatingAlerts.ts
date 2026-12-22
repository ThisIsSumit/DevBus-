import type { RepeatingAlert } from '@devbus/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { alertsService } from '../api';

export const REPEATING_KEY = ['repeatingAlerts'];
const KEY = REPEATING_KEY;
const NONE: RepeatingAlert[] = [];

export function useRepeatingAlerts() {
  const client = useQueryClient();
  const { data = NONE, isSuccess } = useQuery({
    queryKey: KEY,
    queryFn: () => alertsService.getRepeatingAlerts(),
  });

  const { mutate } = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      alertsService.setRepeatingAlertEnabled(id, enabled),
    // The switch moves at once; if saving fails, the refetch moves it back.
    onMutate: ({ id, enabled }) => {
      client.setQueryData<RepeatingAlert[]>(KEY, (alerts) =>
        alerts?.map((alert) => (alert.id === id ? { ...alert, enabled } : alert)),
      );
    },
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });

  return {
    alerts: data,
    loaded: isSuccess,
    setEnabled: (id: string, enabled: boolean) => mutate({ id, enabled }),
  };
}
