const prisma = require('../src/lib/prisma');
const rewardProducts = require('./rewardProducts');

async function seedRewardProducts() {
  const seller = await prisma.user.findFirst({ where: { role: 'B2B_BUYER' } });
  if (!seller) {
    throw new Error('Tidak ada akun seller B2B. Buat akun seller sebelum menjalankan seed reward products.');
  }

  for (const product of rewardProducts) {
    const { id, ...productData } = product;
    await prisma.product.upsert({
      where: { id },
      create: { id, ...productData, seller_id: seller.id },
      update: { ...productData, seller_id: seller.id },
    });
    console.log(`Seeded ${product.item_type}: ${product.name}`);
  }
}

seedRewardProducts()
  .catch((error) => {
    console.error('Reward product seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
