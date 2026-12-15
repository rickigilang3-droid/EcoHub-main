const assert = require('node:assert/strict');
const authController = require('../src/controllers/authController');

assert.equal(typeof authController.buildOtpPayload, 'function', 'buildOtpPayload should exist');
assert.equal(typeof authController.resolvePublicRegisterRole, 'function', 'resolvePublicRegisterRole should exist');

assert.equal(authController.resolvePublicRegisterRole('ADMIN_RW'), 'CITIZEN');
assert.equal(authController.resolvePublicRegisterRole('B2B_BUYER'), 'CITIZEN');
assert.equal(authController.resolvePublicRegisterRole('SUPER_ADMIN'), 'CITIZEN');
assert.equal(authController.resolvePublicRegisterRole(), 'CITIZEN');

const payload = authController.buildOtpPayload({ email: 'user@example.com', otpCode: '123456' });
assert.equal(payload.email, 'user@example.com');
assert.equal(payload.otp_code, '123456');
assert.equal(payload.require_otp, true);

console.log('auth-flow test passed');
