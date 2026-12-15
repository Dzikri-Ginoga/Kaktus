import { db } from './src/lib/db.js';

async function test() {
  try {
    const reports = await db.monitoringReport.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        attemptNumber: true,
        chainStatus: true,
        aiProcessed: true,
        createdAt: true,
      },
    });
    console.log('? Query berhasil!');
    console.log('Sample:', JSON.stringify(reports.slice(0, 2), null, 2));
  } catch (err) {
    console.error('? Query gagal:', err.message);
    process.exit(1);
  } finally {
    await db.\();
  }
}

test();
