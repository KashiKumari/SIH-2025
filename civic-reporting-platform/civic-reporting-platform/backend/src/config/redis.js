const redis = require('redis');
const logger = require('../utils/logger');

const client = redis.createClient({
  host: process.env.REDIS_HOST || 'localhost',
  port: process.env.REDIS_PORT || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
  retryDelayOnFailover: 100,
  maxRetriesPerRequest: 3,
  lazyConnect: true
});

client.on('connect', () => {
  logger.info('✅ Redis connected successfully');
});

client.on('error', (err) => {
  logger.error('❌ Redis connection error:', err.message);
});

client.on('ready', () => {
  logger.info('Redis client is ready to use');
});

client.on('end', () => {
  logger.info('Redis connection closed');
});

// Connect to Redis
(async () => {
  try {
    await client.connect();
  } catch (error) {
    logger.error('Failed to connect to Redis:', error.message);
  }
})();

// Helper functions for caching
const cache = {
  get: async (key) => {
    try {
      const value = await client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error('Cache get error:', error.message);
      return null;
    }
  },

  set: async (key, value, ttl = 3600) => {
    try {
      await client.setEx(key, ttl, JSON.stringify(value));
      return true;
    } catch (error) {
      logger.error('Cache set error:', error.message);
      return false;
    }
  },

  del: async (key) => {
    try {
      await client.del(key);
      return true;
    } catch (error) {
      logger.error('Cache delete error:', error.message);
      return false;
    }
  },

  flush: async () => {
    try {
      await client.flushAll();
      return true;
    } catch (error) {
      logger.error('Cache flush error:', error.message);
      return false;
    }
  }
};

module.exports = { client, cache };