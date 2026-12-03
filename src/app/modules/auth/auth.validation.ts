import { z } from 'zod';

const registerValidationSchema = z.object({
  body: z.object({
    name: z.string({
      required_error: 'User name is required',
      invalid_type_error: 'User name must be string',
    }),
    email: z
      .string({ required_error: 'User email is required' })
      .email({ message: 'Provide a valid email' }),
    password: z.string({
      required_error: 'User password is required',
      invalid_type_error: 'User password must be string',
    }),
    // `role` is intentionally not accepted here: anyone could otherwise
    // register as ADMIN. New accounts are always USER (see registerUser).
  }),
});

const loginValidationSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'User email is required' })
      .email({ message: 'Provide a valid email' }),
    password: z.string({
      required_error: 'User password is required',
      invalid_type_error: 'User password must be string',
    }),
  }),
});

const changePasswordValidationSchema = z.object({
  body: z.object({
    // not needed when a Google/GitHub account sets its first password
    oldPassword: z
      .string({ invalid_type_error: 'Old password must be string' })
      .optional(),
    newPassword: z.string({
      required_error: 'New password is required',
      invalid_type_error: 'New password must be string',
    }),
  }),
});

const accessTokenValidationSchema = z.object({
  cookies: z.object({
    refreshToken: z.string({
      required_error: 'Refresh Token is required',
    }),
  }),
});

const forgetPasswordValidationSchema = z.object({
  body: z.object({
    email: z
      .string({ required_error: 'User email is required' })
      .email({ message: 'Provide a valid email' }),
  }),
});

const checkResetCodeValidationSchema = z.object({
  body: z.object({
    code: z
      .string()
      .length(6, 'Reset code must be exactly 6 digits.')
      .regex(/^\d{6}$/, 'Reset code must contain only digits.'),
    email: z
      .string({ required_error: 'User email is required' })
      .email({ message: 'Provide a valid email' }),
  }),
});

const resetPasswordValidationSchema = z.object({
  body: z.object({
    code: z
      .string()
      .length(6, 'Reset code must be exactly 6 digits.')
      .regex(/^\d{6}$/, 'Reset code must contain only digits.'),
    email: z
      .string({ required_error: 'User email is required' })
      .email({ message: 'Provide a valid email' }),
    password: z.string({
      required_error: 'User password is required',
      invalid_type_error: 'User password must be string',
    }),
  }),
});

const sendEmailValidationSchem = z.object({
  body: z.object({
    userName: z
      .string()
      .trim()
      .min(3, { message: '*Name must be at least 3 characters' })
      .max(100, { message: '*Name is too long' }),
    userEmail: z
      .string()
      .email('Invalid email format')
      .max(200, { message: '*Email is too long' }),
    // NOTE: no recipient field. The server always sends contact messages to
    // its own inbox (CONTACT_US_EMAIL), so this form cannot be used to send
    // emails to arbitrary addresses. Any `sendToEmail` sent is ignored.
    message: z
      .string()
      .trim()
      .min(3, { message: '*Message must be at least 3 characters' })
      .max(3000, { message: '*Message is too long (max 3000 characters)' }),
  }),
});

const oauthUrlValidationSchema = z.object({
  query: z.object({
    redirectUri: z.string({ required_error: 'redirectUri is required' }).url(),
    // random value the website checks when the user comes back (CSRF protection)
    state: z
      .string({ required_error: 'state is required' })
      .min(16, 'state is too short')
      .max(200, 'state is too long'),
  }),
});

const oauthLoginValidationSchema = z.object({
  body: z.object({
    code: z
      .string({ required_error: 'Authorization code is required' })
      .min(1)
      .max(2000),
    redirectUri: z.string({ required_error: 'redirectUri is required' }).url(),
  }),
});

export const AuthValidation = {
  oauthUrlValidationSchema,
  oauthLoginValidationSchema,
  registerValidationSchema,
  loginValidationSchema,
  changePasswordValidationSchema,
  accessTokenValidationSchema,
  forgetPasswordValidationSchema,
  checkResetCodeValidationSchema,
  resetPasswordValidationSchema,
  sendEmailValidationSchem,
};
