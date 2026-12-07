import { FirebaseError } from 'firebase/app';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface PasswordRequirementCheck {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  passedCount: number;
  isValid: boolean;
}

export function validateEmailAddress(email: string): string | null {
  const trimmed = email.trim();
  if (!trimmed) {
    return 'Please enter your email address.';
  }
  if (trimmed.length > 160 || !EMAIL_REGEX.test(trimmed)) {
    return 'Enter a valid email address (for example, name@example.com).';
  }
  return null;
}

export function validateFullName(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) {
    return 'Please enter your full name.';
  }
  if (trimmed.length < 2) {
    return 'Name should be at least 2 characters long.';
  }
  if (trimmed.length > 80) {
    return 'Name must be 80 characters or fewer.';
  }
  return null;
}

export function evaluatePasswordStrength(password: string): PasswordRequirementCheck {
  const minLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const passedCount = [minLength, hasUppercase, hasLowercase, hasNumber].filter(Boolean).length;
  return {
    minLength,
    hasUppercase,
    hasLowercase,
    hasNumber,
    passedCount,
    isValid: minLength && hasUppercase && hasLowercase && hasNumber,
  };
}

export function validateNewPassword(password: string): string | null {
  if (!password) {
    return 'Please create a password.';
  }
  const check = evaluatePasswordStrength(password);
  if (!check.minLength) {
    return 'Password must be at least 8 characters long.';
  }
  if (!check.hasUppercase || !check.hasLowercase || !check.hasNumber) {
    return 'Include at least one uppercase letter, one lowercase letter, and one number.';
  }
  return null;
}

export function validateLoginPassword(password: string): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string
): string | null {
  if (!confirmPassword) {
    return 'Please confirm your password.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match. Please re-enter carefully.';
  }
  return null;
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Incorrect email or password. Please check your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email already exists. Try signing in or resetting your password.';
      case 'auth/invalid-email':
        return 'That email address format looks invalid. Please double-check and try again.';
      case 'auth/weak-password':
        return 'Please choose a stronger password with at least 8 characters, mixed case, and a number.';
      case 'auth/too-many-requests':
        return 'Too many unsuccessful attempts. Please wait a few minutes before trying again.';
      case 'auth/user-disabled':
        return 'This account has been disabled. Contact support if you believe this is an error.';
      case 'auth/operation-not-allowed':
        return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it there or sign in with Google.';
      case 'auth/popup-blocked':
        return 'Your browser blocked the Google sign-in window. Please allow popups for this site and retry.';
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
        return 'Google sign-in was cancelled before completion.';
      case 'auth/account-exists-with-different-credential':
        return 'An account already exists with this email using a different sign-in method. Sign in with your original provider.';
      case 'auth/expired-action-code':
        return 'This password reset link has expired. Request a fresh reset link below.';
      case 'auth/invalid-action-code':
        return 'This password reset link is invalid or has already been used. Request a new link.';
      case 'auth/requires-recent-login':
        return 'For your security, please verify your identity again before deleting your account.';
      case 'auth/user-mismatch':
        return 'The account used to re-authenticate does not match your currently signed-in account.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
      default:
        return 'Authentication failed. Please check your details and try again.';
    }
  }

  return 'Something went wrong during authentication. Please try again.';
}
