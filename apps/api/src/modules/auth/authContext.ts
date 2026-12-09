export type AuthContext = {
  requestId: string;
  principal: { type: 'api_key' | 'jwt' | 'test'; id: string };
  teamId: string;
  teamSlug: string;
  role?: 'member' | 'admin';
};