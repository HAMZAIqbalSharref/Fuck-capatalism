import { SessionData } from './types';

// In-memory session store. For production, use redis or a DB.
const sessions = new Map<string, SessionData>();

const sessionStore = {
  set(sessionId: string, data: SessionData): void {
    sessions.set(sessionId, data);
  },

  get(sessionId: string): SessionData | undefined {
    return sessions.get(sessionId);
  },

  delete(sessionId: string): void {
    sessions.delete(sessionId);
  },

  // Clean expired sessions
  cleanup(): void {
    const now = Date.now();
    for (const [id, data] of sessions) {
      if (data.expiresAt < now) {
        sessions.delete(id);
      }
    }
  },
};

// Run cleanup every 15 minutes
setInterval(() => sessionStore.cleanup(), 15 * 60 * 1000);

export default sessionStore;