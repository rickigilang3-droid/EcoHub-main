// Computes realistic environmental impact equivalents per waste material category.

function computeCategoryEnvironmentalImpact(categoryBreakdown = []) {
  let carbonSavedKg = 0;
  let plasticSavedKg = 0;
  let treesSaved = 0;
  let biofuelLiters = 0;

  for (const item of categoryBreakdown) {
    const weight = Number(item?.weight_kg) || 0;
    if (weight <= 0) continue;

    const name = String(item?.category_name || '').toLowerCase();

    if (name.includes('minyak') || name.includes('jelantah')) {
      carbonSavedKg += weight * 2.5;
      biofuelLiters += weight * 0.85;
    } else if (name.includes('e-waste') || name.includes('elektronik')) {
      carbonSavedKg += weight * 2.0;
      plasticSavedKg += weight * 0.2;
    } else if (name.includes('plastik') || name.includes('pet') || name.includes('hdpe')) {
      carbonSavedKg += weight * 1.5;
      plasticSavedKg += weight * 1.0;
    } else if (name.includes('kardus') || name.includes('kertas') || name.includes('karton')) {
      carbonSavedKg += weight * 0.9;
      treesSaved += weight * 0.02;
    } else if (name.includes('besi') || name.includes('logam') || name.includes('aluminium')) {
      carbonSavedKg += weight * 1.8;
    } else if (name.includes('kaca') || name.includes('beling')) {
      carbonSavedKg += weight * 0.3;
    } else {
      carbonSavedKg += weight * 1.0;
    }
  }

  return {
    carbon_saved_kg: Math.round(carbonSavedKg * 10) / 10,
    plastic_saved_kg: Math.round(plasticSavedKg * 10) / 10,
    trees_saved: Math.round(treesSaved * 10) / 10,
    biofuel_liters: Math.round(biofuelLiters * 10) / 10,
  };
}

module.exports = { computeCategoryEnvironmentalImpact };
