import axios from 'axios';
import httpStatus from 'http-status';
import config from '../../config';
import AppError from '../../errors/AppError';
import { TAuthProviderName } from '../user/user.interface';
import { User } from '../user/user.model';
import { buildJwtPayload, createTokens } from './auth.service';

/*
  Google / GitHub login ("Continue with Google/GitHub").

  Flow (authorization-code flow, secrets never leave the server):
  1. The website asks GET /auth/oauth/:provider/url for the provider's consent
     page and sends the browser there.
  2. The provider sends the browser back to the website's callback route with a
     one-time `code`.
  3. The website posts that code here (POST /auth/oauth/:provider). We swap it
     for an access token with our client secret, read the user's verified email
     and profile, then log the user in — creating or linking the account — and
     return the normal Plant Pals access/refresh tokens.
*/

export const OAUTH_PROVIDERS = ['google', 'github'] as const;

type TProviderProfile = {
  providerId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
};

const providerLabel = (provider: TAuthProviderName) =>
  provider === 'google' ? 'Google' : 'GitHub';

const credentials = (provider: TAuthProviderName) =>
  provider === 'google'
    ? { id: config.google_client_id, secret: config.google_client_secret }
    : { id: config.github_client_id, secret: config.github_client_secret };

const isConfigured = (provider: TAuthProviderName) => {
  const { id, secret } = credentials(provider);
  return Boolean(id && secret);
};

const assertProvider = (provider: string): TAuthProviderName => {
  if (!(OAUTH_PROVIDERS as readonly string[]).includes(provider)) {
    throw new AppError(httpStatus.NOT_FOUND, 'Unknown login provider');
  }
  const name = provider as TAuthProviderName;
  if (!isConfigured(name)) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      `${providerLabel(name)} login isn't set up yet.`,
    );
  }
  return name;
};

// Which buttons the website should show
const getProviders = () => ({
  google: isConfigured('google'),
  github: isConfigured('github'),
});

/*
  The provider sends the user (and the one-time code) back to this URI, so it
  must point at one of OUR websites (FRONTEND_URL), at the expected callback
  path. This stops anyone from using our app to send codes elsewhere.
*/
const allowedOrigins = () =>
  (config.frontend_url ||
    'https://plant-pals-client.vercel.app,http://localhost:3000')
    .split(',')
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter(Boolean);

const assertRedirectUri = (provider: TAuthProviderName, redirectUri: string) => {
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid redirect URI');
  }
  const expectedPath = `/api/auth/oauth/${provider}/callback`;
  if (
    !allowedOrigins().includes(url.origin) ||
    url.pathname !== expectedPath ||
    url.search ||
    url.hash
  ) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Redirect URI is not allowed');
  }
};

