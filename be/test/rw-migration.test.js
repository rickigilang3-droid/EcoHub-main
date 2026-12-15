const test = require('node:test');
const assert = require('node:assert/strict');
const { ACTIVE_RW, normalizeRw, getRwStation } = require('../src/lib/rwStations');
const { migrateLegacyEvent, migrateLegacyLedger } = require('../src/lib/rwMigration');

test('active station is RW 04 at Menteng Rawa Jelawe', () => {
  assert.equal(ACTIVE_RW, '04');
  assert.equal(normalizeRw('05'), null);
  assert.match(getRwStation().address, /Menteng Rawa Jelawe/);
});

test('legacy B2B ledger requests migrate idempotently to the active RW station', () => {
  const legacyLedger = {
    requests: [
      {
        id: 'legacy',
        rw: '05',
        station_name: 'Pos Bank Sampah Digital RW 05 (Utama)',
        notes: 'Pickup Balai Warga RW 05',
      },
      {
        id: 'old-active-station',
        rw: '04',
        station_name: 'Hub Daur Ulang RW 04 Kuningan',
        notes: 'Pickup Taman Warga RW 04 Setiabudi',
      },
      {
        id: 'other-rw',
        rw: '02',
        station_name: 'Bank Sampah Melati RW 02',
        notes: 'Pickup RW 02',
      },
    ],
  };

  const first = migrateLegacyLedger(legacyLedger);
  const second = migrateLegacyLedger(first.ledger);

  assert.equal(first.migratedRequestCount, 2);
  assert.equal(first.ledger.requests[0].rw, '04');
  assert.equal(first.ledger.requests[0].station_name, getRwStation().stationName);
  assert.match(first.ledger.requests[0].notes, /RW 04/);
  assert.equal(first.ledger.requests[1].rw, '04');
  assert.equal(first.ledger.requests[1].station_name, getRwStation().stationName);
  assert.equal(first.ledger.requests[2].rw, '02');
  assert.equal(first.ledger.requests[2].station_name, 'Bank Sampah Melati RW 02');
  assert.equal(second.migratedRequestCount, 0);
});

test('legacy RW 05 event details point to the replacement station', () => {
  const migrated = migrateLegacyEvent({
    title: 'Aksi Bersih RW 05',
    description: 'Kegiatan warga RW 05',
    location: 'Balai Warga RW 05',
  });

  assert.equal(migrated.title, 'Aksi Bersih RW 04');
  assert.equal(migrated.description, 'Kegiatan warga RW 04');
  assert.match(migrated.location, /Menteng Rawa Jelawe/);
});
