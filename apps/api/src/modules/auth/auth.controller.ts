import { Request, Response } from 'express';
import { db } from '../../config/db';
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
      token: 'mock-jwt-session-token', 
      user: {
        id: user[0].id,
        name: `${user[0].firstName} ${user[0].lastName}`, // Combines schema's firstName and lastName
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
    const { firstName, lastName, name, email, password, role, tenantId } = req.body;
    
    // Fallback logic to split a single 'name' string if provided, or use separate fields
    let fName = firstName;
    let lName = lastName;
    if (!fName && name) {
      const parts = name.trim().split(' ');
      fName = parts[0] || 'User';
      lName = parts.slice(1).join(' ') || '';
    }

    if (!fName || !email || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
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

    // Insert new user matching your database schema table
    const newUser = await db.insert(users).values({
      firstName: fName,
      lastName: lName || '',
      email,
      passwordHash,
      role: role || 'cashier',
      tenantId: tenantId || 1 
    }).returning();

    return res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: newUser[0].id,
        name: `${newUser[0].firstName} ${newUser[0].lastName}`.trim(),
        email: newUser[0].email,
        role: newUser[0].role
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}