import { Request, Response } from 'express';
import { db } from '../../config/db';
import { users } from './auth.schema'; 
import { tenants, branches } from '../../db/schema'; 
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const setAuthCookies = (res: Response, token: string) => {
  const cookieOptions = {
    httpOnly: false, 
    secure: IS_PRODUCTION,
    sameSite: (IS_PRODUCTION ? 'none' : 'lax') as 'none' | 'lax',
    maxAge: 12 * 60 * 60 * 1000, 
  };
  
  res.cookie('token', token, cookieOptions);
  res.cookie('smartcare_token', token, cookieOptions);
};

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    
    const normalizedEmail = email.trim().toLowerCase();
    
    if (!db) {
      return res.status(500).json({ error: 'Database connection error.' });
    }

    let userRecords;
    try {
      userRecords = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    } catch (dbError: any) {
      console.error('Database Query Error:', dbError.message);
      return res.status(500).json({ error: `Database error: ${dbError.message}` });
    }
    
    if (!userRecords || userRecords.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const user = userRecords[0];
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { 
        userId: user.id, 
        tenantId: user.tenantId, 
        branchId: user.branchId, 
        role: user.role 
      },
      JWT_SECRET,
      { expiresIn: '12h' }
    );

    setAuthCookies(res, token);

    return res.status(200).json({
      token, 
      user: {
        id: user.id,
        name: `${user.firstName} ${user.lastName}`,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenantId: user.tenantId,
        branchId: user.branchId
      }
    });
  } catch (error: any) {
    console.error('Login exception:', error.message);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function register(req: Request, res: Response) {
  try {
    // Capture businessName from registration payload
    const { firstName, lastName, email, password, businessName, role } = req.body;

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    const resolvedEmail = email.trim().toLowerCase();
    const existingUser = await db.select().from(users).where(eq(users.email, resolvedEmail)).limit(1);
    
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await db.transaction(async (tx) => {
      // 1. Create a new isolated Tenant workspace using the user-provided business name
      const [newTenant] = await tx.insert(tenants).values({
        tradingName: businessName ? businessName.trim() : `${firstName}'s Pharmacy`,
        isActive: true,
      }).returning();

      // 2. Create a default Main Branch for this new Tenant
      const [newBranch] = await tx.insert(branches).values({
        tenantId: newTenant.id,
        branchName: `${businessName ? businessName.trim() : firstName} Main Branch`,
        isActive: true,
      }).returning();

      // 3. Create the user locked to this specific tenant
      const newUserRecords = await tx.insert(users).values({
        tenantId: newTenant.id, 
        branchId: newBranch.id, 
        firstName,
        lastName,
        email: resolvedEmail,
        passwordHash,
        role: role || 'admin',
      }).returning();

      return newUserRecords[0];
    });

    if (!newUser) throw new Error("Transaction failed to return user data.");

    const token = jwt.sign(
      { userId: newUser.id, tenantId: newUser.tenantId, branchId: newUser.branchId, role: newUser.role },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    
    setAuthCookies(res, token);

    return res.status(201).json({
      message: 'Account created successfully',
      token,
      user: {
        id: newUser.id,
        name: `${newUser.firstName} ${newUser.lastName}`,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        email: newUser.email,
        role: newUser.role,
        tenantId: newUser.tenantId,
        branchId: newUser.branchId
      }
    });
  } catch (error: any) {
    console.error('Registration exception:', error.message);
    return res.status(500).json({ error: `Failed to create account: ${error.message}` });
  }
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email is required' });

    const normalizedEmail = email.trim().toLowerCase();
    const userRecords = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    
    if (userRecords && userRecords.length > 0) {
       console.log(`[AUTH] Password reset requested for valid user: ${normalizedEmail}`);
    }

    return res.status(200).json({
      message: 'If an account matches that email, a password reset link has been sent.'
    });
  } catch (error: any) {
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function logout(req: Request, res: Response) {
  res.clearCookie('token', { path: '/' });
  res.clearCookie('smartcare_token', { path: '/' });
  return res.status(200).json({ success: true, message: 'Logged out successfully' });
}