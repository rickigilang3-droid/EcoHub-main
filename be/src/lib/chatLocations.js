const { normalizeRw } = require('./rwStations');

const STATUS_LABELS = {
  OPEN: 'Buka setoran',
  FULL_READY_B2B: 'Buka setoran · Siap pickup B2B',
  CLOSED: 'Tutup',
};

function readText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function sanitizeMapStations(input) {
  if (!Array.isArray(input)) return [];

  return input.slice(0, 20).flatMap((station) => {
    if (typeof station !== 'object' || station === null) return [];

    const rwCode = normalizeRw(station.rwCode || station.rw);
    const name = readText(station.name, 120);
    const address = readText(station.address, 240);
    const schedule = readText(station.schedule, 120);
    const picName = readText(station.pic_name || station.picName, 120);
    if (!rwCode || !name || !address || !schedule) return [];

    const status = Object.hasOwn(STATUS_LABELS, station.status) ? station.status : null;
    const areaLabel = readText(station.areaLabel, 120);
    const nearbyAreas = areaLabel
      .split(',')
      .map((area) => area.trim())
      .filter((area) => area.length > 3 && !/balai warga|jakarta|dki/i.test(area));

    return [{
      rwCode,
      rw: `RW ${rwCode}`,
      name,
      address,
      schedule,
      picName,
      status,
      nearbyAreas,
    }];
  });
}

function getPreferredStation(message, userRw, stations) {
  const mentionedRw = message.match(/\bRW\s*0?(\d{1,2})\b/i);
  if (mentionedRw) {
    const rwCode = normalizeRw(mentionedRw[1]);
    return rwCode ? stations.find((station) => station.rwCode === rwCode) || null : null;
  }

  const normalizedMessage = message.toLocaleLowerCase('id-ID');
  const areaMatches = stations.filter((station) =>
    station.nearbyAreas.some((area) => normalizedMessage.includes(area.toLocaleLowerCase('id-ID')))
  );
  if (areaMatches.length === 1) return areaMatches[0];
  if (areaMatches.length > 1) return null;

  const profileRw = normalizeRw(userRw);
  return profileRw ? stations.find((station) => station.rwCode === profileRw) || null : null;
}

function formatStation(station) {
  const status = station.status ? STATUS_LABELS[station.status] : 'Status belum tersedia';
  const scheduleLabel = station.status === 'CLOSED' ? 'Jadwal berikutnya' : 'Jadwal';
  return `**${station.rw} - ${station.name}**\nAlamat: ${station.address}\n${scheduleLabel}: ${station.schedule}\nStatus pada peta: ${status}`;
}

function isRequestForAllStations(message) {
  const mentionsSpecificRw = /\bRW\s*0?\d{1,2}\b/i.test(message);
  return /\b(semua|seluruh)\b/i.test(message) ||
    (/\bdaftar\b/i.test(message) && !mentionsSpecificRw) ||
    (/\b(tampilkan|sebutkan|lihat)\b.*\b(peta|pos|lokasi)\b/i.test(message) && !mentionsSpecificRw);
}

function createLocationReply(message, userRw, mapStations) {
  const stations = sanitizeMapStations(mapStations);
  if (stations.length === 0) {
    return 'Data lokasi Pos RW dari peta belum tersedia. Coba muat ulang halaman, atau sebutkan RW/area tempat tinggalmu.';
  }

  if (isRequestForAllStations(message)) {
    const stationLines = stations.map((station) => `- ${formatStation(station)}`).join('\n');
    return `**Lokasi Pos RW pada peta:**\n${stationLines}\n\nSebutkan RW atau kelurahanmu jika ingin saya pilihkan pos yang sesuai.`;
  }

  const mentionedRw = message.match(/\bRW\s*0?(\d{1,2})\b/i);
  if (mentionedRw && !normalizeRw(mentionedRw[1])) {
    const availableRws = stations.map((station) => station.rw).join(', ');
    return `Saya belum menemukan data untuk RW ${mentionedRw[1].padStart(2, '0')} di peta. RW yang tersedia: ${availableRws}. Sebutkan RW atau kelurahan yang dimaksud.`;
  }

  const normalizedMessage = message.toLocaleLowerCase('id-ID');
  const areaMatches = stations.filter((station) =>
    station.nearbyAreas.some((area) => normalizedMessage.includes(area.toLocaleLowerCase('id-ID')))
  );
  if (!mentionedRw && areaMatches.length > 1) {
    return 'Nama area yang kamu sebutkan cocok dengan beberapa pos. Sebutkan RW agar saya bisa memilih lokasi yang tepat.';
  }

  const preferredStation = getPreferredStation(message, userRw, stations);
  if (preferredStation) {
    const mentionedArea = preferredStation.nearbyAreas.find((area) =>
      normalizedMessage.includes(area.toLocaleLowerCase('id-ID'))
    );
    const source = mentionedRw
      ? `RW yang kamu sebutkan (${preferredStation.rw})`
      : mentionedArea
        ? `area yang kamu sebutkan (${mentionedArea})`
        : `RW profil kamu (${preferredStation.rw})`;
    const locationNote = /\b(terdekat|dekat saya|sekitar saya)\b/i.test(message)
      ? '\n\nPilihan ini berdasarkan RW/area, bukan pelacakan GPS.'
      : '';
    return `📍 Berdasarkan ${source}:\n${formatStation(preferredStation)}${locationNote}`;
  }

  const availableRws = stations.map((station) => station.rw).join(', ');
  return `Saya belum bisa memilihkan Pos RW tanpa mengetahui area tempat tinggalmu. Sebutkan RW atau kelurahanmu. RW yang tersedia di peta: ${availableRws}.`;
}

module.exports = {
  createLocationReply,
  sanitizeMapStations,
};
