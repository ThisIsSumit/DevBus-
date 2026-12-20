import { AuthError } from './api';

export function errorMessage(error: unknown) {
  if (error instanceof AuthError) {
    if (error.reason === 'wrongCode') return 'That code isn’t right. Try again.';
    if (error.reason === 'tooManyTries')
      return 'Too many tries. Wait a few minutes, then try again.';
  }
  return 'Couldn’t connect. Check your network and try again.';
}
