import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: number;
    tenantId: number;
    branchId: number;
    role: string;
  };
}

/**
 * 1. TENANT CONTEXT ENFORCER
 * Validates the JWT and explicitly OVERRIDES browser-provided headers 
 * to ensure users cannot access other tenants' data.
 */
export const requireEnterpriseContext = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized: Missing or invalid token format.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET) as any;

    // Securely inject validated enterprise context directly into the request
    req.user = {
      userId: decoded.userId,
      tenantId: decoded.tenantId,
      branchId: decoded.branchId,
      role: decoded.role
    };

    if (!req.body) req.body = {};

    // OVERRIDE: Never trust browser headers for database queries
    req.body.tenantId = decoded.tenantId;
    req.body.branchId = decoded.branchId;
    req.body.userId = decoded.userId;

    // Optional POS Terminal binding from headers
    if (req.headers['x-terminal-id']) {
      req.body.terminalId = parseInt(req.headers['x-terminal-id'] as string);
    }

    next();
  } catch (error) {
    return res.status(403).json({ error: 'Forbidden: Session expired or invalid.' });
  }
};

/**
 * 2. ROLE-BASED ACCESS CONTROL (RBAC)
 * Protects specific routes (like Reports, Settings, Inventory Modification) 
 * against unauthorized lower-level staff.
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ error: 'Unauthorized: User role not identified.' });
    }

    if (!allowedRoles.includes(req.user.role.toLowerCase())) {
      return res.status(403).json({ 
        error: `Forbidden: This action requires one of the following roles: ${allowedRoles.join(', ')}` 
      });
    }

    next();
  };
};

/* 
 * USAGE EXAMPLE IN YOUR ROUTES:
 * import { requireEnterpriseContext, requireRole } from '../middleware/auth.middleware';
 * 
 * router.get('/kpis', requireEnterpriseContext, requireRole(['admin', 'manager']), getDashboardKpis);
 * router.post('/sales', requireEnterpriseContext, processPosCheckout);
 */