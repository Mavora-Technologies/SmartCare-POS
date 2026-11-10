import { Router, Request, Response } from 'express';
import { login, register, forgotPassword, logout } from './auth.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac'; // Adjust path if needed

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

// Use the new RBAC middleware here to securely validate the session!
router.get('/me', requireEnterpriseContext, (req: Request, res: Response) => {
  return res.status(200).json({
    id: req.user?.userId,
    role: req.user?.role,
    tenantId: req.user?.tenantId,
    branchId: req.user?.branchId,
    name: 'Authenticated User'
  });
});

export default router;