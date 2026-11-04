import { Request, Response, NextFunction } from 'express';

export const requireEnterpriseContext = (req: Request, res: Response, next: NextFunction) => {
  const tenantId = req.headers['x-tenant-id'];
  const branchId = req.headers['x-branch-id'];
  
  if (!tenantId) return res.status(403).json({ error: 'Corporate tenant context missing.' });
  if (!branchId) return res.status(403).json({ error: 'Branch location context missing.' });

  if (!req.body) req.body = {};
  
  req.body.tenantId = parseInt(tenantId as string);
  req.body.branchId = parseInt(branchId as string);
  
  // Terminal ID is required for POS routes, optional for back-office admin
  if (req.headers['x-terminal-id']) {
    req.body.terminalId = parseInt(req.headers['x-terminal-id'] as string);
  }
  
  // Simulate active user session (Replace with actual JWT decoding later)
  req.body.userId = 1; 

  next();
};