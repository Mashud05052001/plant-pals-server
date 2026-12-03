// used in ZOD Middleware validation

import catchAsync from '../utils/catchAsync';
import { AnyZodObject } from 'zod';

const validateRequest = (schema: AnyZodObject) => {
  return catchAsync(async (req, res, next) => {
    const data = {
      body: req?.body,
    };

    const parsedData = await schema.parseAsync(data);
    req.body = parsedData?.body;
    next();
  });
};

// This validation middleware is only call the access-token retrival time when we pass the refresh token in cookies
export const validateRequestCookies = (schema: AnyZodObject) => {
  return catchAsync(async (req, res, next) => {
    const parsedCookies = await schema.parseAsync({
      cookies: req.cookies,
    });

    req.cookies = parsedCookies.cookies;

    next();
  });
};

// Validates the URL query string (?a=b)
export const validateRequestQuery = (schema: AnyZodObject) => {
  return catchAsync(async (req, res, next) => {
    await schema.parseAsync({ query: req.query });
    next();
  });
};

export default validateRequest;
