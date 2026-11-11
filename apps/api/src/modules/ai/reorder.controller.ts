// reorder.controller.ts
import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const recommendations = await db.select({
      id: schema.aiRecommendations.id,
      medicineName: schema.medicines.medicineName,
      suggestedQuantity: schema.aiRecommendations.suggestedQuantity,
      confidenceScore: schema.aiRecommendations.confidenceScore,
      explanation: schema.aiRecommendations.explanation,
      status: schema.aiRecommendations.status
    })
    .from(schema.aiRecommendations)
    .innerJoin(schema.medicines, eq(schema.aiRecommendations.medicineId, schema.medicines.id))
    .where(eq(schema.aiRecommendations.tenantId, tenantId))
    .orderBy(desc(schema.aiRecommendations.createdAt));

    return res.json(recommendations);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch reorder suggestions' });
  }
}