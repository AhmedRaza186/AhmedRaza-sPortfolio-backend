import { PrismaClient } from '@prisma/client';

// Reuse one client per process (serverless warm instances, tsx watch reloads)
// so we don't open a new connection pool on every import.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const prisma = globalForPrisma.prisma ?? new PrismaClient();

globalForPrisma.prisma = prisma;

export default prisma;
