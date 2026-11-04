"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_controller_1 = require("./auth.controller");
const router = (0, express_1.Router)();
// Fallback GET route
router.get('/', async (req, res) => {
    try {
        return res.json([]);
    }
    catch (error) {
        console.error('Database error:', error);
        return res.json([]);
    }
});
// Secure Login POST route 
router.post('/login', async (req, res) => {
    try {
        await Promise.resolve((0, auth_controller_1.login)(req, res));
    }
    catch (error) {
        console.error('Login controller execution error:', error);
        if (!res.headersSent) {
            return res.status(500).json({
                error: error.message || 'Internal Server Error during authentication'
            });
        }
    }
});
// Secure Register POST route
router.post('/register', async (req, res) => {
    try {
        await Promise.resolve((0, auth_controller_1.register)(req, res));
    }
    catch (error) {
        console.error('Register controller execution error:', error);
        if (!res.headersSent) {
            return res.status(500).json({
                error: error.message || 'Internal Server Error during registration'
            });
        }
    }
});
exports.default = router;
