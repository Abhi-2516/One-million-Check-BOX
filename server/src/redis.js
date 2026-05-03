const { createClient } = require('redis');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

// Main redis client for read/write
const redisClient = createClient({ url: REDIS_URL });

// Redis client for Pub/Sub (Publish)
const pubClient = createClient({ url: REDIS_URL });

// Redis client for Pub/Sub (Subscribe)
const subClient = pubClient.duplicate();

const connectRedis = async () => {
    try {
        await redisClient.connect();
        await pubClient.connect();
        await subClient.connect();
        console.log('✅ Connected to Redis successfully');
    } catch (err) {
        console.error('❌ Redis Connection Error:', err);
        console.error('Please ensure Redis is running or REDIS_URL is correctly set.');
    }
};

module.exports = {
    redisClient,
    pubClient,
    subClient,
    connectRedis
};
