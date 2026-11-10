import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

// Extend Express Request to include our secure user context
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: number;
        tenantId: number;
        branchId: number;
        role: string;
        terminalId?: number; // FIXED: Added terminalId to resolve TypeScript errors in POS routes
      };
    }
  }
}

/**
 * 1. Primary Authentication & Tenant Context Middleware
 * Verifies JWT and forces the request tenantId to match the cryptographically signed token.
 * Never trusts the browser's x-tenant-id header blindly.
 */
export const requireEnterpriseContext = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or malformed authorization token' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET) as any;

    // Attach secure context to request
    req.user = {
      userId: decoded.userId,
      tenantId: decoded.tenantId,
      branchId: decoded.branchId,
      role: decoded.role,
      terminalId: req.headers['x-terminal-id'] ? parseInt(req.headers['x-terminal-id'] as string) : undefined
    };

    // Override browser-supplied body parameters with secure token data to prevent tenant hopping
    if (!req.body) req.body = {};
    req.body.tenantId = decoded.tenantId;
    req.body.branchId = decoded.branchId;
    req.body.userId = decoded.userId;

    // Optional POS terminal check (Terminals are physical devices, so headers are fine here)
    if (req.headers['x-terminal-id']) {
      req.body.terminalId = parseInt(req.headers['x-terminal-id'] as string);
    }

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
};

/**
 * 2. Role-Based Access Control (RBAC) Generator
 * Wraps routes to ensure only specific roles can execute them.
 */
export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required for role verification' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ error: `Access denied. Requires one of: ${allowedRoles.join(', ')}` });
    }

    next();
  };
};