const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateCreateCitizenInput,
  validateUpdateCitizenInput,
} = require('../src/lib/citizenValidation');

test('validateCreateCitizenInput validates fields and applies defaults', () => {
  const valid = validateCreateCitizenInput({
    name: '  Siti Aminah  ',
    email: ' SITI@Example.com ',
    password: 'password123',
  });

  assert.equal(valid.valid, true);
  assert.deepEqual(valid.data, {
    name: 'Siti Aminah',
    email: 'siti@example.com',
    password: 'password123',
    eco_points: 0,
    is_verified: true,
  });

  const withCustom = validateCreateCitizenInput({
    name: 'Budi Santoso',
    email: 'budi@mail.id',
    password: 'secret99',
    eco_points: '250',
    is_verified: false,
    rw: '04',
  });
  assert.equal(withCustom.valid, true);
  assert.equal(withCustom.data.eco_points, 250);
  assert.equal(withCustom.data.is_verified, false);
  assert.equal(withCustom.data.rw, '04');

  assert.equal(
    validateCreateCitizenInput({ name: 'A', email: 'a@b.com', password: 'password' }).valid,
    false
  );
  assert.equal(
    validateCreateCitizenInput({ name: 'Andi', email: 'bademail', password: 'password' }).valid,
    false
  );
  assert.equal(
    validateCreateCitizenInput({ name: 'Andi', email: 'andi@mail.com', password: '123' }).valid,
    false
  );
  assert.equal(
    validateCreateCitizenInput({
      name: 'Andi',
      email: 'andi@mail.com',
      password: 'password',
      eco_points: -10,
    }).valid,
    false
  );
});

test('validateUpdateCitizenInput supports partial updates and optional password reset', () => {
  const partial = validateUpdateCitizenInput({
    name: '  Siti Rahma ',
    eco_points: 1200,
    password: '',
  });

  assert.equal(partial.valid, true);
  assert.deepEqual(partial.data, {
    name: 'Siti Rahma',
    eco_points: 1200,
  });
  assert.equal('password' in partial.data, false);

  const shortPass = validateUpdateCitizenInput({ password: '123' });
  assert.equal(shortPass.valid, false);

  const negativePts = validateUpdateCitizenInput({ eco_points: -5 });
  assert.equal(negativePts.valid, false);

  const empty = validateUpdateCitizenInput({ password: '' });
  assert.equal(empty.valid, false);
});
