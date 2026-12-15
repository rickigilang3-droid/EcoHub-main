const prisma = require('../lib/prisma');
const crypto = require('crypto');
const { pointsRequiredForIdr, pointsToIdr, isDigitalVoucherItem } = require('../lib/ecoPoints');
const { calculateRedemption } = require('../lib/orderPricing');
const { getShippingRate, isSelfPickupCourier } = require('../lib/shippingRates');
const { validateQuotaAndBacking } = require('../lib/pointEconomy');
const { ACTIVE_RW, LOCK_ACTIVE_RW, normalizeRw, getRwStation } = require('../lib/rwStations');
const { getNextFulfillmentStatus } = require('../lib/orderStatus');

const parseNonNegativeInteger = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
};

const createVoucherCode = () => `SIM-ECO-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

const ALLOWED_PAYMENT_METHODS = ['QRIS', 'TUNAI', 'TRANSFER', 'EWALLET'];
const normalizePaymentMethod = (method, totalDue) => {
  if (totalDue <= 0) return 'ECO_POINTS';
  const upper = String(method || 'QRIS').toUpperCase();
  return ALLOWED_PAYMENT_METHODS.includes(upper) ? upper : 'QRIS';
};

const getAdminOrderScope = async (req, client = prisma) => {
  if (LOCK_ACTIVE_RW) {
    return { buyer: { is: { rw: ACTIVE_RW } } };
  }
  if (req.user.role === 'SUPER_ADMIN') return {};
  let adminRw = normalizeRw(req.user.rw);
  if (!adminRw) {
    const admin = await client.user.findUnique({
      where: { id: req.user.id },
      select: { rw: true },
    });
    adminRw = normalizeRw(admin?.rw);
  }
  return { buyer: { is: { rw: adminRw || ACTIVE_RW } } };
};

// POST /api/orders — Checkout pesanan
const createOrder = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { product_id, quantity = 1, points_used = 0, redeem_full = false, payment_method } = req.body;
    
    if (!product_id) {
      return res.status(400).json({ success: false, message: 'product_id wajib diisi' });
    }

    const qty = parseNonNegativeInteger(quantity);
    const requestedPoints = parseNonNegativeInteger(points_used);
    if (!qty || requestedPoints === null) {
      return res.status(400).json({ success: false, message: 'Jumlah produk dan poin harus berupa bilangan bulat yang valid' });
    }
    
    const product = await prisma.product.findUnique({ where: { id: product_id } });
    if (!product || !product.is_active) {
      return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau tidak aktif' });
    }
    
    if (product.stock < qty) {
      return res.status(400).json({ success: false, message: 'Stok tidak mencukupi' });
    }
    
    const buyer = await prisma.user.findUnique({ where: { id: buyerId } });
    if (!buyer) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    const redemption = calculateRedemption(product, qty, requestedPoints, redeem_full === true);
    if (redemption.error) {
      return res.status(400).json({ success: false, message: redemption.error });
    }
    if (buyer.eco_points < redemption.pointsUsed) {
      return res.status(400).json({ success: false, message: 'Poin Anda tidak mencukupi' });
    }

    const quotaCheck = await validateQuotaAndBacking(buyerId, [
      { product, order_type: product.item_type || 'PRODUCT', quantity: qty, points_used: redemption.pointsUsed },
    ]);
    if (quotaCheck.error) {
      return res.status(400).json({ success: false, message: quotaCheck.error });
    }

    const isVoucherOrder = isDigitalVoucherItem(product);
    const effectiveOrderType = isVoucherOrder ? 'VOUCHER' : (product.item_type || 'PRODUCT');
    const voucherCode = isVoucherOrder ? createVoucherCode() : null;
    const paymentMethod = normalizePaymentMethod(payment_method, redemption.finalPrice);
    const orderStatus = redemption.finalPrice === 0 ? (voucherCode ? 'COMPLETED' : 'PAID') : 'PENDING';
    const checkoutRef = `ECO-${paymentMethod}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const { order, remainingPoints } = await prisma.$transaction(async (transaction) => {
      const pointUpdate = await transaction.user.updateMany({
        where: { id: buyerId, eco_points: { gte: redemption.pointsUsed } },
        data: { eco_points: { decrement: redemption.pointsUsed } },
      });
      if (pointUpdate.count !== 1) {
        const error = new Error('Poin Anda berubah dan tidak lagi mencukupi');
        error.statusCode = 409;
        throw error;
      }

      const updatedBuyer = await transaction.user.findUnique({
        where: { id: buyerId },
        select: { eco_points: true },
      });

      const stockUpdate = await transaction.product.updateMany({
        where: { id: product_id, is_active: true, stock: { gte: qty } },
        data: { stock: { decrement: qty } },
      });
      if (stockUpdate.count !== 1) {
        const error = new Error('Stok produk berubah, silakan perbarui keranjang');
        error.statusCode = 409;
        throw error;
      }

      const createdOrder = await transaction.order.create({
        data: {
          buyer_id: buyerId,
          product_id,
          quantity: qty,
          points_used: redemption.pointsUsed,
          redeem_full: redeem_full === true,
          order_type: effectiveOrderType,
          voucher_code: voucherCode,
          checkout_reference: checkoutRef,
          status: orderStatus,
          final_price_idr: redemption.finalPrice,
        },
        include: {
          product: { select: { id: true, name: true, image_url: true, price_idr: true, item_type: true } },
        },
      });
      return { order: createdOrder, remainingPoints: updatedBuyer?.eco_points ?? 0 };
    });

    res.status(201).json({
      success: true,
      message: voucherCode
        ? 'Pesanan voucher simulasi berhasil dibuat.'
        : `Pesanan berhasil!${redemption.pointsUsed > 0 ? ` Diskon ${redemption.pointsUsed} poin diterapkan.` : ''}`,
      data: {
        ...order,
        payment_method: paymentMethod,
        remaining_eco_points: remainingPoints,
        original_price: redemption.totalPrice,
        point_discount: redemption.pointDiscount,
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error('Create order error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/orders/bulk — Checkout keranjang (multi-item)
const createBulkOrder = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { items } = req.body;
    
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Keranjang kosong' });
    }

    const buyer = await prisma.user.findUnique({ where: { id: buyerId } });
    if (!buyer) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }

    let totalPointsToDeduct = 0;
    let productsSubtotal = 0;
    let productPointsDiscount = 0;
    
    const productIds = items.map(i => i.product_id);
    if (productIds.some((id) => !id) || new Set(productIds).size !== productIds.length) {
      return res.status(400).json({ success: false, message: 'Setiap produk hanya boleh muncul satu kali di keranjang' });
    }

    const products = await prisma.product.findMany({
      where: { id: { in: productIds } }
    });

    const productMap = {};
    products.forEach(p => productMap[p.id] = p);

    const createdOrdersData = [];
    const voucherCodes = [];
    let hasPhysicalItems = false;

    for (const item of items) {
      const product = productMap[item.product_id];
      if (!product || !product.is_active) {
        return res.status(404).json({ success: false, message: `Produk dengan ID ${item.product_id} tidak ditemukan atau tidak aktif` });
      }
      
      const qty = parseNonNegativeInteger(item.quantity);
      if (!qty) {
        return res.status(400).json({ success: false, message: `Jumlah produk tidak valid untuk ${product.name}` });
      }
      if (product.stock < qty) {
        return res.status(400).json({ success: false, message: `Stok tidak mencukupi untuk ${product.name}` });
      }
      
      const requestedPoints = parseNonNegativeInteger(item.points_used || 0);
      if (requestedPoints === null) {
        return res.status(400).json({ success: false, message: `Jumlah poin tidak valid untuk ${product.name}` });
      }
      const isVoucher = isDigitalVoucherItem(product);
      if (isVoucher && qty !== 1) {
        return res.status(400).json({ success: false, message: 'Voucher simulasi hanya dapat ditebus satu per transaksi' });
      }

      const redemption = calculateRedemption(product, qty, requestedPoints, item.redeem_full === true);
      if (redemption.error) {
        return res.status(400).json({ success: false, message: redemption.error });
      }

      const voucherCode = isVoucher ? createVoucherCode() : null;
      if (voucherCode) voucherCodes.push({ product_name: product.name, code: voucherCode });
      if (!isVoucher) hasPhysicalItems = true;

      totalPointsToDeduct += redemption.pointsUsed;
      productsSubtotal += redemption.totalPrice;
      productPointsDiscount += redemption.pointDiscount;
      
      createdOrdersData.push({
        buyer_id: buyerId,
        product_id: product.id,
        quantity: qty,
        points_used: redemption.pointsUsed,
        redeem_full: item.redeem_full === true,
        order_type: isVoucher ? 'VOUCHER' : (product.item_type || 'PRODUCT'),
        voucher_code: voucherCode,
        final_price_idr: redemption.finalPrice,
        product,
      });
    }

    if (buyer.eco_points < totalPointsToDeduct) {
      return res.status(400).json({ success: false, message: 'Poin Anda tidak mencukupi untuk total pesanan ini' });
    }

    const quotaCheck = await validateQuotaAndBacking(buyerId, createdOrdersData);
    if (quotaCheck.error) {
      return res.status(400).json({ success: false, message: quotaCheck.error });
    }

    const requestedShippingCost = parseNonNegativeInteger(
      req.body.shipping_cost_idr ?? req.body.shipping_cost ?? 0,
    );
    const requestedShippingPoints = parseNonNegativeInteger(req.body.shipping_points_used || 0);
    if (requestedShippingCost === null || requestedShippingPoints === null) {
      return res.status(400).json({ success: false, message: 'Ongkir atau poin ongkir tidak valid' });
    }

    const shippingCost = hasPhysicalItems ? requestedShippingCost : 0;
    const shippingPointsUsed = hasPhysicalItems ? requestedShippingPoints : 0;
    if (shippingPointsUsed > pointsRequiredForIdr(shippingCost)) {
      return res.status(400).json({ success: false, message: 'Poin ongkir melebihi nilai ongkir' });
    }

    let shippingAddressId = null;
    let courier = null;
    let isSelfPickup = false;
    if (hasPhysicalItems) {
      shippingAddressId = req.body.shipping_address_id || null;
      courier = String(req.body.courier || '').trim().toUpperCase();
      isSelfPickup = isSelfPickupCourier(courier);

      if (!courier) {
        return res.status(400).json({ success: false, message: 'Metode pengiriman wajib dipilih untuk produk fisik' });
      }
      if (!isSelfPickup && !shippingAddressId) {
        return res.status(400).json({ success: false, message: 'Alamat pengiriman wajib dipilih untuk kurir instant' });
      }
      if (!getShippingRate(courier, shippingCost)) {
        return res.status(400).json({ success: false, message: 'Ongkir tidak sesuai dengan layanan pengiriman yang dipilih' });
      }
      if (isSelfPickup) {
        shippingAddressId = null;
      } else {
        const address = await prisma.userAddress.findFirst({
          where: { id: shippingAddressId, user_id: buyerId },
        });
        if (!address) {
          return res.status(400).json({ success: false, message: 'Alamat pengiriman tidak valid' });
        }
      }
    }

    totalPointsToDeduct += shippingPointsUsed;
    if (buyer.eco_points < totalPointsToDeduct) {
      return res.status(400).json({ success: false, message: 'Poin Anda tidak mencukupi untuk menukar produk dan ongkir' });
    }

    const shippingDiscount = Math.min(pointsToIdr(shippingPointsUsed), shippingCost);
    const totalDue = createdOrdersData.reduce((sum, order) => sum + order.final_price_idr, 0)
      + shippingCost - shippingDiscount;
    const paymentMethod = normalizePaymentMethod(req.body.payment_method, totalDue);
    const checkoutReference = `ECO-${paymentMethod}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    let shippingAssigned = false;
    const orderData = createdOrdersData.map(({ product, ...order }) => {
      const isVoucher = order.order_type === 'VOUCHER';
      const assignShipping = hasPhysicalItems && !isVoucher && !shippingAssigned;
      if (assignShipping) shippingAssigned = true;

      return {
        ...order,
        status: totalDue === 0 ? (isVoucher ? 'COMPLETED' : 'PAID') : 'PENDING',
        shipping_cost_idr: assignShipping ? shippingCost : 0,
        shipping_points_used: assignShipping ? shippingPointsUsed : 0,
        shipping_address_id: assignShipping ? shippingAddressId : null,
        courier: assignShipping ? courier : null,
        checkout_reference: checkoutReference,
      };
    });

    const { createdOrders, remainingPoints } = await prisma.$transaction(async (transaction) => {
      const pointUpdate = await transaction.user.updateMany({
        where: { id: buyerId, eco_points: { gte: totalPointsToDeduct } },
        data: { eco_points: { decrement: totalPointsToDeduct } },
      });
      if (pointUpdate.count !== 1) {
        const error = new Error('Poin Anda berubah dan tidak lagi mencukupi');
        error.statusCode = 409;
        throw error;
      }

      const updatedBuyer = await transaction.user.findUnique({
        where: { id: buyerId },
        select: { eco_points: true },
      });

      const results = [];
      for (const order of orderData) {
        const stockUpdate = await transaction.product.updateMany({
          where: { id: order.product_id, is_active: true, stock: { gte: order.quantity } },
          data: { stock: { decrement: order.quantity } },
        });
        if (stockUpdate.count !== 1) {
          const error = new Error('Stok produk berubah, silakan perbarui keranjang');
          error.statusCode = 409;
          throw error;
        }

        results.push(await transaction.order.create({
          data: order,
          include: {
            product: { select: { id: true, name: true, image_url: true, price_idr: true, item_type: true } },
          },
        }));
      }
      return { createdOrders: results, remainingPoints: updatedBuyer?.eco_points ?? 0 };
    });

    const qris = totalDue > 0
      ? {
          qr_string: `ECOHUB-DEMO-${checkoutReference}-${totalDue}`,
          amount_idr: totalDue,
          method: paymentMethod,
          expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          simulated: true,
        }
      : null;

    const pickupStation = isSelfPickup ? getRwStation(buyer.rw || ACTIVE_RW) : null;

    res.status(201).json({
      success: true,
      message: voucherCodes.length > 0
        ? 'Pesanan voucher simulasi berhasil dibuat. Kode voucher tidak berlaku di layanan sebenarnya.'
        : isSelfPickup
          ? `Pesanan berhasil dibuat untuk diambil sendiri di Pos RW ${pickupStation.rw}.`
          : 'Pesanan berhasil dibuat.',
      data: {
        orders: createdOrders,
        voucher_codes: voucherCodes,
        checkout_reference: checkoutReference,
        payment_method: paymentMethod,
        delivery_method: !hasPhysicalItems ? 'DIGITAL' : isSelfPickup ? 'SELF_PICKUP' : 'COURIER',
        pickup_station: pickupStation
          ? {
              rw: pickupStation.rw,
              code: pickupStation.code,
              station_name: pickupStation.stationName,
              address: pickupStation.address,
              pic_name: pickupStation.picName,
            }
          : null,
        remaining_eco_points: remainingPoints,
        summary: {
          products_subtotal_idr: productsSubtotal,
          product_points_used: totalPointsToDeduct - shippingPointsUsed,
          product_points_discount_idr: productPointsDiscount,
          shipping_cost_idr: shippingCost,
          shipping_points_used: shippingPointsUsed,
          shipping_discount_idr: shippingDiscount,
          total_points_used: totalPointsToDeduct,
          total_due_idr: totalDue,
        },
        qris,
      },
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error('Create bulk order error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/orders/my — Riwayat pesanan user
const getMyOrders = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { page = 1, limit = 10 } = req.query;
    const allowedStatuses = ['PENDING', 'PAID', 'PACKING', 'PACKAGED', 'SHIPPED', 'COMPLETED', 'CANCELLED'];
    const status = req.query.status;
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Filter status pesanan tidak valid' });
    }
    const where = { buyer_id: buyerId, ...(status ? { status } : {}) };
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          product: {
            select: { id: true, name: true, image_url: true, price_idr: true, eco_badge_desc: true },
          },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.order.count({ where }),
    ]);
    const checkoutReferences = [...new Set(orders.map((order) => order.checkout_reference).filter(Boolean))];
    const checkoutOrders = checkoutReferences.length > 0
      ? await prisma.order.findMany({
          where: {
            buyer_id: buyerId,
            checkout_reference: { in: checkoutReferences },
            order_type: { not: 'VOUCHER' },
          },
          select: { checkout_reference: true, shipping_address_id: true, courier: true },
        })
      : [];
    const shippingByCheckout = new Map();
    checkoutOrders.forEach((order) => {
      if (!order.checkout_reference) return;
      const prev = shippingByCheckout.get(order.checkout_reference) || {
        shipping_address_id: null,
        courier: null,
      };
      shippingByCheckout.set(order.checkout_reference, {
        shipping_address_id: prev.shipping_address_id || order.shipping_address_id || null,
        courier: prev.courier || order.courier || null,
      });
    });
    const enrichedOrders = orders.map((order) => {
      const checkoutShipping = order.checkout_reference
        ? shippingByCheckout.get(order.checkout_reference)
        : null;
      const effectiveCourier = order.courier || checkoutShipping?.courier || null;
      const effectiveAddressId = order.shipping_address_id || checkoutShipping?.shipping_address_id || null;
      return {
        ...order,
        courier: effectiveCourier,
        is_self_pickup: isSelfPickupCourier(effectiveCourier),
        has_shipping_address: Boolean(effectiveAddressId),
      };
    });
    
    res.json({
      success: true,
      data: {
        orders: enrichedOrders,
        pagination: {
          total,
          page: parseInt(page),
          limit: parseInt(limit),
          totalPages: Math.ceil(total / parseInt(limit)),
        },
      },
    });
  } catch (error) {
    console.error('Get my orders error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// GET /api/orders/admin — Pesanan produk warga untuk diproses Admin RW
const getAdminOrders = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const scope = await getAdminOrderScope(req);
    const where = { order_type: { not: 'VOUCHER' }, ...scope };

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          product: {
            select: { id: true, name: true, image_url: true, item_type: true },
          },
          buyer: {
            select: { id: true, name: true, email: true, rw: true },
          },
        },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.order.count({ where }),
    ]);

    const checkoutReferences = [...new Set(orders.map((order) => order.checkout_reference).filter(Boolean))];
    const buyerIds = [...new Set(orders.map((order) => order.buyer_id))];
    const checkoutOrders = checkoutReferences.length > 0
      ? await prisma.order.findMany({
          where: {
            checkout_reference: { in: checkoutReferences },
            buyer_id: { in: buyerIds },
            order_type: { not: 'VOUCHER' },
          },
          select: {
            checkout_reference: true,
            shipping_address_id: true,
            courier: true,
          },
        })
      : [];
    const shippingByCheckout = new Map();
    checkoutOrders.forEach((order) => {
      if (
        order.checkout_reference
        && (order.shipping_address_id || order.courier)
        && !shippingByCheckout.has(order.checkout_reference)
      ) {
        shippingByCheckout.set(order.checkout_reference, order);
      }
    });

    const addressIds = [...new Set([
      ...orders.map((order) => order.shipping_address_id),
      ...checkoutOrders.map((order) => order.shipping_address_id),
    ].filter(Boolean))];
    const addresses = addressIds.length > 0
      ? await prisma.userAddress.findMany({
          where: { id: { in: addressIds } },
          select: { id: true, label: true, recipient: true, phone: true, full_address: true },
        })
      : [];
    const addressById = new Map(addresses.map((address) => [address.id, address]));

    const enrichedOrders = orders.map((order) => {
      const checkoutShipping = order.checkout_reference
        ? shippingByCheckout.get(order.checkout_reference)
        : null;
      const addressId = order.shipping_address_id || checkoutShipping?.shipping_address_id;
      const effectiveCourier = order.courier || checkoutShipping?.courier || null;
      return {
        ...order,
        courier: effectiveCourier,
        is_self_pickup: isSelfPickupCourier(effectiveCourier),
        shipping_address: addressId ? addressById.get(addressId) || null : null,
      };
    });

    res.json({
      success: true,
      data: {
        orders: enrichedOrders,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    console.error('Get admin orders error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// PATCH /api/orders/:id/status — Admin memajukan status pemenuhan pesanan
const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const requestedStatus = req.body?.status;
    const result = await prisma.$transaction(async (transaction) => {
      const scope = await getAdminOrderScope(req, transaction);
      const order = await transaction.order.findFirst({
        where: { id, order_type: { not: 'VOUCHER' }, ...scope },
      });
      if (!order) {
        const error = new Error('Pesanan tidak ditemukan.');
        error.statusCode = 404;
        throw error;
      }

      const nextStatus = getNextFulfillmentStatus(order.status);
      if (!nextStatus || requestedStatus !== nextStatus) {
        const error = new Error('Status pesanan tidak dapat dilanjutkan ke tahap tersebut.');
        error.statusCode = 400;
        throw error;
      }

      const groupWhere = order.checkout_reference
        ? {
            buyer_id: order.buyer_id,
            checkout_reference: order.checkout_reference,
            order_type: { not: 'VOUCHER' },
          }
        : { id: order.id };
      const groupOrders = await transaction.order.findMany({ where: groupWhere });
      if (groupOrders.some((groupOrder) => groupOrder.status !== order.status)) {
        const error = new Error('Status item dalam pesanan berbeda. Muat ulang daftar pesanan.');
        error.statusCode = 409;
        throw error;
      }

      const updated = await transaction.order.updateMany({
        where: { id: { in: groupOrders.map((groupOrder) => groupOrder.id) }, status: order.status },
        data: { status: nextStatus },
      });
      if (updated.count !== groupOrders.length) {
        const error = new Error('Status pesanan berubah. Muat ulang daftar pesanan.');
        error.statusCode = 409;
        throw error;
      }

      const updatedOrders = await transaction.order.findMany({
        where: { id: { in: groupOrders.map((groupOrder) => groupOrder.id) } },
      });
      return { nextStatus, updatedOrders };
    });

    res.json({
      success: true,
      message: `Status pesanan diperbarui menjadi ${result.nextStatus}.`,
      data: result,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error('Update order status error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/orders/:id/pay — Simulasi pembayaran
const payOrder = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { id } = req.params;

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }
    if (order.buyer_id !== buyerId) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }
    if (order.status !== 'PENDING') {
      return res.status(400).json({ success: false, message: 'Pesanan sudah dibayar atau dibatalkan' });
    }

    let updatedOrder;
    if (order.checkout_reference) {
      const [voucherPayment, physicalPayment] = await prisma.$transaction([
        prisma.order.updateMany({
          where: {
            buyer_id: buyerId,
            checkout_reference: order.checkout_reference,
            order_type: 'VOUCHER',
            status: 'PENDING',
          },
          data: { status: 'COMPLETED' },
        }),
        prisma.order.updateMany({
          where: {
            buyer_id: buyerId,
            checkout_reference: order.checkout_reference,
            order_type: { not: 'VOUCHER' },
            status: 'PENDING',
          },
          data: { status: 'PAID' },
        }),
      ]);
      if (voucherPayment.count + physicalPayment.count === 0) {
        return res.status(409).json({ success: false, message: 'Status pembayaran sudah berubah. Muat ulang riwayat pesanan.' });
      }
      updatedOrder = await prisma.order.findUnique({ where: { id } });
    } else {
      const payment = await prisma.order.updateMany({
        where: { id, buyer_id: buyerId, status: 'PENDING' },
        data: { status: order.order_type === 'VOUCHER' ? 'COMPLETED' : 'PAID' },
      });
      if (payment.count !== 1) {
        return res.status(409).json({ success: false, message: 'Status pembayaran sudah berubah. Muat ulang riwayat pesanan.' });
      }
      updatedOrder = await prisma.order.findUnique({ where: { id } });
    }

    res.json({ success: true, message: 'Pembayaran berhasil!', data: updatedOrder });
  } catch (error) {
    console.error('Pay order error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/orders/:id/cancel — Batalkan pesanan
const cancelOrder = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { id } = req.params;

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }
    if (order.buyer_id !== buyerId) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }
    if (order.status !== 'PENDING') {
      return res.status(400).json({ success: false, message: 'Hanya pesanan menunggu bayar yang bisa dibatalkan' });
    }

    const ordersToCancel = order.checkout_reference
      ? await prisma.order.findMany({
          where: {
            buyer_id: buyerId,
            checkout_reference: order.checkout_reference,
            status: 'PENDING',
          },
        })
      : [order];
    const pointsToRefund = ordersToCancel.reduce(
      (total, pendingOrder) => total + pendingOrder.points_used + pendingOrder.shipping_points_used,
      0,
    );

    const updatedOrders = await prisma.$transaction(async (transaction) => {
      if (order.checkout_reference) {
        const cancellation = await transaction.order.updateMany({
          where: {
            buyer_id: buyerId,
            checkout_reference: order.checkout_reference,
            status: 'PENDING',
          },
          data: { status: 'CANCELLED' },
        });
        if (cancellation.count !== ordersToCancel.length) {
          const error = new Error('Status pesanan berubah. Muat ulang riwayat sebelum mencoba lagi.');
          error.statusCode = 409;
          throw error;
        }
      } else {
        const cancellation = await transaction.order.updateMany({
          where: { id, buyer_id: buyerId, status: 'PENDING' },
          data: { status: 'CANCELLED' },
        });
        if (cancellation.count !== 1) {
          const error = new Error('Status pesanan berubah. Muat ulang riwayat sebelum mencoba lagi.');
          error.statusCode = 409;
          throw error;
        }
      }

      for (const pendingOrder of ordersToCancel) {
        await transaction.product.update({
          where: { id: pendingOrder.product_id },
          data: { stock: { increment: pendingOrder.quantity } },
        });
      }

      const refundedBuyer = await transaction.user.update({
        where: { id: buyerId },
        data: { eco_points: { increment: pointsToRefund } },
        select: { eco_points: true },
      });

      return { updatedOrders: ordersToCancel, remainingPoints: refundedBuyer.eco_points };
    });

    res.json({
      success: true,
      message: 'Pesanan berhasil dibatalkan, poin dikembalikan!',
      remaining_eco_points: updatedOrders.remainingPoints,
      data: updatedOrders.updatedOrders.map((pendingOrder) => ({ ...pendingOrder, status: 'CANCELLED' })),
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error('Cancel order error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

// POST /api/orders/:id/complete — Selesaikan pesanan
const completeOrder = async (req, res) => {
  try {
    const buyerId = req.user.id;
    const { id } = req.params;

    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }
    if (order.buyer_id !== buyerId) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    const updatedOrders = await prisma.$transaction(async (transaction) => {
      const groupWhere = order.checkout_reference
        ? {
            buyer_id: buyerId,
            checkout_reference: order.checkout_reference,
            order_type: { not: 'VOUCHER' },
          }
        : { id, buyer_id: buyerId };
      const groupOrders = await transaction.order.findMany({ where: groupWhere });
      const currentOrder = groupOrders.find((groupOrder) => groupOrder.id === id);
      if (!currentOrder) {
        const error = new Error('Pesanan berubah. Muat ulang riwayat pesanan.');
        error.statusCode = 409;
        throw error;
      }

      const hasShippingAddress = groupOrders.some((groupOrder) => groupOrder.shipping_address_id);
      const isSelfPickupOrder = groupOrders.some((groupOrder) => isSelfPickupCourier(groupOrder.courier));
      const canComplete = isSelfPickupOrder
        ? (currentOrder.status === 'PACKAGED' || currentOrder.status === 'SHIPPED')
        : (currentOrder.status === 'SHIPPED'
          || (currentOrder.status === 'PAID' && !hasShippingAddress));
      if (!canComplete) {
        const error = new Error('Pesanan hanya dapat diselesaikan setelah dikirim atau siap diambil');
        error.statusCode = 400;
        throw error;
      }
      if (groupOrders.some((groupOrder) => groupOrder.status !== currentOrder.status)) {
        const error = new Error('Status item dalam pesanan berbeda. Muat ulang riwayat pesanan.');
        error.statusCode = 409;
        throw error;
      }

      const completion = await transaction.order.updateMany({
        where: { id: { in: groupOrders.map((groupOrder) => groupOrder.id) }, status: currentOrder.status },
        data: { status: 'COMPLETED' },
      });
      if (completion.count !== groupOrders.length) {
        const error = new Error('Status pesanan berubah. Muat ulang riwayat pesanan.');
        error.statusCode = 409;
        throw error;
      }

      return transaction.order.findMany({
        where: { id: { in: groupOrders.map((groupOrder) => groupOrder.id) } },
      });
    });

    res.json({ success: true, message: 'Pesanan selesai!', data: { orders: updatedOrders } });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    console.error('Complete order error:', error);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  getAdminOrders,
  updateOrderStatus,
  createBulkOrder,
  payOrder,
  cancelOrder,
  completeOrder,
};
