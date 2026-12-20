import { createMMKV } from 'react-native-mmkv';

/** Small settings only. It is not encrypted: never put tokens or phone numbers here. */
export const storage = createMMKV({ id: 'app' });

/** Answers of the API that can be asked for again. Not encrypted either. */
export const cache = createMMKV({ id: 'cache' });
