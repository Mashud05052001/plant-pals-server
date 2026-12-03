import httpStatus from 'http-status';
import config from '../../config';
import AppError from '../../errors/AppError';
import { bcryptHelper } from '../../utils/bcryptPassword';
import { EmailHelper } from '../../utils/emailSender';
import {
  jwtHelper,
  PASSWORD_CHANGED_MESSAGE,
  TJwtPayload,
} from '../../utils/jwtToken';
import {
  TChangePassword,
  TCheckResetCode,
  TForgetPassword,
  TLoginUser,
  TRegisterUser,
  TResetPassword,
  TUserResponse,
} from '../user/user.interface';
import { User } from '../user/user.model';
import {
  generatePasswordResetEmail,
  generateSendContactEmail,
} from './auth.constant';
import { generateSixDigitCode } from './auth.utils';
import { TSendContactEmail } from './auth.interface';

// Reset-code protection
const RESET_CODE_VALID_MS = 10 * 60 * 1000; // code valid for 10 minutes
const RESET_CODE_MAX_ATTEMPTS = 5; // wrong guesses allowed per code
const RESET_CODE_RESEND_WAIT_MS = 60 * 1000; // 1 new code per minute

export const buildJwtPayload = (user: {
  _id: unknown;
  name: string;
  email: string;
  role: TJwtPayload['role'];
  profilePicture?: string;
}): TJwtPayload => ({
  _id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  profilePicture: user.profilePicture || '',
});

export const createTokens = (payload: TJwtPayload) => ({
  accessToken: jwtHelper.createJwtAccessToken(payload),
  refreshToken: jwtHelper.createJwtRefreshToken(payload),
});

// Checks a reset code. A wrong code counts as an attempt; after too many
// attempts (or after expiry) the code is removed and a new one is required.
const verifyResetCode = async (email: string, code: string) => {
  const user = await User.findOne({ email }).select(
    '+password +resetPasswordCode +resetPasswordAt +resetPasswordAttempts',
  );
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'This email is not found.');
  }
  if (!user.resetPasswordCode || !user.resetPasswordAt) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'Invalid request. Please request a new code.',
    );
  }

  const clearCode = () =>
    User.findByIdAndUpdate(user._id, {
      $unset: {
        resetPasswordCode: 1,
        resetPasswordAt: 1,
        resetPasswordAttempts: 1,
      },
    });

  const expiresAt =
    new Date(user.resetPasswordAt).getTime() + RESET_CODE_VALID_MS;
  if (Date.now() > expiresAt) {
    await clearCode();
    throw new AppError(
      httpStatus.FORBIDDEN,
      'The code has expired. Please request a new one.',
    );
  }

  if (user.resetPasswordCode !== code) {
    const attempts = (user.resetPasswordAttempts || 0) + 1;
    if (attempts >= RESET_CODE_MAX_ATTEMPTS) {
      await clearCode();
      throw new AppError(
        httpStatus.TOO_MANY_REQUESTS,
        'Too many wrong attempts. Please request a new code.',
      );
    }
    await User.findByIdAndUpdate(user._id, {
      resetPasswordAttempts: attempts,
    });
    throw new AppError(
      httpStatus.FORBIDDEN,
      `The code is incorrect. ${RESET_CODE_MAX_ATTEMPTS - attempts} attempt(s) left.`,
    );
  }

  return user;
};

const registerUser = async (payload: TRegisterUser) => {
  const user = await User.findUser(payload.email, false);
  if (user) {
    throw new AppError(
      httpStatus.CONFLICT,
      'This email already have an account in our system. Try to login!',
    );
  }

  // only take the allowed fields; a new account is always a normal user
  const newUser = await User.create({
    name: payload.name,
    email: payload.email,
    password: payload.password,
    role: 'USER',
  });

  return createTokens(buildJwtPayload(newUser));
};

const loginUser = async (payload: TLoginUser) => {
  const user = await User.findUser(payload.email, true);
  if (!user) {
    throw new AppError(
      httpStatus.CONFLICT,
      'This email is not found. Please register first!',
    );
  }

  // accounts created with Google/GitHub have no password yet
  if (!user.password) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'This account uses Google or GitHub login. Continue with that button, or set a password with "Forgot password".',
    );
  }

  if (
    payload?.password &&
    !(await User.isPasswordValid(payload.password, user.password))
  ) {
    throw new AppError(httpStatus.FORBIDDEN, 'Incorrect Password');
  }

  return createTokens(buildJwtPayload(user));
};

