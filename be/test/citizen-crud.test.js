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

test('validateCreateCitizenInput and validateUpdateCitizenInput validate gender and age', () => {
  const created = validateCreateCitizenInput({
    name: 'Amelia Putri',
    email: 'amelia@ecohub.id',
    password: 'password123',
    gender: 'Perempuan',
    age: '28',
  });
  assert.equal(created.valid, true);
  assert.equal(created.data.gender, 'P');
  assert.equal(created.data.age, 28);

  const createdMale = validateCreateCitizenInput({
    name: 'Aang Wijaya',
    email: 'aang@ecohub.id',
    password: 'password123',
    gender: 'L',
    age: 35,
  });
  assert.equal(createdMale.valid, true);
  assert.equal(createdMale.data.gender, 'L');
  assert.equal(createdMale.data.age, 35);

  const invalidGender = validateCreateCitizenInput({
    name: 'Andi',
    email: 'andi@mail.com',
    password: 'password123',
    gender: 'X',
  });
  assert.equal(invalidGender.valid, false);

  const invalidAgeZero = validateCreateCitizenInput({
    name: 'Andi',
    email: 'andi@mail.com',
    password: 'password123',
    age: 0,
  });
  assert.equal(invalidAgeZero.valid, false);

  const invalidAgeOver = validateCreateCitizenInput({
    name: 'Andi',
    email: 'andi@mail.com',
    password: 'password123',
    age: 150,
  });
  assert.equal(invalidAgeOver.valid, false);

  const invalidAgeDecimal = validateUpdateCitizenInput({ age: 22.5 });
  assert.equal(invalidAgeDecimal.valid, false);

  const clearDemographics = validateUpdateCitizenInput({ gender: '', age: null });
  assert.equal(clearDemographics.valid, true);
  assert.deepEqual(clearDemographics.data, { gender: null, age: null });
});
