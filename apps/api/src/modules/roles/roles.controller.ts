import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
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
      permissions: allPermissions.filter(p => p.roleId === role.id)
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

    const { roleName, description, permissions } = req.body;
    if (!roleName) return res.status(400).json({ error: 'Role name is required.' });

    let newRole: any;

    await db.transaction(async (tx) => {
      const [roleInsert] = await tx.insert(schema.roles).values({
        tenantId,
        roleName,
        description: description || '',
        isActive: true
      }).returning();

      newRole = roleInsert;

      if (permissions && Array.isArray(permissions)) {
        const permValues = permissions.map((p: any) => ({
          roleId: newRole.id,
          moduleName: p.moduleName,
          canCreate: !!p.canCreate,
          canRead: !!p.canRead,
          canUpdate: !!p.canUpdate,
          canDelete: !!p.canDelete,
          canApprove: !!p.canApprove,
          canExport: !!p.canExport,
        }));
        await tx.insert(schema.rolePermissions).values(permValues);
      }

      await recordAuditLog({
        tenantId,
        branchId,
        userId: Number(userId),
        action: 'CREATE',
        recordType: 'ROLE_RBAC',
        recordId: newRole.id,
        details: { roleName }
      } as any);
    });

    return res.status(201).json({ success: true, role: newRole });
  } catch (error: any) {
    console.error('CREATE ROLE ERROR:', error);
    return res.status(500).json({ error: 'Failed to create role.' });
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

    const { roleName, description, permissions } = req.body;

    await db.transaction(async (tx) => {
      await tx.update(schema.roles)
        .set({ roleName, description } as any)
        .where(and(eq(schema.roles.id, roleId), eq(schema.roles.tenantId, tenantId)));

      // Refresh permissions matrix
      await tx.delete(schema.rolePermissions).where(eq(schema.rolePermissions.roleId, roleId));

      if (permissions && Array.isArray(permissions)) {
        const permValues = permissions.map((p: any) => ({
          roleId,
          moduleName: p.moduleName,
          canCreate: !!p.canCreate,
          canRead: !!p.canRead,
          canUpdate: !!p.canUpdate,
          canDelete: !!p.canDelete,
          canApprove: !!p.canApprove,
          canExport: !!p.canExport,
        }));
        await tx.insert(schema.rolePermissions).values(permValues);
      }

      await recordAuditLog({
        tenantId,
        branchId,
        userId: Number(userId),
        action: 'UPDATE',
        recordType: 'ROLE_RBAC',
        recordId: roleId,
        details: { roleName, action: 'Updated role permissions matrix' }
      } as any);
    });

    return res.json({ success: true, message: 'Role updated successfully.' });
  } catch (error: any) {
    console.error('UPDATE ROLE ERROR:', error);
    return res.status(500).json({ error: 'Failed to update role.' });
  }
}