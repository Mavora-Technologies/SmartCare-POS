import { Request, Response } from 'express';
import { db } from '../../config/db';
import { users } from './auth.schema'; 
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    const normalizedEmail = email.trim().toLowerCase();
    
    // Diagnostic check for database connection
    if (!db) {
      console.error('CRITICAL: Database instance (db) is undefined.');
      return res.status(500).json({ error: 'Database connection configuration error on server.' });
    }

    let userRecords;
    try {
      userRecords = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    } catch (dbError: any) {
      console.error('Database Query Execution Error during login:', dbError.message, dbError.stack);
      return res.status(500).json({ error: `Database error: ${dbError.message}` });
    }
    
    if (!userRecords || userRecords.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials (user not found)' });
    }

    const user = userRecords[0];
    
    if (!user.passwordHash) {
      console.error(`User record for ${normalizedEmail} has no passwordHash column value.`);
      return res.status(401).json({ error: 'Account configuration error.' });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials (incorrect password)' });
    }

    // Generate real signed JWT (using default branchId 1 since branch column is absent on users table)
    const token = jwt.sign(
      { 
        userId: user.id, 
        tenantId: user.tenantId, 
        branchId: 1, 
        role: user.role 
      },
      JWT_SECRET,
      { expiresIn: '12h' }
    );

    const nameParts = (user.name || 'User').split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || '';

    return res.status(200).json({
      token, 
      user: {
        id: user.id,
        name: user.name,
        firstName,
        lastName,
        role: user.role,
        tenantId: user.tenantId,
        branchId: 1
      }
    });
  } catch (error: any) {
    console.error('Unhandled Login controller exception:', error.message, error.stack);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function register(req: Request, res: Response) {
  try {
    const { firstName, lastName, name, email, password, role, tenantId } = req.body;

    const resolvedName = name || (firstName && lastName ? `${firstName} ${lastName}` : firstName || 'New User');
    const resolvedEmail = email ? email.trim().toLowerCase() : '';

    if (!resolvedEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const existingUser = await db.select().from(users).where(eq(users.email, resolvedEmail)).limit(1);
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Exclude branchId since the live database table does not contain it
    const newUserRecords = await db.insert(users).values({
      name: resolvedName,
      email: resolvedEmail,
      passwordHash,
      role: role || 'cashier',
      tenantId: tenantId ? Number(tenantId) : 1
    }).returning();

    const newUser = newUserRecords[0];
    const nameParts = newUser.name.split(' ');

    return res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: newUser.id,
        name: newUser.name,
        firstName: nameParts[0],
        lastName: nameParts.slice(1).join(' '),
        email: newUser.email,
        role: newUser.role,
        tenantId: newUser.tenantId,
        branchId: 1
      }
    });
  } catch (error: any) {
    console.error('Registration error:', error.message, error.stack);
    return res.status(500).json({ error: `Internal Server Error during registration: ${error.message}` });
  }
}