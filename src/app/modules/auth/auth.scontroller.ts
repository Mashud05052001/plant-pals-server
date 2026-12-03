import httpStatus from 'http-status';

import catchAsync from '../../utils/catchAsync';
import { AuthService } from './auth.service';
import { OAuthService } from './oauth.service';
import sendResponse from '../../utils/sendResponse';

const registerUser = catchAsync(async (req, res) => {
  const data = req.body;

  const result = await AuthService.registerUser(data);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User registered successfully',
    data: result,
  });
});

const loginUser = catchAsync(async (req, res) => {
  const data = req.body;
  const result = await AuthService.loginUser(data);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User logged in successfully',
    data: result,
  });
});

const changePassword = catchAsync(async (req, res) => {
  const result = await AuthService.changePassword(
    req.user,
    req.dbUser,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Password changed successfully',
    data: result,
  });
});

const accessToken = catchAsync(async (req, res) => {
  const { refreshToken } = req.cookies;
  const result = await AuthService.accessToken(refreshToken);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Access token retrieved successfully',
    data: result,
  });
});

const forgetPassword = catchAsync(async (req, res) => {
  const result = await AuthService.forgetPassword(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Reset email sent successfully. Please check your email!',
    data: result,
  });
});

const checkResetCode = catchAsync(async (req, res) => {
  const result = await AuthService.checkResetCode(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Password reset code is valid',
    data: result,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  const result = await AuthService.resetPassword(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message:
      'Password changed successfully. Please login with the new password.',
    data: result,
  });
});

const sendContactEmail = catchAsync(async (req, res) => {
  const result = await AuthService.sendContactEmail(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Email sent successfully',
    data: result,
  });
});

// Which social login buttons the website should show
const getOAuthProviders = catchAsync(async (_req, res) => {
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Login providers retrieved successfully',
    data: OAuthService.getProviders(),
  });
});

// The provider's consent page the browser is sent to
const getOAuthUrl = catchAsync(async (req, res) => {
  const url = OAuthService.getAuthorizationUrl(
    req.params.provider,
    String(req.query.redirectUri),
    String(req.query.state),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Login URL created successfully',
    data: { url },
  });
});

// Exchange the provider's one-time code for Plant Pals tokens
const oauthLogin = catchAsync(async (req, res) => {
  const result = await OAuthService.loginWithCode(
    req.params.provider,
    req.body.code,
    req.body.redirectUri,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User logged in successfully',
    data: result,
  });
});

export const AuthController = {
  getOAuthProviders,
  getOAuthUrl,
  oauthLogin,
  registerUser,
  loginUser,
  changePassword,
  accessToken,
  forgetPassword,
  checkResetCode,
  resetPassword,
  sendContactEmail,
};
