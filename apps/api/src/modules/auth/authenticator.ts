import type { IncomingHttpHeaders } from 'node:http';
import type { AuthContext } from './authContext.js';

export interface Authenticator {
  readonly name: string;
  canHandle(headers: IncomingHttpHeaders): boolean;
  authenticate(headers: IncomingHttpHeaders, requestId: string): Promise<AuthContext | null>;
}