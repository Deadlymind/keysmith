export const LIMITS = {
  password: { min: 4, max: 128 },
  passphrase: { min: 3, max: 12 },
  pin: { min: 3, max: 32 },
  pronounceable: { min: 6, max: 64 },
  bulk: { min: 1, max: 500 },
  bytes: { min: 8, max: 128 },
  token: { min: 16, max: 128 },
} as const;

/** The strength check looks at this many characters. */
export const MAX_ANALYSED_LENGTH = 256;
