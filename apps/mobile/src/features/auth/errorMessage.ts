import { AuthError } from './api/authError';

export type ErrorProblem = 'wrongCode' | 'tooManyTries' | 'network';

/** What went wrong, as a key under auth.problem. */
export function errorProblem(error: unknown): ErrorProblem {
  if (error instanceof AuthError && error.reason === 'wrongCode') return 'wrongCode';
  if (error instanceof AuthError && error.reason === 'tooManyTries') return 'tooManyTries';
  return 'network';
}
