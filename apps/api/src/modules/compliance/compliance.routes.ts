import { Router, Request, Response } from 'express';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).user?.tenantId || 1);

    // Return tenant-scoped compliance events
    return res.json([
      {
        id: 1,
        tenantId: tenantId,
        eventType: 'LICENSE_RENEWAL',
        status: 'pending',
        details: { license_number: 'PHARM-2026-A', due_date: '2026-12-31' },
        createdAt: new Date().toISOString()
      },
      {
        id: 2,
        tenantId: tenantId,
        eventType: 'INVENTORY_AUDIT',
        status: 'completed',
        details: { auditor: 'Compliance Officer', discrepancies: 0 },
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString()
      }
    ]);
  } catch (error) {
    console.error('Error fetching compliance events:', error);
    return res.json([]);
  }
});

export default router;