// Augment Express's Request with anything middleware attaches per request.
// Nothing is attached yet — auth/session middleware will add fields here.

declare global {
  namespace Express {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface Request {}
  }
}

export {};