// Step 1: the provider's consent page
const getAuthorizationUrl = (
  providerParam: string,
  redirectUri: string,
  state: string,
) => {
  const provider = assertProvider(providerParam);
  assertRedirectUri(provider, redirectUri);
  const { id } = credentials(provider);

  if (provider === 'google') {
    const params = new URLSearchParams({
      client_id: id as string,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  const params = new URLSearchParams({
    client_id: id as string,
    redirect_uri: redirectUri,
    scope: 'read:user user:email',
    state,
    allow_signup: 'true',
  });
  return `https://github.com/login/oauth/authorize?${params}`;
};

// Step 3a: swap the code for the user's profile at the provider
const fetchGoogleProfile = async (
  code: string,
  redirectUri: string,
): Promise<TProviderProfile> => {
  const { id, secret } = credentials('google');
  const tokenRes = await axios.post(
    'https://oauth2.googleapis.com/token',
    new URLSearchParams({
      code,
      client_id: id as string,
      client_secret: secret as string,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
  );
  const accessToken = tokenRes.data?.access_token;
  const { data } = await axios.get(
    'https://openidconnect.googleapis.com/v1/userinfo',
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  return {
    providerId: String(data.sub),
    email: String(data.email || '').toLowerCase(),
    emailVerified: data.email_verified === true,
    name: data.name || data.given_name || String(data.email).split('@')[0],
    picture: data.picture,
  };
};

const fetchGithubProfile = async (
  code: string,
  redirectUri: string,
): Promise<TProviderProfile> => {
  const { id, secret } = credentials('github');
  const tokenRes = await axios.post(
    'https://github.com/login/oauth/access_token',
    {
      client_id: id,
      client_secret: secret,
      code,
      redirect_uri: redirectUri,
    },
    { headers: { Accept: 'application/json' } },
  );
  // GitHub answers 200 with an "error" field when the code is bad
  if (!tokenRes.data?.access_token) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'GitHub login failed. Please try again.',
    );
  }
  const headers = {
    Authorization: `Bearer ${tokenRes.data.access_token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'PlantPals',
  };
  const [{ data: user }, { data: emails }] = await Promise.all([
    axios.get('https://api.github.com/user', { headers }),
    axios.get('https://api.github.com/user/emails', { headers }),
  ]);
  // prefer the primary verified email, then any verified one
  const list = (emails || []) as {
    email: string;
    primary: boolean;
    verified: boolean;
  }[];
  const chosen =
    list.find((e) => e.primary && e.verified) || list.find((e) => e.verified);
  return {
    providerId: String(user.id),
    email: String(chosen?.email || '').toLowerCase(),
    emailVerified: Boolean(chosen),
    name: user.name || user.login,
    picture: user.avatar_url,
  };
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Step 3b: log in, link or create the Plant Pals account
export const loginWithProviderProfile = async (
  provider: TAuthProviderName,
  profile: TProviderProfile,
) => {
  const label = providerLabel(provider);
  if (!profile.email || !profile.emailVerified) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      `Your ${label} account has no verified email address. Please verify it with ${label} or sign up with email instead.`,
    );
  }

  // 1. this provider account was used before
  let user = await User.findOne({
    authProviders: {
      $elemMatch: { provider, providerId: profile.providerId },
    },
  });

  // 2. an existing Plant Pals account with the same (verified) email: link it
  if (!user) {
    user = await User.findOne({
      email: { $regex: `^${escapeRegex(profile.email)}$`, $options: 'i' },
    }).select('+authProviders');
    if (user) {
      // never attach a second account of the same provider
      const alreadyLinked = user.authProviders?.some(
        (p) => p.provider === provider,
      );
      if (alreadyLinked) {
        throw new AppError(
          httpStatus.CONFLICT,
          `This email is already linked to a different ${label} account.`,
        );
      }
      user.authProviders = [
        ...(user.authProviders || []),
        { provider, providerId: profile.providerId },
      ];
      if (!user.profilePicture && profile.picture) {
        user.profilePicture = profile.picture;
      }
      await user.save();
    }
  }

  // 3. brand-new member
  if (!user) {
    user = await User.create({
      name: profile.name,
      email: profile.email,
      role: 'USER',
      profilePicture: profile.picture || '',
      authProviders: [{ provider, providerId: profile.providerId }],
    });
  }

  return createTokens(buildJwtPayload(user));
};

const loginWithCode = async (
  providerParam: string,
  code: string,
  redirectUri: string,
) => {
  const provider = assertProvider(providerParam);
  assertRedirectUri(provider, redirectUri);

  let profile: TProviderProfile;
  try {
    profile =
      provider === 'google'
        ? await fetchGoogleProfile(code, redirectUri)
        : await fetchGithubProfile(code, redirectUri);
  } catch (error) {
    if (error instanceof AppError) throw error;
    // expired/used code, wrong secret, provider down…
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      `${providerLabel(provider)} login failed or expired. Please try again.`,
    );
  }

  return loginWithProviderProfile(provider, profile);
};

export const OAuthService = {
  getProviders,
  getAuthorizationUrl,
  loginWithCode,
};
