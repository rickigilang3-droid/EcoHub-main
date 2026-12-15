require('dotenv').config();
const fs = require('fs');
const path = require('path');
const prisma = require('../src/lib/prisma');
const { migrateLegacyEvent, migrateLegacyLedger } = require('../src/lib/rwMigration');

const ledgerPath = path.join(__dirname, 'b2b_ledger.json');
const shouldApply = process.argv.includes('--apply');

function readLedger() {
  if (!fs.existsSync(ledgerPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
  if (!parsed || !Array.isArray(parsed.requests)) {
    throw new Error(`Invalid B2B ledger format: ${ledgerPath}`);
  }
  return parsed;
}

function writeLedgerAtomically(ledger) {
  const temporaryPath = `${ledgerPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(ledger, null, 2), 'utf8');
  fs.renameSync(temporaryPath, ledgerPath);
}

async function main() {
  const usersToMove = await prisma.user.count({ where: { rw: '05' } });
  const events = await prisma.event.findMany({
    where: {
      OR: [
        { title: { contains: 'RW 05' } },
        { description: { contains: 'RW 05' } },
        { location: { contains: 'RW 05' } },
        { location: { contains: 'Hub Daur Ulang RW 04 Kuningan' } },
      ],
    },
  });
  const ledger = readLedger();
  const migratedLedger = ledger ? migrateLegacyLedger(ledger) : null;

  console.log(`Users assigned to RW 05: ${usersToMove}`);
  console.log(`Events to review: ${events.length}`);
  console.log(`B2B requests to migrate: ${migratedLedger?.migratedRequestCount || 0}`);

  if (!shouldApply) {
    console.log('Dry run only. Re-run with --apply to persist the migration.');
    return;
  }

  const migratedEvents = events.map((event) => ({
    id: event.id,
    ...migrateLegacyEvent(event),
  }));
  const movedUsers = await prisma.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { rw: '05' },
      data: { rw: '04' },
    });

    for (const event of migratedEvents) {
      await tx.event.update({
        where: { id: event.id },
        data: {
          title: event.title,
          description: event.description,
          location: event.location,
        },
      });
    }

    return result.count;
  });

  if (ledger && migratedLedger) {
    writeLedgerAtomically(migratedLedger.ledger);
  }

  console.log(`Migrated ${movedUsers} users and ${migratedEvents.length} events to RW 04.`);
  console.log(`Migrated ${migratedLedger?.migratedRequestCount || 0} B2B ledger requests.`);
}

main()
  .catch((error) => {
    console.error('RW migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
