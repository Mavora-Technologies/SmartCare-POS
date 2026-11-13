import { Router, Request, Response } from 'express';
import { login, register, forgotPassword, logout, updateProfile, changePassword } from './auth.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import { db } from '../../config/db';
import { users } from '../../db/schema';
import { tenants, branches } from '../../db/schema';
import { eq } from 'drizzle-orm';

const router = Router();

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

// NEW DYNAMIC PROFILE ROUTES
router.put('/update-profile', requireEnterpriseContext, (req: Request, res: Response) => {
  return updateProfile(req, res) as any;
});

router.put('/change-password', requireEnterpriseContext, (req: Request, res: Response) => {
  return changePassword(req, res) as any;
});

// Dynamic session validation returning real tenant business name and branch name
router.get('/me', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.userId;
    const tenantId = req.user?.tenantId;
    const branchId = req.user?.branchId;
    
    if (!userId) {
      return res.status(401).json({ error: 'User ID missing from secure context' });
    }

    const userRecords = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!userRecords || userRecords.length === 0) {
      return res.status(404).json({ error: 'User profile not found in database' });
    }
    const user = userRecords[0];

    let tradingName = "My Pharmacy";
    if (tenantId) {
      const tenantRecords = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
      if (tenantRecords.length > 0 && tenantRecords[0].tradingName) {
        tradingName = tenantRecords[0].tradingName;
      }
    }

    let branchName = "Main Branch";
    if (branchId) {
      const branchRecords = await db.select().from(branches).where(eq(branches.id, branchId)).limit(1);
      if (branchRecords.length > 0 && branchRecords[0].branchName) {
        branchName = branchRecords[0].branchName;
      }
    }

    return res.status(200).json({
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      name: `${user.firstName} ${user.lastName}`,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      branchId: user.branchId,
      branchName: `${tradingName} - ${branchName}`
    });
  } catch (error: any) {
    console.error('Session validation error:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve dynamic user profile' });
  }
});

export default router;