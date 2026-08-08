import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

interface Config {
  port: number;
  frontendUrl: string;
  sessionSecret: string;
  spotify: {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
  };
  youtube: {
    apiKey: string;
  };
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

const config: Config = {
  port: parseInt(process.env.APP_PORT || '3001', 10),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-in-production',
  spotify: {
    clientId: process.env.SPOTIFY_CLIENT_ID || '',
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET || '',
    redirectUri: process.env.SPOTIFY_REDIRECT_URI || 'http://localhost:3001/api/auth/spotify/callback',
  },
  youtube: {
    apiKey: requireEnv('YOUTUBE_API_KEY'),
  },
};

export default config;