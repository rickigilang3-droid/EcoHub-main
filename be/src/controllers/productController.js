const prisma = require('../lib/prisma');
const jwt = require('jsonwebtoken');
const { getEconomyHealth, getUserQuotaUsage, isFullRedemptionAllowed } = require('../lib/pointEconomy');

function extractOptionalUserId(req) {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return null;
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.id || null;
  } catch {
    return null;
  }
}

// GET /api/products — Daftar produk aktif + status ekonomi poin & kuota
const getProducts = async (req, res) => {
  try {
    const { page = 1, limit = 12, search = '', item_type } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const itemTypeFilter = item_type === 'REWARDS'
      ? { in: ['GROCERY', 'VOUCHER'] }
      : (['PRODUCT', 'GROCERY', 'VOUCHER'].includes(item_type) ? item_type : undefined);
    
    const whereClause = {
      is_active: true,
      ...(itemTypeFilter ? { item_type: itemTypeFilter } : {}),
      ...(search ? { name: { contains: search, mode: 'insensitive' } } : {})
    };

    const optionalUserId = extractOptionalUserId(req);

    const [products, total, economy, userQuota] = await Promise.all([
      prisma.product.findMany({
        where: whereClause,
        include: {
          seller: { select: { id: true, name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.product.count({ where: whereClause }),
      getEconomyHealth().catch((err) => {
        console.warn('getEconomyHealth fallback:', err?.message || err);
        return null;
      }),
      getUserQuotaUsage(optionalUserId).catch((err) => {
        console.warn('getUserQuotaUsage fallback:', err?.message || err);
        return null;
      }),
    ]);

    const enrichedProducts = products.map((p) => ({
      ...p,
      allow_full_redemption: isFullRedemptionAllowed(p),
    }));
    
    res.json({
      success: true,
      data: {
        products: enrichedProducts,
        economy,
        user_quota: userQuota,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    console.error('Get products error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/products/:id — Detail produk + aturan penukaran & kuota
const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    const optionalUserId = extractOptionalUserId(req);
    
    const [product, economy, userQuota] = await Promise.all([
      prisma.product.findUnique({
        where: { id },
        include: {
          seller: { select: { id: true, name: true } },
        },
      }),
      getEconomyHealth().catch((err) => {
        console.warn('getEconomyHealth fallback:', err?.message || err);
        return null;
      }),
      getUserQuotaUsage(optionalUserId).catch((err) => {
        console.warn('getUserQuotaUsage fallback:', err?.message || err);
        return null;
      }),
    ]);
    
    if (!product) {
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    }
    
    res.json({
      success: true,
      data: {
        ...product,
        allow_full_redemption: isFullRedemptionAllowed(product),
        economy,
        user_quota: userQuota,
      },
    });
  } catch (error) {
    console.error('Get product error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/products — Buat produk baru (B2B/Admin)
const createProduct = async (req, res) => {
  try {
    const sellerId = req.user.id;
    const {
      name, description, price_idr, max_point_discount,
      eco_badge_desc, image_url, stock, item_type,
      carbon_saved_kg, plastic_saved_kg, impact_desc,
    } = req.body;
    
    if (!name || !description || !price_idr) {
      return res.status(400).json({ success: false, message: 'Nama, deskripsi, dan harga wajib diisi' });
    }
    if (item_type && !['PRODUCT', 'GROCERY', 'VOUCHER'].includes(item_type)) {
      return res.status(400).json({ success: false, message: 'Jenis produk tidak valid' });
    }
    
    const product = await prisma.product.create({
      data: {
        seller_id: sellerId,
        name,
        description,
        price_idr: parseInt(price_idr),
        item_type: item_type || 'PRODUCT',
        max_point_discount: parseInt(max_point_discount) || 0,
        eco_badge_desc: eco_badge_desc || null,
        image_url: image_url || null,
        stock: parseInt(stock) || 0,
        carbon_saved_kg: carbon_saved_kg ? parseFloat(carbon_saved_kg) : null,
        plastic_saved_kg: plastic_saved_kg ? parseFloat(plastic_saved_kg) : null,
        impact_desc: impact_desc || null,
      },
      include: {
        seller: { select: { id: true, name: true } },
      },
    });
    
    res.status(201).json({
      success: true,
      message: 'Produk berhasil ditambahkan',
      data: product,
    });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/products/:id — Update produk
const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const sellerId = req.user.id;
    
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan' });
    }
    if (existing.seller_id !== sellerId && req.user.role !== 'ADMIN_RW') {
      return res.status(403).json({ success: false, message: 'Tidak memiliki akses untuk mengubah produk ini' });
    }
    
    const updateData = {};
    const fields = ['name', 'description', 'price_idr', 'max_point_discount', 'item_type', 'eco_badge_desc', 'image_url', 'stock', 'is_active', 'carbon_saved_kg', 'plastic_saved_kg', 'impact_desc'];
    if (req.body.item_type !== undefined && !['PRODUCT', 'GROCERY', 'VOUCHER'].includes(req.body.item_type)) {
      return res.status(400).json({ success: false, message: 'Jenis produk tidak valid' });
    }
    fields.forEach(field => {
      if (req.body[field] !== undefined) {
        if (['price_idr', 'max_point_discount', 'stock'].includes(field)) {
          updateData[field] = parseInt(req.body[field]);
        } else if (['carbon_saved_kg', 'plastic_saved_kg'].includes(field)) {
          updateData[field] = req.body[field] ? parseFloat(req.body[field]) : null;
        } else {
          updateData[field] = req.body[field];
        }
      }
    });
    
    const product = await prisma.product.update({
      where: { id },
      data: updateData,
      include: { seller: { select: { id: true, name: true } } },
    });
    
    res.json({ success: true, message: 'Produk berhasil diperbarui', data: product });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

module.exports = { getProducts, getProductById, createProduct, updateProduct };
