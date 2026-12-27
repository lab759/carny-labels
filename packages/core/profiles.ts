// Design pixels are landscape/portrait as seen in the editor. Stock dimensions
// are across the head × along the feed, including the non-printable margins.
export const profiles = {
  P21: {
    width: 284,
    height: 96,
    stockWidth: 14,
    stockLength: 40,
    gap: 5,
    mirror: 1,
    direction: 1,
    mode: 1,
  },
  PM220: {
    width: 240,
    height: 320,
    stockWidth: 40,
    stockLength: 30,
    gap: 6,
    mirror: 0,
    direction: 1,
    mode: 1,
  },
} as const;
export type Device = keyof typeof profiles;
