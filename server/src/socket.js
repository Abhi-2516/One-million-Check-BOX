const cookie = require('cookie');
const jwt = require('jsonwebtoken');
const { redisClient, pubClient, subClient } = require('./redis');
const { checkRateLimit } = require('./rateLimit');

const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const CHECKBOX_KEY = 'grid:checkboxes';
const TOTAL_CHECKBOXES = 1000000;

// Redis Pub/Sub channel
const GRID_UPDATE_CHANNEL = 'grid:updates';

const setupSockets = (io) => {
    // Subscribe to Redis Pub/Sub for cross-instance updates
    subClient.subscribe(GRID_UPDATE_CHANNEL, (message) => {
        try {
            const data = JSON.parse(message);
            // Broadcast the update to all connected clients in this instance
            // We use a custom event, or just emit 'update'
            // We'll also broadcast to clients except the one that triggered it if we had their socket ID,
            // but for simplicity we can just emit to everyone. Client should ignore if they already have the correct state.
            io.emit('grid_update', data);
        } catch (err) {
            console.error('Pub/Sub Parse Error:', err);
        }
    });

    io.on('connection', async (socket) => {
        console.log(`Socket connected: ${socket.id}`);
        
        // Parse authentication from cookies
        let user = null;
        if (socket.handshake.headers.cookie) {
            const cookies = cookie.parse(socket.handshake.headers.cookie);
            if (cookies.token) {
                try {
                    user = jwt.verify(cookies.token, JWT_SECRET);
                } catch (err) {
                    console.log('Socket Auth Error: Invalid token');
                }
            }
        }

        socket.user = user;
        
        // Inform the client about their auth status
        socket.emit('auth_status', { authenticated: !!user, user });

        // Handle requesting the full grid state
        socket.on('request_full_state', async () => {
            if (!redisClient.isReady) return;
            try {
                // Get the raw binary string
                const buffer = await redisClient.get(redisClient.commandOptions({ returnBuffers: true }), CHECKBOX_KEY);
                // Send it as an ArrayBuffer/Buffer to the client
                socket.emit('full_state', buffer || Buffer.alloc(TOTAL_CHECKBOXES / 8));
            } catch (err) {
                console.error('Error fetching full state:', err);
            }
        });

        // Handle toggling a checkbox
        socket.on('toggle', async (data) => {
            if (!socket.user) {
                return socket.emit('error', { message: 'Authentication required to toggle checkboxes' });
            }

            const { index, state } = data;
            
            if (typeof index !== 'number' || index < 0 || index >= TOTAL_CHECKBOXES) {
                return socket.emit('error', { message: 'Invalid checkbox index' });
            }

            // Rate Limit Check: Max 10 toggles per second per user
            const { allowed } = await checkRateLimit(socket.user.id, 'ws_toggle', 10, 1);
            if (!allowed) {
                // If abuse detected, emit a specific abuse event
                return socket.emit('abuse_warning', { message: 'Rate limit exceeded. Please slow down.' });
            }

            try {
                // Update the state in Redis Bitmap
                // state is boolean, we convert to 1 or 0
                const bitValue = state ? 1 : 0;
                await redisClient.setBit(CHECKBOX_KEY, index, bitValue);

                const updatePayload = { index, state: bitValue };

                // Broadcast to other clients connected to THIS instance
                socket.broadcast.emit('grid_update', updatePayload);
                
                // Send acknowledgment back to sender so they know it succeeded
                socket.emit('toggle_ack', updatePayload);

                // Publish to Redis Pub/Sub for clients on OTHER instances
                pubClient.publish(GRID_UPDATE_CHANNEL, JSON.stringify(updatePayload));
            } catch (err) {
                console.error('Error toggling checkbox:', err);
                socket.emit('error', { message: 'Internal server error while toggling' });
            }
        });

        socket.on('disconnect', () => {
            console.log(`Socket disconnected: ${socket.id}`);
        });
    });
};

module.exports = { setupSockets };
