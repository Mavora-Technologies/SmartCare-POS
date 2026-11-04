import { Request, Response } from 'express';
import { db } from '../../config/db';
// Change './auth.schema' to './users.schema' if your file is named users.schema.ts
import { users } from './auth.schema'; 
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

export async function login(req: Request, res: Response) {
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
    
    const user = await db.select().from(users).where(eq(users.email, email)).limit(1);
    
    if (user.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isPasswordValid = await bcrypt.compare(password, user[0].passwordHash);
    
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    return res.status(200).json({
      token: 'mock-jwt-session-token', // Replace with jsonwebtoken sign() in production
      user: {
        id: user[0].id,
        name: `${user[0].firstName} ${user[0].lastName}`, // Combines your modular schema fields
        role: user[0].role,
        tenantId: user[0].tenantId
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function register(req: Request, res: Response) {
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

    // Check if user already exists
    const existingUser = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    // Hash the password securely
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Insert new user matching your local schema
    const newUser = await db.insert(users).values({
      firstName,
      lastName,
      email,
      passwordHash,
      role: role || 'cashier',
      tenantId: tenantId || 1 // Fallback to 1 for testing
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
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}