require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');

function resolveTransactionPoolUrl(rawUrl) {
  if (!rawUrl) return rawUrl;
  try {
    const parsed = new URL(rawUrl);
    // Supabase Session Pooler (:5432) limits total clients to 15; enforce Transaction Pooler (:6543) for serverless
    if (parsed.hostname.endsWith('.pooler.supabase.com') && (!parsed.port || parsed.port === '5432')) {
      parsed.port = '6543';
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

const connectionString = resolveTransactionPoolUrl(process.env.DATABASE_URL || process.env.DIRECT_URL);

const globalForPrisma = globalThis;
const pool = globalForPrisma.__ecohubPgPool || new Pool({
  connectionString,
  max: process.env.VERCEL ? 2 : 5,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 10000,
  allowExitOnIdle: true,
});

const adapter = new PrismaPg(pool);
const prisma = globalForPrisma.__ecohubPrisma || new PrismaClient({ adapter });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__ecohubPgPool = pool;
  globalForPrisma.__ecohubPrisma = prisma;
} else {
  globalForPrisma.__ecohubPgPool = pool;
  globalForPrisma.__ecohubPrisma = prisma;
}

module.exports = prisma;
