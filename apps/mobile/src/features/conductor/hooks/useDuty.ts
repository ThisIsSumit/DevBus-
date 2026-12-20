import { useMMKVString } from 'react-native-mmkv';

import { storage } from '@/lib/mmkv';

import { parseDuty, type Duty } from '../duty';

export function useDuty() {
  const [saved, setSaved] = useMMKVString('duty', storage);
  return { duty: parseDuty(saved), setDuty: (duty: Duty) => setSaved(JSON.stringify(duty)) };
}
