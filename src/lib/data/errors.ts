export type AppErrorCode =
  | 'invalid_credentials'
  | 'email_unverified'
  | 'email_in_use'
  | 'weak_password'
  | 'rate_limited'
  | 'network'
  | 'invalid_input'
  | 'not_found'
  | 'demo_mode'
  | 'unknown';

/** Error with a stable code the UI can branch on (e.g. resend verification). */
export class AppError extends Error {
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

interface SupabaseLikeError {
  code?: string | null;
  message?: string | null;
  status?: number;
  name?: string;
}

/** Translate raw Supabase / network failures into friendly messages. */
export function mapAuthError(error: SupabaseLikeError | null | undefined): AppError {
  const code = (error?.code ?? '').toLowerCase();
  const message = (error?.message ?? '').toLowerCase();
  const status = error?.status ?? 0;

  if (
    code === 'invalid_credentials' ||
    message.includes('invalid login credentials')
  ) {
    return new AppError(
      'invalid_credentials',
      'That email or password doesn’t look right. Please try again.',
    );
  }

  if (code === 'email_not_confirmed' || message.includes('email not confirmed')) {
    return new AppError(
      'email_unverified',
      'Please verify your email first. We can send you a fresh link.',
    );
  }

  if (
    code === 'user_already_exists' ||
    code === 'email_exists' ||
    message.includes('already registered') ||
    message.includes('already been registered')
  ) {
    return new AppError(
      'email_in_use',
      'An account with this email already exists. Try signing in instead.',
    );
  }

  if (
    code === 'weak_password' ||
    message.includes('password should be') ||
    message.includes('password is too short') ||
    message.includes('weak password')
  ) {
    return new AppError(
      'weak_password',
      'Please choose a stronger password with at least 8 characters.',
    );
  }

  if (
    code.startsWith('over_') ||
    message.includes('rate limit') ||
    message.includes('too many requests') ||
    status === 429
  ) {
    return new AppError(
      'rate_limited',
      'Too many attempts right now. Please wait a minute and try again.',
    );
  }

  if (
    code === 'email_address_invalid' ||
    message.includes('unable to validate email') ||
    message.includes('invalid email')
  ) {
    return new AppError('invalid_input', 'That email address doesn’t look valid.');
  }

  if (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('load failed') ||
    message.includes('network request failed')
  ) {
    return new AppError(
      'network',
      'We couldn’t reach the server. Check your connection and try again.',
    );
  }

  if (status >= 500) {
    return new AppError('unknown', 'The server is having a moment. Please try again shortly.');
  }

  return new AppError(
    'unknown',
    'Something went wrong. Please try again in a moment.',
  );
}
