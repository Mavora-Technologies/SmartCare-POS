"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const db_1 = require("./config/db"); // Adjust path if needed
const schema_1 = require("./db/schema"); // Adjust path to your schema
const drizzle_orm_1 = require("drizzle-orm");
const bcrypt_1 = __importDefault(require("bcrypt"));
async function setupAdmin() {
    try {
        const plainTextPassword = 'SmartCare@2026!';
        const hashedPassword = await bcrypt_1.default.hash(plainTextPassword, 10);
        await db_1.db.update(schema_1.users)
            .set({ passwordHash: hashedPassword })
            .where((0, drizzle_orm_1.eq)(schema_1.users.email, 'admin@smartcare.co.ke'));
        console.log('✅ Admin password securely updated!');
        process.exit(0);
    }
    catch (error) {
        console.error('Error updating password:', error);
        process.exit(1);
    }
}
setupAdmin();
