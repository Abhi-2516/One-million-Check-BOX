require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { Server } = require('socket.io');

const { connectRedis } = require('./redis');
const { setupSockets } = require('./socket');
const authRouter = require('./auth');
const { rateLimitHttp } = require('./rateLimit');

const app = express();
const server = http.createServer(app);

// Configure CORS
app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());

// Initialize Redis
connectRedis();

// API Routes with Rate Limiting (e.g. max 100 requests per minute per IP for auth)
app.use('/auth', rateLimitHttp('api_auth', 100, 60), authRouter);

// Basic health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', time: new Date() });
});

// Setup Socket.io
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL || 'http://localhost:5173',
        methods: ["GET", "POST"],
        credentials: true
    }
});

setupSockets(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
});
