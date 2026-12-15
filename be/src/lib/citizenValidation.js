// Pure validation helpers for Admin RW citizen account CRUD.

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEcoPoints(rawValue, defaultValue = 0) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return { valid: true, value: defaultValue };
  }
  const num = Number(rawValue);
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) {
    return { valid: false, message: 'Eco-Points harus berupa bilangan bulat 0 atau lebih.' };
  }
  return { valid: true, value: num };
}

function validateCreateCitizenInput(payload = {}) {
  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  if (rawName.length < 2) {
    return { valid: false, message: 'Nama lengkap minimal 2 karakter.' };
  }

  const rawEmail = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(rawEmail)) {
    return { valid: false, message: 'Format alamat email tidak valid.' };
  }

  const rawPassword = typeof payload.password === 'string' ? payload.password : '';
  if (rawPassword.length < 6) {
    return { valid: false, message: 'Password minimal 6 karakter.' };
  }

  const pointsCheck = parseEcoPoints(payload.eco_points, 0);
  if (!pointsCheck.valid) {
    return { valid: false, message: pointsCheck.message };
  }

  const isVerified = payload.is_verified !== undefined ? Boolean(payload.is_verified) : true;
  const rw = typeof payload.rw === 'string' && payload.rw.trim() ? payload.rw.trim() : undefined;

  return {
    valid: true,
    data: {
      name: rawName,
      email: rawEmail,
      password: rawPassword,
      eco_points: pointsCheck.value,
      is_verified: isVerified,
      ...(rw ? { rw } : {}),
    },
  };
}

function validateUpdateCitizenInput(payload = {}) {
  const data = {};

  if (payload.name !== undefined) {
    const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (rawName.length < 2) {
      return { valid: false, message: 'Nama lengkap minimal 2 karakter.' };
    }
    data.name = rawName;
  }

  if (payload.email !== undefined) {
    const rawEmail = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
    if (!EMAIL_REGEX.test(rawEmail)) {
      return { valid: false, message: 'Format alamat email tidak valid.' };
    }
    data.email = rawEmail;
  }

  if (payload.password !== undefined && payload.password !== null && payload.password !== '') {
    const rawPassword = String(payload.password);
    if (rawPassword.length < 6) {
      return { valid: false, message: 'Password baru minimal 6 karakter.' };
    }
    data.password = rawPassword;
  }

  if (payload.eco_points !== undefined && payload.eco_points !== null && payload.eco_points !== '') {
    const pointsCheck = parseEcoPoints(payload.eco_points, 0);
    if (!pointsCheck.valid) {
      return { valid: false, message: pointsCheck.message };
    }
    data.eco_points = pointsCheck.value;
  }

  if (payload.is_verified !== undefined) {
    data.is_verified = Boolean(payload.is_verified);
  }

  if (payload.rw !== undefined && typeof payload.rw === 'string' && payload.rw.trim()) {
    data.rw = payload.rw.trim();
  }

  if (Object.keys(data).length === 0) {
    return { valid: false, message: 'Tidak ada perubahan data warga yang dikirim.' };
  }

  return { valid: true, data };
}

module.exports = {
  validateCreateCitizenInput,
  validateUpdateCitizenInput,
};
