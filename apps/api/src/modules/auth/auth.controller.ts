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
    
    if (!db) {
      return res.status(500).json({ error: 'Database connection configuration error on server.' });
    }

    let userRecords;
    try {
      userRecords = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    } catch (dbError: any) {
      console.error('Database Query Error during login:', dbError.message);
      return res.status(500).json({ error: `Database error: ${dbError.message}` });
    }
    
    if (!userRecords || userRecords.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = userRecords[0];
    
    if (!user.passwordHash) {
      return res.status(401).json({ error: 'Account configuration error.' });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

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

    return res.status(200).json({
      token, 
      user: {
        id: user.id,
        name: `${user.firstName} ${user.lastName}`,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenantId: user.tenantId,
        branchId: 1
      }
    });
  } catch (error: any) {
    console.error('Login exception:', error.message);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function register(req: Request, res: Response) {
  try {
    const { firstName, lastName, email, password, role, tenantId } = req.body;

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const resolvedEmail = email.trim().toLowerCase();

    const existingUser = await db.select().from(users).where(eq(users.email, resolvedEmail)).limit(1);
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const newUserRecords = await db.insert(users).values({
      firstName,
      lastName,
      email: resolvedEmail,
      passwordHash,
      role: role || 'cashier',
      tenantId: tenantId ? Number(tenantId) : 1,
      isActive: true
    }).returning();

    const newUser = newUserRecords[0];

    return res.status(201).json({
      message: 'Account created successfully',
      user: {
        id: newUser.id,
        name: `${newUser.firstName} ${newUser.lastName}`,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        email: newUser.email,
        role: newUser.role,
        tenantId: newUser.tenantId,
        branchId: 1
      }
    });
  } catch (error: any) {
    console.error('Registration exception:', error.message);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}