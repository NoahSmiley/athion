/** Tries one address gets at choosing a first password, and at asking whose a token is. */
export const firstPasswordLimit = { tries: 10, windowMs: 10 * 60 * 1000 } as const;

export const FIRST_PASSWORD_REFUSALS = {
  invalid: {
    status: 410,
    body: { error: "This link no longer works. Sign in with your password, or ask for a new code.", reason: "invalid" },
  },
  has_password: {
    status: 409,
    body: { error: "You've already chosen a password. Sign in with it.", reason: "has_password" },
  },
} as const;
