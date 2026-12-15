const assert = require('node:assert/strict');
const test = require('node:test');
const { createLocationReply, sanitizeMapStations } = require('../src/lib/chatLocations');
const { analyzeWasteImage, processChat } = require('../src/controllers/chatController');

const stations = [
  {
    rwCode: '01',
    rw: 'RW 01',
    name: 'Pos Eco-Drop RW 01',
    areaLabel: 'Menteng Dalam, Tebet',
    address: 'Lapangan Serbaguna RW 01, Tebet',
    status: 'OPEN',
    schedule: 'Sabtu 08.00 - 12.00 WIB',
  },
  {
    rwCode: '02',
    rw: 'RW 02',
    name: 'Bank Sampah Melati RW 02',
    areaLabel: 'Pancoran',
    address: 'Posyandu Terpadu RW 02, Pancoran',
    status: 'CLOSED',
    schedule: 'Setiap Sabtu 08.00 - 13.00 WIB',
  },
];

test('location replies ask for an area without dumping every station by default', () => {
  const reply = createLocationReply('Di mana lokasi Pos RW?', null, stations);

  assert.match(reply, /Sebutkan RW atau kelurahanmu/);
  assert.doesNotMatch(reply, /Alamat: Lapangan Serbaguna/);
  assert.doesNotMatch(reply, /Alamat: Posyandu Terpadu/);
});

test('location replies recommend the explicit RW ahead of the saved profile RW', () => {
  const profileReply = createLocationReply('Di mana lokasi Pos RW?', '02', stations);
  const reply = createLocationReply('Saya tinggal di RW 01, posnya di mana?', '02', stations);

  assert.match(profileReply, /RW profil kamu \(RW 02\)/);
  assert.match(reply, /RW yang kamu sebutkan \(RW 01\)/);
  assert.match(reply, /Lapangan Serbaguna RW 01, Tebet/);
  assert.doesNotMatch(reply, /Bank Sampah Melati RW 02/);
});

test('location replies match a named area and validate incoming map entries', () => {
  const reply = createLocationReply('Saya tinggal di Tebet', null, stations);
  const safeStations = sanitizeMapStations([...stations, { rwCode: '99', name: 'Invalid' }]);

  assert.match(reply, /area yang kamu sebutkan \(Tebet\)/);
  assert.equal(safeStations.length, 2);
});

test('all-stations requests list the map locations and invalid RW requests explain available coverage', () => {
  const allReply = createLocationReply('Tampilkan semua lokasi Pos RW', null, stations);
  const missingReply = createLocationReply('Di mana Pos RW 09?', null, stations);

  assert.match(allReply, /RW 01 - Pos Eco-Drop RW 01/);
  assert.match(allReply, /RW 02 - Bank Sampah Melati RW 02/);
  assert.match(missingReply, /belum menemukan data untuk RW 09/);
  assert.match(missingReply, /RW 01, RW 02/);
});

test('chat endpoint answers location questions directly from the supplied map stations', async () => {
  let responseBody;
  const response = {
    json(body) {
      responseBody = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  };

  await processChat({
    body: {
      message: 'Di mana Pos RW?',
      userRw: '02',
      stations,
    },
  }, response);

  assert.equal(responseBody.success, true);
  assert.equal(responseBody.data.engine, 'ecohub-pos-rw-map');
  assert.match(responseBody.data.reply, /RW profil kamu \(RW 02\)/);
  assert.doesNotMatch(responseBody.data.reply, /Semua lokasi Pos RW/);
});

test('AI waste scanner endpoint is disabled by default without processing the image', async () => {
  let responseBody;
  const response = {
    json(body) {
      responseBody = body;
      return this;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
  };
  const previousEnabledValue = process.env.AI_WASTE_SCANNER_ENABLED;
  delete process.env.AI_WASTE_SCANNER_ENABLED;

  try {
    await analyzeWasteImage({ body: { image_base64: 'unused' } }, response);
  } finally {
    if (previousEnabledValue === undefined) {
      delete process.env.AI_WASTE_SCANNER_ENABLED;
    } else {
      process.env.AI_WASTE_SCANNER_ENABLED = previousEnabledValue;
    }
  }

  assert.equal(response.statusCode, 503);
  assert.equal(responseBody.success, false);
  assert.match(responseBody.message, /sementara dinonaktifkan/);
});
