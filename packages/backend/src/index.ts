import express from 'express';
import helmet from 'helmet';
import config from './config';
import corsMiddleware from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { generalLimiter } from './middleware/rateLimiter';
import authRouter from './routes/auth';
import spotifyRouter from './routes/spotify';
import audioRouter from './routes/audio';
import logger from './utils/logger';

const app = express();

// Middleware
app.use(helmet());
app.use(corsMiddleware);
app.use(express.json());
app.use(generalLimiter);

// Routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

app.use('/api/auth', authRouter);
app.use('/api/spotify', spotifyRouter);
app.use('/api/audio', audioRouter);

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(config.port, () => {
  logger.info(`Backend server running on http://localhost:${config.port}`);
  logger.info(`Frontend URL: ${config.frontendUrl}`);
});

export default app;