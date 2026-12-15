const { ACTIVE_RW, getRwStation } = require('./rwStations');

const LEGACY_RW = '05';
const station = getRwStation(ACTIVE_RW);
const migratedLocation = `${station.stationName}, ${station.area}`;

function replaceLegacyRw(value) {
  return typeof value === 'string' ? value.replace(/\bRW\s*05\b/g, `RW ${ACTIVE_RW}`) : value;
}

function migrateLegacyB2BRequest(request) {
  const rw = String(request.rw || '').replace(/\D/g, '').padStart(2, '0');
  if (rw !== LEGACY_RW && rw !== ACTIVE_RW) return request;

  const migrated = {
    ...request,
    rw: ACTIVE_RW,
    station_name: station.stationName,
  };
  if (typeof request.notes === 'string') {
    migrated.notes = replaceLegacyRw(request.notes)
      .replace(/Balai Warga RW 04|Taman Warga RW 04(?: Setiabudi)?|Hub Daur Ulang RW 04 Kuningan|Hub RW 04 Kuningan/g, migratedLocation);
  }
  return migrated;
}

function migrateLegacyLedger(ledger) {
  let migratedRequestCount = 0;
  const requests = ledger.requests.map((request) => {
    const migrated = migrateLegacyB2BRequest(request);
    if (
      migrated.rw !== request.rw ||
      migrated.station_name !== request.station_name ||
      migrated.notes !== request.notes
    ) {
      migratedRequestCount += 1;
    }
    return migrated;
  });

  return {
    ledger: { ...ledger, requests },
    migratedRequestCount,
  };
}

function migrateLegacyEvent(event) {
  const migrated = {
    ...event,
    title: replaceLegacyRw(event.title),
    description: replaceLegacyRw(event.description),
    location: replaceLegacyRw(event.location),
  };
  if (
    typeof event.location === 'string' &&
    /Balai Warga RW 05|Hub Daur Ulang RW 04 Kuningan|Hub Daur Ulang RW 04.*RW 05/i.test(event.location)
  ) {
    migrated.location = station.address;
  }
  return migrated;
}

module.exports = {
  LEGACY_RW,
  migrateLegacyB2BRequest,
  migrateLegacyEvent,
  migrateLegacyLedger,
};
