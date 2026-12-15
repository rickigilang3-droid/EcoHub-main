const axios = require('axios');
const { SHIPPING_RATES } = require('../lib/shippingRates');

const RAJAONGKIR_API_KEY = process.env.RAJAONGKIR_API_KEY;
const RAJAONGKIR_BASE_URL = 'https://api.rajaongkir.com/starter';

// Get all provinces
exports.getProvinces = async (req, res) => {
  try {
    const response = await axios.get(`${RAJAONGKIR_BASE_URL}/province`, {
      headers: { key: RAJAONGKIR_API_KEY }
    });
    res.json({ success: true, data: response.data.rajaongkir.results });
  } catch (error) {
    console.error('Error fetching provinces:', error?.response?.data || error.message);
    res.status(500).json({ success: false, message: 'Gagal memuat provinsi dari RajaOngkir' });
  }
};

// Get cities by province
exports.getCities = async (req, res) => {
  try {
    const { provinceId } = req.params;
    const response = await axios.get(`${RAJAONGKIR_BASE_URL}/city?province=${provinceId}`, {
      headers: { key: RAJAONGKIR_API_KEY }
    });
    res.json({ success: true, data: response.data.rajaongkir.results });
  } catch (error) {
    console.error('Error fetching cities:', error?.response?.data || error.message);
    res.status(500).json({ success: false, message: 'Gagal memuat kota dari RajaOngkir' });
  }
};

// Calculate shipping cost
exports.calculateCost = async (req, res) => {
  try {
    const { courier } = req.body;
    const courierCode = String(courier || '').toUpperCase();
    const carrier = SHIPPING_RATES[courierCode];
    if (!carrier) {
      return res.status(400).json({ success: false, message: 'Kurir tidak valid' });
    }

    const data = [{
      code: courierCode.toLowerCase(),
      name: carrier.name,
      costs: carrier.services.map((service) => ({
        service: service.service,
        description: service.description,
        cost: [{ value: service.value, etd: service.etd, note: '' }],
      })),
    }];

    return res.json({ success: true, data });
  } catch (error) {
    console.error('Error calculating cost:', error?.message);
    res.status(500).json({ success: false, message: 'Gagal menghitung ongkos kirim' });
  }
};
