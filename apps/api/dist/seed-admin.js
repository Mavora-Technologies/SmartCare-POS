"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = require("./config/db");
const schema_1 = require("./db/schema");
const bcrypt_1 = __importDefault(require("bcrypt"));
async function seedAdmin() {
    try {
        // 1. Ensure a default tenant exists
        const existingTenants = await db_1.db.select().from(schema_1.tenants).limit(1);
        let currentTenantId = 1;
        if (existingTenants.length === 0) {
            const newTenant = await db_1.db.insert(schema_1.tenants).values({
                tradingName: 'SmartCare Main Branch',
                isActive: true
            }).returning();
            currentTenantId = newTenant[0].id;
            console.log('✅ Created default tenant.');
        }
        else {
            currentTenantId = existingTenants[0].id;
        }
        // 2. Hash the secure password
        const plainTextPassword = 'SmartCare@2026!';
        const hashedPassword = await bcrypt_1.default.hash(plainTextPassword, 10);
        // 3. Upsert admin user (Inserts if not exists, updates password if email already exists)
        await db_1.db.insert(schema_1.users).values({
            tenantId: currentTenantId,
            name: 'System Admin',
            email: 'admin@smartcare.co.ke',
            passwordHash: hashedPassword,
            role: 'admin'
        })
            .onConflictDoUpdate({
            target: schema_1.users.email,
            set: {
                passwordHash: hashedPassword,
                name: 'System Admin',
                role: 'admin'
            }
        });
        console.log('✅ Admin user successfully seeded/updated!');
        process.exit(0);
    }
    catch (error) {
        console.error('Seed error:', error);
        process.exit(1);
    }
}
seedAdmin();
