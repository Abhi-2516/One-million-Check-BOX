const { redisClient } = require('./redis');

/**
 * Custom Rate Limiter using Redis (Fixed Window approach optimized with Lua)
 * We use a Lua script to ensure atomicity of the get-increment-expire operations.
 */
const rateLimitScript = `
    local current
    current = redis.call("incr", KEYS[1])
    if current == 1 then
        redis.call("expire", KEYS[1], ARGV[1])
    end
    return current
`;

/**
 * Check if an identifier has exceeded the rate limit
 * @param {string} identifier - e.g., IP address or User ID
 * @param {string} action - e.g., 'api' or 'ws_toggle'
 * @param {number} limit - Maximum allowed requests in the window
 * @param {number} windowSeconds - The time window in seconds
 * @returns {Promise<{allowed: boolean, remaining: number}>}
 */
const checkRateLimit = async (identifier, action, limit, windowSeconds) => {
    if (!redisClient.isReady) {
        // If Redis is down, allow the request but log a warning
        console.warn('Rate Limiter: Redis is not ready, bypassing rate limit for', identifier);
        return { allowed: true, remaining: limit };
    }

    const key = `ratelimit:${action}:${identifier}`;
    
    try {
        // Use EVAL to run the Lua script
        const count = await redisClient.eval(rateLimitScript, {
            keys: [key],
            arguments: [windowSeconds.toString()]
        });

        const allowed = count <= limit;
        const remaining = Math.max(0, limit - count);

        return { allowed, remaining };
    } catch (err) {
        console.error('Rate Limiter Error:', err);
        // Fail-open strategy
        return { allowed: true, remaining: limit };
    }
};

/**
 * Express Middleware for HTTP Rate Limiting
 */
const rateLimitHttp = (action, limit, windowSeconds) => {
    return async (req, res, next) => {
        const identifier = req.ip; // Or user ID if authenticated
        
        const { allowed, remaining } = await checkRateLimit(identifier, action, limit, windowSeconds);
        
        res.setHeader('X-RateLimit-Limit', limit);
        res.setHeader('X-RateLimit-Remaining', remaining);

        if (!allowed) {
            return res.status(429).json({ error: 'Too many requests, please try again later.' });
        }
        
        next();
    };
};

module.exports = {
    checkRateLimit,
    rateLimitHttp
};
