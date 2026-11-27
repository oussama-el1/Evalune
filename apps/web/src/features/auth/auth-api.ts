import type {
  ConfirmEmailRequest,
  CurrentUser,
  ForgotPasswordRequest,
  LoginRequest,
  OAuthConfirmRequest,
  OnboardingRequest,
  RegisterRequest,
  ResendVerificationRequest,
  ResetPasswordRequest,
} from '@evalune/contracts'
import { api } from '@/lib/api'

export const authApi = {
  /** 200 CurrentUser + cookie · 401 INVALID_CREDENTIALS · 403 ACCOUNT_SUSPENDED / EMAIL_NOT_VERIFIED · 429 */
  login: (body: LoginRequest) => api<CurrentUser>('/auth/login', { method: 'POST', body }),

  /** Always 202: the email says what happens next. 422 for invalid fields. */
  register: (body: RegisterRequest) => api('/auth/register', { method: 'POST', body }),

  /** 200 CurrentUser + cookie (signed in) · 409 TOKEN_INVALID */
  confirmEmail: (body: ConfirmEmailRequest) => api<CurrentUser>('/auth/email-verification/confirm', { method: 'POST', body }),

  /** Always 202. */
  resendVerification: (body: ResendVerificationRequest) => api('/auth/email-verification/request', { method: 'POST', body }),

  /** Always 202. */
  forgotPassword: (body: ForgotPasswordRequest) => api('/auth/password/forgot', { method: 'POST', body }),

  /** 204 (every session signed out) · 409 TOKEN_INVALID · 422 */
  resetPassword: (body: ResetPasswordRequest) => api('/auth/password/reset', { method: 'POST', body }),

  /** 200 CurrentUser + cookie · 401 INVALID_CREDENTIALS · 403 ACCOUNT_SUSPENDED · 409 OAUTH_CONFIRM_EXPIRED · 429 */
  confirmOAuth: (body: OAuthConfirmRequest) => api<CurrentUser>('/auth/oauth/confirm', { method: 'POST', body }),

  /** 200 CurrentUser · 409 ALREADY_ONBOARDED */
  chooseRole: (body: OnboardingRequest) => api<CurrentUser>('/auth/onboarding', { method: 'POST', body }),
}
