import { Router } from 'express';
import { AuthController } from './auth.scontroller';
import auth from '../../middleware/auth';
import validateRequest, {
  validateRequestCookies,
  validateRequestQuery,
} from '../../middleware/validateRequest';
import { AuthValidation } from './auth.validation';
import { rateLimit } from '../../middleware/rateLimit';

const router = Router();

/*
Auth
1. Registration           '/register'
2. Login                  '/login'
3. Change Password        '/change-password'
4. Refresh Token          '/refresh-token'
5. Forget Password        '/forget-password'
6. Validate Reset Code    '/check-reset-code'
7. Reset Password         '/reset-password'
*/

router.post(
  '/register',
  validateRequest(AuthValidation.registerValidationSchema),
  AuthController.registerUser,
);

router.post(
  '/login',
  validateRequest(AuthValidation.loginValidationSchema),
  AuthController.loginUser,
);

router.post(
  '/change-password',
  validateRequest(AuthValidation.changePasswordValidationSchema),
  auth(true, 'ADMIN', 'USER'),
  AuthController.changePassword,
);

router.post(
  '/refresh-token',
  validateRequestCookies(AuthValidation.accessTokenValidationSchema),
  AuthController.accessToken,
);

router.post(
  '/forget-password',
  validateRequest(AuthValidation.forgetPasswordValidationSchema),
  AuthController.forgetPassword,
);

router.post(
  '/check-reset-code',
  validateRequest(AuthValidation.checkResetCodeValidationSchema),
  AuthController.checkResetCode,
);

router.post(
  '/reset-password',
  validateRequest(AuthValidation.resetPasswordValidationSchema),
  AuthController.resetPassword,
);

router.post(
  '/send-contact-email',
  // at most 5 contact messages per visitor per hour (anti-spam)
  rateLimit({
    windowMs: 60 * 60 * 1000,
    max: 5,
    message: 'Too many messages sent. Please try again later.',
  }),
  validateRequest(AuthValidation.sendEmailValidationSchem),
  AuthController.sendContactEmail,
);

/*
  Google / GitHub login
  GET  /oauth/providers            which providers are set up
  GET  /oauth/:provider/url        consent page URL (?redirectUri=&state=)
  POST /oauth/:provider            { code, redirectUri } -> tokens
*/
router.get('/oauth/providers', AuthController.getOAuthProviders);
router.get(
  '/oauth/:provider/url',
  validateRequestQuery(AuthValidation.oauthUrlValidationSchema),
  AuthController.getOAuthUrl,
);
router.post(
  '/oauth/:provider',
  rateLimit({
    windowMs: 10 * 60 * 1000,
    max: 30,
    message: 'Too many login attempts. Please try again in a few minutes.',
  }),
  validateRequest(AuthValidation.oauthLoginValidationSchema),
  AuthController.oauthLogin,
);

export const AuthRoutes = router;
