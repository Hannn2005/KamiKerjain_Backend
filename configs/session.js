import session from 'express-session';
import {RedisStore} from 'connect-redis';
import { redisClient } from './redis.js';
import { env } from './env.js';

export function createSessionMiddleware() {
  const redisStore = new RedisStore({
    client: redisClient,
    prefix: 'kamikerjain:sess:',
    ttl: Math.floor(env.sessionMaxAgeMs / 1000),
  });

  return session({
    name: env.sessionName,
    store: redisStore,
    secret: env.sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: env.cookieSecure || env.nodeEnv === 'production',
      sameSite: env.cookieSameSite,
      maxAge: env.sessionMaxAgeMs,
    },
  });
}