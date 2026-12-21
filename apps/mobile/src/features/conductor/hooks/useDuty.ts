import { useMMKVString } from 'react-native-mmkv';

import { storage } from '@/lib/mmkv';

import { DUTY_KEY, parseDuty, type Duty } from '../duty';

export function useDuty() {
  const [saved, setSaved] = useMMKVString(DUTY_KEY, storage);
  return { duty: parseDuty(saved), setDuty: (duty: Duty) => setSaved(JSON.stringify(duty)) };
}
