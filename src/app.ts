import cors from 'cors';
import httpStatus from 'http-status';
// import { AllRoutes } from './app/routes';
import cookieParser from 'cookie-parser';
import notFound from './app/middleware/notFound';
import express, { Application, Request, Response } from 'express';
import globalErrorHandler from './app/middleware/globalErrorHandler';
import { AllRoutes } from './app/routes';
import config from './app/config';

const app: Application = express();

// Allowed frontend origins come from FRONTEND_URL (comma-separated), e.g.
// FRONTEND_URL=https://plant-pals-client.vercel.app,http://localhost:3000
// If it is not set, fall back to the original list so nothing breaks.
const DEFAULT_ORIGINS = [
  'https://plant-pals-client.vercel.app',
  'http://localhost:5173',
  'http://localhost:3000',
];
const allowedOrigins = config.frontend_url
  ? config.frontend_url
      .split(',')
      .map((url) => url.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  : DEFAULT_ORIGINS;

// parser
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());
app.use(cookieParser());

app.get('/', (req: Request, res: Response) => {
  res.status(httpStatus.OK).json({
    success: true,
    message: '🔥 Welcome to the PlantPals API',
  });
});

app.use('/api/v1', AllRoutes);
// global error handler
app.use(globalErrorHandler);
// not found
app.use(notFound);

export default app;
