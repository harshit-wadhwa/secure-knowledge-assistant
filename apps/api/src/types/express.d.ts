import type { AuthContext } from '../modules/auth/authContext.js';

declare global {
  namespace Express {
    interface Locals {
      requestId: string;
      auth?: AuthContext;
    }
  }
}

export {};