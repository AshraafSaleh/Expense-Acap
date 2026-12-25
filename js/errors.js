/** An error whose message is written for the person using the app. */
export class UserError extends Error {
  constructor(message, field = null) {
    super(message);
    this.name = 'UserError';
    this.field = field;
  }
}

const STORAGE_MESSAGES = {
  QuotaExceededError: 'Your phone is out of storage. Free some space, then try again.',
  InvalidStateError: 'The app was updated in another tab. Close it and open it again.',
};

export function messageFor(error) {
  if (error instanceof UserError) return error.message;
  return STORAGE_MESSAGES[error?.name] ?? 'That was not saved. Close the app, open it again and retry.';
}
