import { HttpError } from '../../src/server/errors.ts';

export interface MockProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: 'customer' | 'admin';
}

// Stand-in for src/server/auth.ts that maps `Authorization: Bearer <token>` to fixed profiles.
export function createTokenAuthMock(
  profilesByToken: Record<string, MockProfile>,
  options: { resolveOptionalAuth?: boolean } = {}
) {
  const lookup = (request: Request): MockProfile | null => {
    const header = request.headers.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    return profilesByToken[token] ?? null;
  };

  const requireAuth = async (request: Request): Promise<MockProfile> => {
    const profile = lookup(request);
    if (!profile) throw new HttpError('Authentication required.', 401);
    return profile;
  };

  return {
    getOptionalProfile: async (request: Request) => (options.resolveOptionalAuth ? lookup(request) : null),
    requireAuth,
    requireAdmin: async (request: Request): Promise<MockProfile> => {
      const profile = await requireAuth(request);
      if (profile.role !== 'admin') throw new HttpError('Administrator privileges required.', 403);
      return profile;
    },
  };
}