const changePassword = async (
  jwtUser: TJwtPayload,
  user: TUserResponse,
  payload: TChangePassword,
) => {
  // Accounts that have a password must confirm it. Accounts created with
  // Google/GitHub have none yet, so this sets their first password.
  if (user?.password) {
    if (!payload?.oldPassword) {
      throw new AppError(httpStatus.BAD_REQUEST, 'Old password is required');
    }
    if (!(await User.isPasswordValid(payload.oldPassword, user.password))) {
      throw new AppError(httpStatus.FORBIDDEN, 'Incorrect old password');
    }
    if (payload.newPassword === payload.oldPassword) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        'New password cannot be same with old one',
      );
    }
  }

  const hashedNewPassword = await bcryptHelper.createHashedPassword(
    payload?.newPassword,
  );

  user.password = hashedNewPassword;

  // Recording the change time invalidates every token issued before it,
  // which logs the account out on all other devices.
  const updatedUser = await User.findOneAndUpdate(
    { email: jwtUser?.email },
    { password: hashedNewPassword, changePasswordAt: new Date() },
    { new: true },
  );
  if (!updatedUser) {
    throw new AppError(httpStatus.NOT_FOUND, 'This user is not found !');
  }

  // fresh tokens so the device that changed the password stays logged in
  return createTokens(buildJwtPayload(updatedUser));
};

const accessToken = async (refreshToken: string) => {
  const decodedData = jwtHelper.verifyRefrestToken(refreshToken);

  const user = await User.findOne({ email: decodedData.email });
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'This user is not found !');
  }
  if (
    jwtHelper.isJwtIssueBeforePasswordChange(
      decodedData.iat,
      user.changePasswordAt,
    )
  ) {
    throw new AppError(httpStatus.UNAUTHORIZED, PASSWORD_CHANGED_MESSAGE);
  }

  return jwtHelper.createJwtAccessToken(buildJwtPayload(user));
};

const forgetPassword = async (payload: TForgetPassword) => {
  const user = await User.findOne({
    email: payload.email,
  }).select('+resetPasswordAt');
  if (!user) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'This email is not registered yet. Please signup.',
    );
  }
  // stop code spamming / re-rolling the code to get more guesses
  if (
    user.resetPasswordAt &&
    Date.now() - new Date(user.resetPasswordAt).getTime() <
      RESET_CODE_RESEND_WAIT_MS
  ) {
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'A code was just sent. Please wait a minute before requesting another.',
    );
  }
  const sixDigitCode = generateSixDigitCode();
  await User.findByIdAndUpdate(user?._id, {
    resetPasswordCode: sixDigitCode,
    resetPasswordAt: new Date(),
    resetPasswordAttempts: 0,
  });
  const passwordResetHtml = generatePasswordResetEmail(
    user?.name,
    sixDigitCode,
  );

  await EmailHelper.sendEmail(
    user.email,
    passwordResetHtml,
    'high',
    config.sender_email,
  );
  return 'Password reset code sent successfully';
};

const checkResetCode = async (payload: TCheckResetCode) => {
  await verifyResetCode(payload.email, payload.code);
  return 'Reset code is valid';
};

const resetPassword = async (payload: TResetPassword) => {
  const user = await verifyResetCode(payload?.email, payload.code);

  if (
    user.password &&
    (await User.isPasswordValid(payload.password, user.password))
  ) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "That's your previous password. Please generate a new one.",
    );
  }

  const hashedNewPassword = await bcryptHelper.createHashedPassword(
    payload.password,
  );

  await User.findByIdAndUpdate(user?._id, {
    $unset: {
      resetPasswordCode: 1,
      resetPasswordAt: 1,
      resetPasswordAttempts: 1,
    },
    $set: {
      password: hashedNewPassword,
      changePasswordAt: new Date(),
    },
  });

  return 'Password reset successful. Please login to continue';
};

// Escape user text before putting it into the email's HTML
const escapeHtml = (value: string) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sendContactEmail = async (payload: TSendContactEmail) => {
  const { message, userEmail, userName } = payload;
  const recipient = config.contact_us_email;
  if (!recipient) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Contact form is not available right now.',
    );
  }
  const html = generateSendContactEmail(
    escapeHtml(userName),
    escapeHtml(userEmail),
    escapeHtml(message).replace(/\n/g, '<br>'),
  );
  // Always delivered to OUR inbox; the visitor's address is only the reply-to.
  await EmailHelper.sendEmail(
    recipient,
    html,
    'normal',
    userEmail,
    'PlantPals Contact Us',
  );
  return 'Email sent successfully';
};

export const AuthService = {
  registerUser,
  loginUser,
  changePassword,
  accessToken,
  forgetPassword,
  checkResetCode,
  resetPassword,
  sendContactEmail,
};
