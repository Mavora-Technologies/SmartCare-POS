import { Request, Response } from 'express';
import { db } from '../../config/db';
import { users } from './auth.schema'; 
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Helper to set secure cookies for Cloudflare Edge Middleware
const setAuthCookies = (res: Response, token: string) => {
  const cookieOptions = {
    httpOnly: false, // Must be false so the Next.js client-side can read it for fetch headers
    secure: IS_PRODUCTION,
    sameSite: (IS_PRODUCTION ? 'none' : 'lax') as 'none' | 'lax',
    maxAge: 12 * 60 * 60 * 1000, // 12 hours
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
        tenantId: user.tenantId || 1, 
        branchId: user.branchId || 1, 
        role: user.role 
      },
      JWT_SECRET,
      { expiresIn: '12h' }
    );

    // Write secure cookies directly to the browser
    setAuthCookies(res, token);

    return res.status(200).json({
      token, 
      user: {
        id: user.id,
        name: `${user.firstName} ${user.lastName}`,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        tenantId: user.tenantId || 1,
        branchId: user.branchId || 1
      }
    });
  } catch (error: any) {
    console.error('Login exception:', error.message);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function register(req: Request, res: Response) {
  try {
    const { firstName, lastName, email, password, role } = req.body;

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

    // CRITICAL FIX: Explicitly providing tenantId and branchId to satisfy PostgreSQL constraints
    const newUserRecords = await db.insert(users).values({
      tenantId: 1, 
      branchId: 1, 
      firstName,
      lastName,
      email: resolvedEmail,
      passwordHash,
      role: role || 'admin', // Usually, first user registering acts as admin
    }).returning();

    const newUser = newUserRecords[0];

    // Auto-login after registration
    const token = jwt.sign(
      { userId: newUser.id, tenantId: newUser.tenantId, branchId: newUser.branchId, role: newUser.role },
      JWT_SECRET,
      { expiresIn: '12h' }
    );
    
    // Write secure cookies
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
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Verify if user exists in Drizzle DB
    const userRecords = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
    
    if (userRecords && userRecords.length > 0) {
       console.log(`[AUTH] Password reset requested for valid user: ${normalizedEmail}`);
       // TODO: Connect external mailer here (SendGrid/Resend) to deliver the reset link
    }

    // Always return 200 to prevent email enumeration attacks
    return res.status(200).json({
      message: 'If an account matches that email, a password reset link has been sent.'
    });
  } catch (error: any) {
    console.error('Forgot password exception:', error.message);
    return res.status(500).json({ error: `Internal Server Error: ${error.message}` });
  }
}

export async function logout(req: Request, res: Response) {
  // Clear the cookies from the server side
  res.clearCookie('token', { path: '/' });
  res.clearCookie('smartcare_token', { path: '/' });
  
  return res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
}