import { useEffect, useState } from 'react';

import { sharingService, type SharingStatus } from '../api';

export function useSharingStatus() {
  const [status, setStatus] = useState<SharingStatus>();
  useEffect(() => sharingService.watch(setStatus), []);
  return status;
}
