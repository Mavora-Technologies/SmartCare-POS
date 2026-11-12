import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getRoles(req: Request, res: Response) {
  try {
    const tenantId = req.body?.tenantId || req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const tenantRoles = await db.select()
      .from(schema.roles)
      .where(eq(schema.roles.tenantId, tenantId))
      .orderBy(desc(schema.roles.createdAt));

    const allPermissions = await db.select().from(schema.rolePermissions);

    const rolesWithPermissions = tenantRoles.map(role => ({
      ...role,
      permissions: allPermissions.filter((p: any) => p.roleId === role.id)
    }));

    return res.json(rolesWithPermissions);
  } catch (error: any) {
    console.error('FETCH ROLES ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch roles.' });
  }
}

export async function createRole(req: Request, res: Response) {
  try {
    const tenantId = req.body?.tenantId || req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.body?.userId || req.user?.userId || 1;
    const branchId = req.body?.branchId || Number(req.headers['x-branch-id']) || 1;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const { roleName, roleSlug, description, selectedPermissions } = req.body;
    if (!roleName || !roleSlug) {
      return res.status(400).json({ error: 'Role title and system identifier slug are required.' });
    }

    let newRole: any;

    await db.transaction(async (tx) => {
      // Cast values as any to bypass stale generated client type caches if needed
      const [roleInsert] = await tx.insert(schema.roles).values({
        tenantId,
        roleName,
        roleSlug: roleSlug.toUpperCase().trim(),
        description: description || '',
        isActive: true
      } as any).returning();

      newRole = roleInsert;

      if (selectedPermissions && Array.isArray(selectedPermissions)) {
        const permValues = selectedPermissions.map((key: string) => ({
          roleId: newRole.id,
          permissionKey: key,
          isEnabled: true,
        }));
        
        if (permValues.length > 0) {
          await tx.insert(schema.rolePermissions).values(permValues as any);
        }
      }

      await recordAuditLog({
        tenantId,
        branchId,
        userId: Number(userId),
        action: 'CREATE',
        recordType: 'ROLE_RBAC',
        recordId: newRole.id,
        details: { roleName, roleSlug }
      } as any);
    });

    return res.status(201).json({ success: true, role: newRole });
  } catch (error: any) {
    console.error('CREATE ROLE ERROR:', error);
    return res.status(500).json({ error: 'Failed to provision security profile.' });
  }
}

export async function updateRole(req: Request, res: Response) {
  try {
    const tenantId = req.body?.tenantId || req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.body?.userId || req.user?.userId || 1;
    const branchId = req.body?.branchId || Number(req.headers['x-branch-id']) || 1;
    const { id } = req.params;
    const roleId = Number(id);

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const { roleName, roleSlug, description, selectedPermissions } = req.body;

    await db.transaction(async (tx) => {
      await tx.update(schema.roles)
        .set({ roleName, roleSlug, description } as any)
        .where(eq(schema.roles.id, roleId));

      await tx.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, roleId));

      if (selectedPermissions && Array.isArray(selectedPermissions)) {
        const permValues = selectedPermissions.map((key: string) => ({
          roleId,
          permissionKey: key,
          isEnabled: true,
        }));

        if (permValues.length > 0) {
          await tx.insert(schema.rolePermissions).values(permValues as any);
        }
      }

      await recordAuditLog({
        tenantId,
        branchId,
        userId: Number(userId),
        action: 'UPDATE',
        recordType: 'ROLE_RBAC',
        recordId: roleId,
        details: { roleName, action: 'Updated custom role permissions matrix' }
      } as any);
    });

    return res.json({ success: true, message: 'Role updated successfully.' });
  } catch (error: any) {
    console.error('UPDATE ROLE ERROR:', error);
    return res.status(500).json({ error: 'Failed to update role.' });
  }
}