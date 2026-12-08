import { createClient } from 'redis';
import { env } from './env.js';

const redisOptions = env.redisUrl
  ? { url: env.redisUrl }
  : {
      socket: {
        host: env.redisHost,
        port: env.redisPort,
      },
      password: env.redisPassword,
    };

export const redisClient = createClient(redisOptions);

redisClient.on('error', (err) => {
  console.error('[Redis Client Error]:', err);
});

redisClient.on('connect', () => {
  console.log('[REDIS] connecting to redis...');
});

redisClient.on('ready', () => {
  console.log('[REDIS] cello bilang REDIS nya udah READY');
});

export async function connectRedis() {
  if (!redisClient.isOpen) {
    await redisClient.connect();
  }
  return redisClient;
}
