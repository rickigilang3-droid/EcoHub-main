const prisma = require('../lib/prisma');

// Get all addresses for logged in user
exports.getMyAddresses = async (req, res) => {
  try {
    const userId = req.user.id;
    const addresses = await prisma.userAddress.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' }
    });

    res.json({ success: true, data: addresses });
  } catch (error) {
    console.error('Error fetching addresses:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Add a new address
exports.addAddress = async (req, res) => {
  try {
    const userId = req.user.id;
    const { label, recipient, phone, full_address, lat, lng, is_primary, city_id, province_id } = req.body;

    const cleanLabel = String(label || '').trim();
    const cleanRecipient = String(recipient || '').trim();
    const cleanPhone = String(phone || '').trim();
    const cleanAddress = String(full_address || '').trim();
    const parsedLat = lat !== undefined && lat !== null && lat !== '' ? parseFloat(lat) : -6.200000;
    const parsedLng = lng !== undefined && lng !== null && lng !== '' ? parseFloat(lng) : 106.816666;

    const missing = [];
    if (!cleanLabel) missing.push('Label alamat');
    if (!cleanRecipient) missing.push('Nama penerima');
    if (!cleanPhone) missing.push('Nomor HP');
    if (!cleanAddress) missing.push('Alamat lengkap');

    if (missing.length > 0) {
      return res.status(400).json({
        success: false,
        message: `Kolom wajib belum diisi: ${missing.join(', ')}`,
      });
    }

    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      return res.status(400).json({
        success: false,
        message: 'Koordinat lokasi peta tidak valid. Silakan pilih titik di peta atau nyalakan GPS.',
      });
    }

    // If this is set as primary, unset other primary addresses
    if (is_primary) {
      await prisma.userAddress.updateMany({
        where: { user_id: userId, is_primary: true },
        data: { is_primary: false }
      });
    }

    const newAddress = await prisma.userAddress.create({
      data: {
        user_id: userId,
        label: cleanLabel,
        recipient: cleanRecipient,
        phone: cleanPhone,
        full_address: cleanAddress,
        city_id: city_id ? String(city_id) : null,
        province_id: province_id ? String(province_id) : null,
        lat: parsedLat,
        lng: parsedLng,
        is_primary: Boolean(is_primary)
      }
    });

    res.status(201).json({ success: true, message: 'Alamat berhasil ditambahkan', data: newAddress });
  } catch (error) {
    console.error('Error adding address:', error);
    res.status(500).json({ success: false, message: 'Gagal menyimpan alamat di server' });
  }
};
