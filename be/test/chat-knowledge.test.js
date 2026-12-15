const assert = require('node:assert/strict');
const test = require('node:test');
const { createChatReply, getChatIntent } = require('../src/lib/chatKnowledge');

const categories = [
  { id: 'pet', name: 'Plastik PET', point_per_kg: 17 },
  { id: 'oil', name: 'Minyak Jelantah', point_per_kg: 23 },
  { id: 'paper', name: 'Kardus / Kertas', point_per_kg: 9 },
];

const baseContext = {
  categories,
  products: [],
  events: [],
  stats: { rw: '04', totalWeightKg: 12.5, transactions: 4, pointsAwarded: 180 },
  sortingProfiles: {
    'Plastik PET': { tips: ['Kosongkan dan bilas botol.', 'Pisahkan tutup dan label.'] },
  },
};

test('chat answers use current category rates and estimate points from the entered weight', () => {
  const answer = createChatReply('Berapa poin minyak jelantah untuk 2 kg?', baseContext);

  assert.match(answer.reply, /Minyak Jelantah\*\*: 23 poin\/kg/);
  assert.match(answer.reply, /sekitar \*\*46 poin\*\* untuk 2 kg/);
  assert.doesNotMatch(answer.reply, /200 poin\/kg/);
});

test('chat distinguishes event schedules from Pos RW schedules', () => {
  assert.equal(getChatIntent('Jadwal kegiatan Volunteer Hub di mana?', categories), 'events');
  assert.equal(getChatIntent('Jadwal setor Pos RW 04 kapan?', categories), 'location');
});

test('all chat widget suggestions route to the intended answer category', () => {
  const suggestions = [
    ['Pos RW 04 buka kapan?', 'location'],
    ['Sampah apa saja yang diterima?', 'categories'],
    ['Bagaimana memilah botol PET?', 'sorting'],
    ['Berapa poin minyak jelantah per kg?', 'category_points'],
    ['Berapa nilai 1 Eco-Point?', 'point_value'],
    ['Cara bayar produk pakai poin?', 'redemption'],
    ['Produk apa yang tersedia?', 'products'],
    ['Ada kegiatan Volunteer Hub?', 'events'],
    ['Poin setoran saya belum masuk', 'personal_transaction'],
  ];

  for (const [question, expectedIntent] of suggestions) {
    assert.equal(getChatIntent(question, categories), expectedIntent, question);
  }
});

test('chat understands common informal ways to ask about points, orders, locations, and recycling', () => {
  const questions = [
    ['Jam operasional bank sampah RW 04?', 'location'],
    ['Botol PET harus dicuci dulu?', 'sorting'],
    ['Saya setor kemarin tapi poin belum bertambah', 'personal_transaction'],
    ['Saldo poin saya berapa?', 'personal_points'],
    ['Pesanan saya sudah sampai mana?', 'orders'],
    ['Berapa rupiah 500 poin?', 'point_conversion'],
    ['Berapa total sampah terkumpul?', 'community_stats'],
    ['Poin saya berapa?', 'personal_points'],
  ];

  for (const [question, expectedIntent] of questions) {
    assert.equal(getChatIntent(question, categories), expectedIntent, question);
  }
});

test('upcoming event answers show the actual schedule, venue, reward, and enrollment state', () => {
  const answer = createChatReply('Jadwal kegiatan Volunteer Hub?', {
    ...baseContext,
    events: [{
      title: 'Aksi Bersih RW 04',
      date: new Date('2026-12-04T08:00:00+07:00'),
      location: 'Menteng Rawa Jelawe, Kelurahan Pasar Manggis',
      reward_points: 100,
      max_attendees: 50,
      _count: { participants: 1 },
    }],
  });

  assert.match(answer.reply, /Aksi Bersih RW 04/);
  assert.match(answer.reply, /4 Desember 2026/);
  assert.match(answer.reply, /Menteng Rawa Jelawe/);
  assert.match(answer.reply, /100 Eco-Points/);
  assert.match(answer.reply, /49 dari 50 tempat tersisa/);
});

test('sorting questions give category-specific preparation advice', () => {
  const answer = createChatReply('Syarat setor botol plastik PET?', baseContext);

  assert.equal(answer.intent, 'sorting');
  assert.match(answer.reply, /Kosongkan dan bilas botol/);
  assert.match(answer.reply, /Pisahkan tutup dan label/);
});

test('scanner questions explain that AI scanning is disabled and give the manual alternative', () => {
  const answer = createChatReply('Bisa scan sampah di sini?', baseContext);

  assert.equal(answer.intent, 'scanner');
  assert.match(answer.reply, /Pemindai AI sementara dinonaktifkan/);
  assert.match(answer.reply, /petugas akan memilih kategori, menimbang/);
});

test('chat does not invent an available product when the catalog is empty', () => {
  const answer = createChatReply('Produk apa yang tersedia di Marketplace?', baseContext);

  assert.match(answer.reply, /Belum ada produk aktif dengan stok tersedia/);
});

test('chat explains configured point conversion without claiming a higher exchange rate', () => {
  const answer = createChatReply('Berapa rupiah nilai 2.000 Eco-Points?', baseContext);

  assert.match(answer.reply, /2\.000 Eco-Points = Rp200\.000/);
  assert.doesNotMatch(answer.reply, /Rp2\.000/);
});

test('redemption answers explain the exchange rate and the product-specific limits', () => {
  const answer = createChatReply('Cara bayar produk pakai poin?', baseContext);

  assert.match(answer.reply, /1 Eco-Point bernilai Rp100/);
  assert.match(answer.reply, /batas penukaran berbeda tiap produk/i);
  assert.match(answer.reply, /subsidi ongkir/);
});

test('certificate answers use the selected station PIC instead of a fixed signatory name', () => {
  const answer = createChatReply('Siapa penandatangan sertifikat?', {
    ...baseContext,
    userRw: '04',
    stations: [{
      rwCode: '04',
      rw: 'RW 04',
      name: 'Pos Bank Sampah Digital RW 04',
      picName: 'Dimas Pratama, S.Kom.',
    }],
  });

  assert.match(answer.reply, /Dimas Pratama, S\.Kom\./);
  assert.match(answer.reply, /kode\/QR/);
});

test('personal order and point-status questions do not invent account data', () => {
  const orderReply = createChatReply('Pesanan saya sudah dikemas belum?', baseContext);
  const pointReply = createChatReply('Kenapa poin saya belum masuk?', baseContext);
  const redemptionReply = createChatReply('Cara tukar Eco-Points?', baseContext);

  assert.equal(orderReply.intent, 'orders');
  assert.match(orderReply.reply, /Eco Marketplace/);
  assert.match(pointReply.reply, /belum bisa melihat transaksi akunmu/);
  assert.match(redemptionReply.reply, /batas penukaran berbeda tiap produk/i);
});

test('community totals include only the supplied validated aggregate', () => {
  const answer = createChatReply('Berapa total poin komunitas?', baseContext);

  assert.match(answer.reply, /RW 04/);
  assert.match(answer.reply, /12,5 kg/);
  assert.match(answer.reply, /180 Eco-Points/);
  assert.match(answer.reply, /hanya mencakup transaksi yang sudah divalidasi/);
});
