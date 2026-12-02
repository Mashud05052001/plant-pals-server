import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { jwtHelper, PASSWORD_CHANGED_MESSAGE } from '../utils/jwtToken';
import catchAsync from '../utils/catchAsync';
import { TUserRoles } from '../modules/user/user.interface';
import { User } from '../modules/user/user.model';
import { expireVerificationIfNeeded } from '../utils/verification';

/* AUTH Middleware
1. Check token existancy
2. Extract decoded data from the token. Verify the token
3. Check provided rules is matched or not with the decoded data role
4. From decoded data check user is exist or not
5. Matched the userData role is matched or not with the decoded data role
*/

const auth = (userWithPassword: boolean, ...requiredRoles: TUserRoles[]) => {
  return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
    const token = (req?.headers?.authorization as string)?.split(' ')[1];
    if (!token) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Token is missing!');
    }
    const decoded = jwtHelper.verifyAccessToken(token);

    if (requiredRoles && !requiredRoles.includes(decoded?.role)) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'You are not authorized');
    }

    // DO user related work here
    const user = await User.findUser(decoded?.email, userWithPassword);
    if (!user) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'User not found!');
    }
    if (decoded.role !== user.role) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        'Authorization Failed due to invalid token',
      );
    }
    // tokens issued before a password change are no longer valid
    if (
      jwtHelper.isJwtIssueBeforePasswordChange(
        decoded.iat,
        user.changePasswordAt,
      )
    ) {
      throw new AppError(httpStatus.UNAUTHORIZED, PASSWORD_CHANGED_MESSAGE);
    }
    // switch off the verified badge once the paid month has ended
    await expireVerificationIfNeeded(user);

    req.user = decoded;
    req.dbUser = user;
    next();
  });
};

/*
  For public routes: if a valid token is sent, attach the user (req.dbUser) so
  the route can personalise the response (e.g. show premium posts to verified
  members). Without a token - or with an invalid/expired one - the request
  simply continues as an anonymous visitor.
*/
export const optionalAuth = catchAsync(
  async (req: Request, _res: Response, next: NextFunction) => {
    const token = (req?.headers?.authorization as string)?.split(' ')[1];
    if (!token) return next();
    try {
      const decoded = jwtHelper.verifyAccessToken(token);
      const user = await User.findUser(decoded?.email, false);
      if (
        user &&
        decoded.role === user.role &&
        !jwtHelper.isJwtIssueBeforePasswordChange(
          decoded.iat,
          user.changePasswordAt,
        )
      ) {
        await expireVerificationIfNeeded(user);
        req.user = decoded;
        req.dbUser = user;
      }
    } catch {
      // invalid token -> treat as anonymous visitor
    }
    next();
  },
);

export default auth;
