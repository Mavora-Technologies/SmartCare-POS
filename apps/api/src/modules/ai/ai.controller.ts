import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export const getAIRecommendationsHandler = async (req: Request, res: Response) => {
  try {
    const currentTenantId = req.user?.tenantId;
    if (!currentTenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Fetch live AI recommendations from the database
    const tenantRecs = await db.select()
      .from(schema.aiRecommendations)
      .where(eq(schema.aiRecommendations.tenantId, currentTenantId))
      .orderBy(desc(schema.aiRecommendations.createdAt));
      
    return res.json(tenantRecs);
  } catch (error) {
    console.error('Error fetching AI insights:', error);
    return res.status(500).json({ error: 'Failed to fetch AI forecasting data' });
  }
};

export const approveAIRecommendationHandler = async (req: Request, res: Response) => {
  try {
    const currentTenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    if (!currentTenantId || !userId) return res.status(401).json({ error: 'Unauthorized tenant context' });
    
    const recId = parseInt(req.params.id as string, 10);

    // Secure database update locking the row to the specific tenant
    const [updatedRec] = await db.update(schema.aiRecommendations)
      .set({ 
        status: 'approved', 
      })
      .where(and(eq(schema.aiRecommendations.id, recId), eq(schema.aiRecommendations.tenantId, currentTenantId)))
      .returning();

    if (!updatedRec) {
      return res.status(404).json({ error: 'Recommendation not found or unauthorized.' });
    }

    // Insert the Human Governance Audit Log
    await db.insert(schema.aiApprovals).values({
      recommendationId: recId,
      reviewedBy: userId,
      actionTaken: 'approved',
      reviewNotes: 'Approved via Executive Dashboard'
    });

    return res.json({
      message: 'AI reorder recommendation successfully approved and logged.',
      recommendation: updatedRec
    });
  } catch (error) {
    console.error('Error approving recommendation:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};