import jwt, { JwtPayload } from 'jsonwebtoken';
import config from '../config';
import { TUserRoles } from '../modules/user/user.interface';

// Add the typs of the data which is stored inside of the token
export interface TJwtPayload {
  _id: string;
  name: string;
  email: string;
  role: TUserRoles;
  profilePicture: string;
}

const createJwtToken = (
  payload: TJwtPayload,
  secretCode: string,
  expiresIn: string,
) => {
  return jwt.sign(payload, secretCode, { expiresIn });
};

const createJwtAccessToken = (
  payload: TJwtPayload,
  expiresIn = config.jwt_access_expires_in,
) => {
  return jwt.sign(payload, config.jwt_access_secret as string, {
    expiresIn,
  });
};

const createJwtRefreshToken = (payload: TJwtPayload) => {
  return jwt.sign(payload, config.jwt_refresh_secret as string, {
    expiresIn: config.jwt_refresh_expires_in,
  });
};

const verifyAccessToken = (token: string) => {
  return jwt.verify(
    token,
    config.jwt_access_secret as string,
  ) as JwtPayload & TJwtPayload;
};

const verifyRefrestToken = (token: string) => {
  return jwt.verify(
    token,
    config.jwt_refresh_secret as string,
  ) as JwtPayload & TJwtPayload;
};

// true when the token was issued before the user's last password change.
// `iat` is whole seconds, so compare against whole seconds too; otherwise a
// token issued in the same second as the change would count as "old".
const isJwtIssueBeforePasswordChange = function (
  jwtIssuedTime: number | undefined,
  passwordChangedDate: Date | undefined,
) {
  if (!jwtIssuedTime || !passwordChangedDate) return false;
  const passwordChangedTime = Math.floor(
    new Date(passwordChangedDate).getTime() / 1000,
  );
  return jwtIssuedTime < passwordChangedTime;
};

export const PASSWORD_CHANGED_MESSAGE =
  'Your password was changed. Please log in again.';

export const jwtHelper = {
  createJwtToken,
  createJwtAccessToken,
  createJwtRefreshToken,
  verifyAccessToken,
  verifyRefrestToken,
  isJwtIssueBeforePasswordChange,
};
