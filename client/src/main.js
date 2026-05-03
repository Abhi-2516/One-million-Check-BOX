import { io } from 'socket.io-client';
import { GridRenderer } from './grid.js';

// Connect to the backend
const SOCKET_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3000';
const socket = io(SOCKET_URL, {
    withCredentials: true // Important for sending cookies (JWT)
});

// DOM Elements
const connectionBadge = document.getElementById('connection-status');
const loadingOverlay = document.getElementById('loading-overlay');
const rateLimitWarning = document.getElementById('rate-limit-warning');
const authContainer = document.getElementById('auth-container');
const userInfo = document.getElementById('user-info');
const userAvatar = document.getElementById('user-avatar');
const usernameEl = document.getElementById('username');
const logoutBtn = document.getElementById('logout-btn');

const canvas = document.getElementById('grid-canvas');

// Initialize Grid Renderer
const grid = new GridRenderer(canvas, (index, state) => {
    // Optimistic UI update is already handled in GridRenderer.
    // Send toggle event to server
    socket.emit('toggle', { index, state });
});

// Setup Zoom Controls
document.getElementById('zoom-in').addEventListener('click', () => {
    grid.zoom(1.5, canvas.clientWidth / 2, canvas.clientHeight / 2);
});
document.getElementById('zoom-out').addEventListener('click', () => {
    grid.zoom(0.75, canvas.clientWidth / 2, canvas.clientHeight / 2);
});
document.getElementById('reset-view').addEventListener('click', () => {
    grid.resetView();
});

// Socket Events
socket.on('connect', () => {
    connectionBadge.textContent = 'Connected';
    connectionBadge.classList.add('connected');
    
    // Request full state on connection
    socket.emit('request_full_state');
});

socket.on('disconnect', () => {
    connectionBadge.textContent = 'Disconnected';
    connectionBadge.classList.remove('connected');
});

socket.on('auth_status', ({ authenticated, user }) => {
    if (authenticated && user) {
        authContainer.classList.add('hidden');
        userInfo.classList.remove('hidden');
        userAvatar.src = user.avatar || 'https://via.placeholder.com/32';
        usernameEl.textContent = user.username || 'User';
    } else {
        authContainer.classList.remove('hidden');
        userInfo.classList.add('hidden');
    }
});

socket.on('full_state', (buffer) => {
    console.log(`Received initial state: ${buffer.byteLength} bytes`);
    grid.setState(buffer);
    
    // Hide loading overlay
    loadingOverlay.style.opacity = '0';
    setTimeout(() => {
        loadingOverlay.classList.add('hidden');
    }, 300);
});

socket.on('grid_update', ({ index, state }) => {
    // Update local state when someone else toggles
    grid.updateState(index, state);
});

socket.on('toggle_ack', ({ index, state }) => {
    // Acknowledgment from server that our toggle succeeded.
    // We already optimistically updated, so we don't strictly need to do anything here,
    // but if we wanted to handle sync corrections we could.
});

socket.on('abuse_warning', ({ message }) => {
    // Show rate limit warning
    rateLimitWarning.classList.remove('hidden');
    rateLimitWarning.textContent = message;
    
    setTimeout(() => {
        rateLimitWarning.classList.add('hidden');
    }, 3000);
});

socket.on('error', ({ message }) => {
    alert(`Error: ${message}`);
    // If we optimistically updated and failed, ideally we should revert.
    // A robust app would revert state here. For simplicity, we can just request full state again.
    // socket.emit('request_full_state');
});

// Handle Logout
logoutBtn.addEventListener('click', async () => {
    try {
        await fetch(`${SOCKET_URL}/auth/logout`, {
            method: 'POST',
            credentials: 'include'
        });
        window.location.reload();
    } catch (err) {
        console.error('Logout failed', err);
    }
});
