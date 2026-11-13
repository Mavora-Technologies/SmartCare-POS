import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';

export async function getHandovers(req: Request, res: Response) {
  try {
    const { tenantId, branchId } = req.body;
    // Native query mapping to grab names of both employees
    const handovers = await db.execute(`
      SELECT h.*, 
             e1.first_name as out_first, e1.last_name as out_last,
             e2.first_name as in_first, e2.last_name as in_last
      FROM shift_handovers h
      JOIN employees e1 ON h.outgoing_employee_id = e1.id
      JOIN employees e2 ON h.incoming_employee_id = e2.id
      WHERE h.tenant_id = ${tenantId} AND h.branch_id = ${branchId}
      ORDER BY h.handover_time DESC
    `);
    return res.json({ handovers: handovers.rows });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch handovers' });
  }
}

export async function createHandover(req: Request, res: Response) {
  try {
    const { tenantId, branchId, outgoingEmployeeId, incomingEmployeeId, cashBalanceTransferred, operationalNotes } = req.body;
    const [handover] = await db.insert(schema.shiftHandovers).values({
      tenantId, branchId, outgoingEmployeeId, incomingEmployeeId,
      cashBalanceTransferred, operationalNotes
    }).returning();
    return res.status(201).json({ success: true, handover });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to record handover' });
  }
}