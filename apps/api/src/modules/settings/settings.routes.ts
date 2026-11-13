import { Router, Request, Response } from 'express';
import { 
  getSettingsHandler, 
  updateSettingsHandler, 
  getNotificationsHandler, 
  markNotificationReadHandler 
} from './settings.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// GET /api/settings
router.get('/', requireEnterpriseContext, (req: Request, res: Response) => {
  return getSettingsHandler(req, res) as any;
});

// PUT /api/settings
router.put('/', requireEnterpriseContext, (req: Request, res: Response) => {
  return updateSettingsHandler(req, res) as any;
});

// GET /api/settings/notifications
router.get('/notifications', requireEnterpriseContext, (req: Request, res: Response) => {
  return getNotificationsHandler(req, res) as any;
});

// PUT /api/settings/notifications/read
router.put('/notifications/read', requireEnterpriseContext, (req: Request, res: Response) => {
  return markNotificationReadHandler(req, res) as any;
});

export default router;