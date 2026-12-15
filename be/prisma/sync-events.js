require('dotenv').config();
const prisma = require('../src/lib/prisma');
const volunteerEvents = require('./volunteerEvents');

async function syncEvents() {
  console.log('📅 Syncing upcoming Volunteer Hub events (safe Event-only sync)...');

  for (const ev of volunteerEvents) {
    const legacyTitle = ev.title.replace(/RW 04/g, 'RW 05');
    const existing = await prisma.event.findFirst({
      where: { title: { in: [ev.title, legacyTitle] } },
    });

    if (!existing) {
      await prisma.event.create({ data: ev });
      console.log(`  ✅ Created event: ${ev.title} (${ev.date.toISOString()})`);
    } else {
      await prisma.event.update({
        where: { id: existing.id },
        data: ev,
      });
      console.log(`  🔄 Synced event: ${ev.title} (${ev.date.toISOString()})`);
    }
  }

  console.log('\n✅ Event sync complete (user accounts & other tables untouched).');
}

syncEvents()
  .catch((err) => {
    console.error('❌ Event sync failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
