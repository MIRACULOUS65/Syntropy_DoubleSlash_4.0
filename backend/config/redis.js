const Redis = require("ioredis");

let redis;

const getRedisClient = () => {
  if (redis) return redis;

  redis = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    retryStrategy: (times) => {
      const delay = Math.min(times * 50, 2000);
      return delay;
    },
    reconnectOnError: (err) => {
      const targetError = "READONLY";
      if (err.message.includes(targetError)) {
        return true;
      }
      return false;
    },
    enableReadyCheck: true,
    lazyConnect: false,
  });

  redis.on("connect", () => {
    console.log("🔴 Redis connected (Upstash)");
  });

  redis.on("error", (err) => {
    console.error("Redis error:", err.message);
  });

  redis.on("reconnecting", () => {
    console.warn("Redis reconnecting...");
  });

  return redis;
};

// Utility wrappers
const redisClient = {
  get: async (key) => {
    const client = getRedisClient();
    const val = await client.get(key);
    return val ? JSON.parse(val) : null;
  },

  set: async (key, value, ttlSeconds = 3600) => {
    const client = getRedisClient();
    await client.setex(key, ttlSeconds, JSON.stringify(value));
  },

  del: async (key) => {
    const client = getRedisClient();
    await client.del(key);
  },

  exists: async (key) => {
    const client = getRedisClient();
    return (await client.exists(key)) === 1;
  },

  // Raw string operations (for nonces)
  setString: async (key, value, ttlSeconds = 300) => {
    const client = getRedisClient();
    await client.setex(key, ttlSeconds, value);
  },

  getString: async (key) => {
    const client = getRedisClient();
    return client.get(key);
  },

  disconnect: async () => {
    if (redis) {
      await redis.quit();
      redis = null;
    }
  },
};

module.exports = { redisClient, getRedisClient };
