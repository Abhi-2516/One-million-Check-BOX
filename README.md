# 1M Checkbox Grid - Real-Time Distributed App

This is a full-stack, scalable application that renders and synchronizes 1,000,000 checkboxes in real-time across multiple clients.

## Technology Stack

- **Frontend:** Vite, Vanilla JS, HTML5 Canvas, Socket.io-client
- **Backend:** Node.js, Express, Socket.io, Redis
- **Storage/Sync:** Redis Bitmaps (for state), Redis Pub/Sub (for multi-instance sync)
- **Authentication:** Custom JWT via GitHub OAuth 2.0 (with a fallback Mock Login)
- **Rate Limiting:** Custom Lua script running on Redis

## Why This Architecture?

1. **HTML5 Canvas:** Rendering 1,000,000 DOM elements (like `<input type="checkbox">`) freezes any modern browser. Instead, a custom Canvas renderer draws the grid at 60fps. It supports panning and zooming.
2. **Redis Bitmaps:** Storing 1 million booleans as JSON would be inefficient. Redis Bitmaps map each checkbox to a single bit. Total memory footprint per grid is `1,000,000 / 8 = ~125 KB`. Highly memory and network efficient.
3. **Redis Pub/Sub:** Allows horizontal scaling. If user A connects to Server Instance 1 and user B to Server Instance 2, Redis Pub/Sub ensures the toggle events sync between them.
4. **Custom Rate Limiter:** An atomic Lua script in Redis tracks sliding-window/fixed-window limits across all servers.

## Setup Instructions

### 1. Requirements
- Node.js (v18+)
- Redis Server (running on default port 6379, or provide a `REDIS_URL`)

### 2. Backend Setup
```bash
cd server
npm install

# Optional: Set GitHub OAuth credentials in .env
# GITHUB_CLIENT_ID=your_id
# GITHUB_CLIENT_SECRET=your_secret

npm run dev
```
The server will start on `http://localhost:3000`.

### 3. Frontend Setup
```bash
cd client
npm install
npm run dev
```
The frontend will start on `http://localhost:5173`.

## Usage & Testing

1. Open `http://localhost:5173` in multiple browser windows or incognito tabs.
2. Click **Login with GitHub** or **Mock Login** to authenticate. (Anonymous users can view the grid but will be blocked from toggling).
3. Pan (click and drag) and Zoom (scroll wheel) to navigate the grid.
4. Click any checkbox. You will see it toggle instantly across all open windows!
5. To test **Rate Limiting & Abuse Protection**, rapidly click a checkbox multiple times per second. You will see an error badge appear in the top right.
