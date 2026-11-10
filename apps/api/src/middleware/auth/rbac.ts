import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET && process.env.NODE_ENV === 'production') {
  throw new Error('CRITICAL: JWT_SECRET environment variable is missing in production.');
}

export const requireEnterpriseContext = (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Missing or malformed authorization token. Access denied.' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET || 'smartcare-secure-jwt-production-secret-key') as any;

    if (!decoded.tenantId || !decoded.userId) {
      return res.status(401).json({ error: 'Invalid token payload: missing tenant or user context.' });
    }

    // Attach strongly-typed verified context to req.user (defined in express.d.ts)
    req.user = {
      userId: Number(decoded.userId),
      tenantId: Number(decoded.tenantId),
      branchId: Number(decoded.branchId || req.headers['x-branch-id']),
      role: decoded.role,
      terminalId: req.headers['x-terminal-id'] ? Number(req.headers['x-terminal-id']) : undefined
    };

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !req.user.role) {
      return res.status(401).json({ error: 'Authentication required for role verification.' });
    }
    if (!allowedRoles.includes(req.user.role.toLowerCase())) {
      return res.status(403).json({ error: `Access denied. Requires one of: ${allowedRoles.join(', ')}.` });
    }
    next();
  };
};