"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.register = register;
const db_1 = require("../../config/db");
const auth_schema_1 = require("./auth.schema");
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
async function login(req, res) {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }
        if (!passwordRegex.test(password)) {
            return res.status(400).json({
                error: 'Security Policy Violation: Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one number, and one special character.'
            });
        }
        const user = await db_1.db.select().from(auth_schema_1.users).where((0, drizzle_orm_1.eq)(auth_schema_1.users.email, email)).limit(1);
        if (user.length === 0) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        const isPasswordValid = await bcrypt_1.default.compare(password, user[0].passwordHash);
        if (!isPasswordValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        return res.status(200).json({
            token: 'mock-jwt-session-token',
            user: {
                id: user[0].id,
                name: `${user[0].firstName} ${user[0].lastName}`,
                role: user[0].role,
                tenantId: user[0].tenantId
            }
        });
    }
    catch (error) {
        console.error('Login error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function register(req, res) {
    try {
        const { firstName, lastName, email, password, role, tenantId } = req.body;
        if (!firstName || !lastName || !email || !password) {
            return res.status(400).json({ error: 'All fields are required.' });
        }
        if (!passwordRegex.test(password)) {
            return res.status(400).json({
                error: 'Security Policy Violation: Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, one number, and one special character.'
            });
        }
        const existingUser = await db_1.db.select().from(auth_schema_1.users).where((0, drizzle_orm_1.eq)(auth_schema_1.users.email, email)).limit(1);
        if (existingUser.length > 0) {
            return res.status(409).json({ error: 'Email is already registered.' });
        }
        const saltRounds = 10;
        const passwordHash = await bcrypt_1.default.hash(password, saltRounds);
        const newUser = await db_1.db.insert(auth_schema_1.users).values({
            firstName,
            lastName,
            email,
            passwordHash,
            role: role || 'cashier',
            tenantId: tenantId || 1
        }).returning();
        return res.status(201).json({
            message: 'Account created successfully',
            user: {
                id: newUser[0].id,
                name: `${newUser[0].firstName} ${newUser[0].lastName}`,
                email: newUser[0].email,
                role: newUser[0].role
            }
        });
    }
    catch (error) {
        console.error('Registration error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
