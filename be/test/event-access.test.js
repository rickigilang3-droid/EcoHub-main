const test = require('node:test');
const assert = require('node:assert/strict');
const { getMyEvents, joinEvent } = require('../src/controllers/eventController');

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('joinEvent blocks ADMIN_RW, SUPER_ADMIN, and B2B_BUYER with 403', async () => {
  for (const role of ['ADMIN_RW', 'SUPER_ADMIN', 'B2B_BUYER']) {
    const req = {
      user: { id: 'u1', role },
      params: { id: 'evt-1' },
    };
    const res = createMockRes();
    await joinEvent(req, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
  }
});

test('getMyEvents blocks ADMIN_RW and SUPER_ADMIN with 403', async () => {
  for (const role of ['ADMIN_RW', 'SUPER_ADMIN']) {
    const req = {
      user: { id: 'u1', role },
    };
    const res = createMockRes();
    await getMyEvents(req, res);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.success, false);
  }
});
