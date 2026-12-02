import { User } from '../modules/user/user.model';

type TVerifiable = {
  _id?: unknown;
  role?: string;
  isVerified?: boolean;
  verifiedValidity?: Date | string | null;
};

// Verified = paid badge that has not run out yet.
// Accounts with no end date (e.g. the seeded admin) never expire.
export const isVerificationActive = (user?: TVerifiable | null) =>
  !!user?.isVerified &&
  (!user.verifiedValidity ||
    new Date(user.verifiedValidity).getTime() > Date.now());

// Premium content is for active verified members and admins
export const canSeePremium = (user?: TVerifiable | null) =>
  !!user && (user.role === 'ADMIN' || isVerificationActive(user));

/*
  "$5 per month": once verifiedValidity has passed, switch the badge off.
  Called whenever we load the logged-in user, so it stays correct without a
  scheduled job. Mutates the passed document so the current request sees it.
*/
export const expireVerificationIfNeeded = async <T extends TVerifiable>(
  user: T | null,
): Promise<T | null> => {
  if (user?.isVerified && user.verifiedValidity && !isVerificationActive(user)) {
    await User.updateOne({ _id: user._id }, { $set: { isVerified: false } });
    user.isVerified = false;
  }
  return user;
};

// New end date when someone pays: one month after today, or after their
// current end date if they renew before it runs out.
export const nextVerificationEnd = (current?: Date | string | null) => {
  const start =
    current && new Date(current).getTime() > Date.now()
      ? new Date(current)
      : new Date();
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  return end;
};
