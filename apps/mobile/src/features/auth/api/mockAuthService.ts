import { AuthError, type AuthService } from './authService';

const CODE = '123456';
const DELAY = 600;

/** Development only: sends nothing, and accepts 123456 for every number. */
export const mockAuthService: AuthService = {
  async sendCode() {
    await wait(DELAY);
  },
  async verifyCode(_phone, code) {
    await wait(DELAY);
    if (code !== CODE) throw new AuthError('wrongCode');
    return { accessToken: 'mock-access-token', refreshToken: 'mock-refresh-token' };
  },
};

function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}
