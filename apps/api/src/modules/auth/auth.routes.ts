import { Router, Request, Response } from 'express';
import { login, register, forgotPassword, logout } from './auth.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import jwt from 'jsonwebtoken';
import { db } from '../../config/db'; // Make sure this path points to your Drizzle DB instance
import { users } from './auth.schema';
import { eq } from 'drizzle-orm';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

router.get('/', (req: Request, res: Response) => {
  return res.json([]);
});

router.post('/login', (req: Request, res: Response) => {
  return login(req, res) as any;
});

router.post('/register', (req: Request, res: Response) => {
  return register(req, res) as any;
});

router.post('/forgot-password', (req: Request, res: Response) => {
  return forgotPassword(req, res) as any;
});

router.post('/logout', (req: Request, res: Response) => {
  return logout(req, res) as any;
});

// FIX: Query the database to return the real, dynamic user profile
router.get('/me', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    
    if (!userId) {
      return res.status(401).json({ error: 'User ID missing from secure context' });
    }

    // Fetch fresh dynamic data from the database
    const userRecords = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    
    if (!userRecords || userRecords.length === 0) {
      return res.status(404).json({ error: 'User profile not found in database' });
    }

    const user = userRecords[0];

    return res.status(200).json({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: `${user.firstName} ${user.lastName}`,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      branchId: user.branchId,
      branchName: 'Main Branch' // You can join with the branches table later if needed
    });
  } catch (error: any) {
    console.error('Session validation error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve dynamic user profile' });
  }
});

export default router;