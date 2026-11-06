import { Router, Request, Response } from 'express';
import { login, register, forgotPassword, logout } from './auth.controller';
import jwt from 'jsonwebtoken';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

router.get('/', async (req: Request, res: Response) => {
  return res.json([]);
});

router.post('/login', async (req: Request, res: Response) => {
  return login(req, res);
});

router.post('/register', async (req: Request, res: Response) => {
  return register(req, res);
});

router.post('/forgot-password', async (req: Request, res: Response) => {
  return forgotPassword(req, res);
});

router.post('/logout', async (req: Request, res: Response) => {
  return logout(req, res);
});

// Authenticated user profile verification route for frontend session validation
router.get('/me', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or malformed authorization token' });
    }

    const token = authHeader.split(' ')[1];
    const decoded: any = jwt.verify(token, JWT_SECRET);

    return res.status(200).json({
      id: decoded.userId,
      role: decoded.role,
      tenantId: decoded.tenantId,
      branchId: decoded.branchId,
      name: 'Authenticated User'
    });
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
});

export default router;