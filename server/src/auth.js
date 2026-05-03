const express = require('express');
const axios = require('axios');
const jwt = require('jsonwebtoken');

const router = express.Router();

const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID;
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET;
const JWT_SECRET = process.env.JWT_SECRET || 'secret';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Mock login for easy testing if OAuth isn't configured
router.get('/mock-login', (req, res) => {
    const mockUser = {
        id: Math.floor(Math.random() * 1000000).toString(),
        username: `testuser_${Math.floor(Math.random() * 1000)}`,
        avatar: 'https://avatars.githubusercontent.com/u/9919?s=40&v=4'
    };

    const token = jwt.sign(mockUser, JWT_SECRET, { expiresIn: '1d' });
    
    res.cookie('token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000
    });

    res.redirect(`${FRONTEND_URL}`);
});

// GitHub OAuth Login Initialization
router.get('/github', (req, res) => {
    if (!GITHUB_CLIENT_ID) {
        return res.status(500).send('GitHub Client ID not configured. Use /auth/mock-login instead.');
    }
    const redirectUri = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&scope=read:user`;
    res.redirect(redirectUri);
});

// GitHub OAuth Callback
router.get('/github/callback', async (req, res) => {
    const code = req.query.code;
    if (!code) {
        return res.status(400).send('No code provided');
    }

    try {
        // Exchange code for access token
        const tokenResponse = await axios.post('https://github.com/login/oauth/access_token', {
            client_id: GITHUB_CLIENT_ID,
            client_secret: GITHUB_CLIENT_SECRET,
            code: code
        }, {
            headers: {
                Accept: 'application/json'
            }
        });

        const accessToken = tokenResponse.data.access_token;
        if (!accessToken) {
            return res.status(400).send('Failed to obtain access token');
        }

        // Fetch user info from GitHub
        const userResponse = await axios.get('https://api.github.com/user', {
            headers: {
                Authorization: `Bearer ${accessToken}`
            }
        });

        const userData = userResponse.data;
        const user = {
            id: userData.id.toString(),
            username: userData.login,
            avatar: userData.avatar_url
        };

        // Create JWT
        const token = jwt.sign(user, JWT_SECRET, { expiresIn: '1d' });

        // Set HTTP-only cookie
        res.cookie('token', token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 24 * 60 * 60 * 1000
        });

        res.redirect(`${FRONTEND_URL}`);
    } catch (err) {
        console.error('OAuth Error:', err.message);
        res.status(500).send('Authentication failed');
    }
});

// Get current user profile
router.get('/me', (req, res) => {
    const token = req.cookies?.token;
    if (!token) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        res.json({ user: decoded });
    } catch (err) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

// Logout
router.post('/logout', (req, res) => {
    res.clearCookie('token');
    res.json({ success: true });
});

module.exports = router;
