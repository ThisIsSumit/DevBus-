import { useLocalSearchParams } from 'expo-router';

import { phoneProblem } from '../phoneNumber';
import { OtpScreen } from './OtpScreen';
import { PhoneScreen } from './PhoneScreen';

/** Asks for the number; with ?phone=… it asks for the code sent to that number. */
export function LoginScreen() {
  const { phone } = useLocalSearchParams<{ phone?: string }>();
  if (typeof phone !== 'string' || phoneProblem(phone)) return <PhoneScreen />;
  return <OtpScreen phone={phone} />;
}
