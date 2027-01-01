const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');

test('public and authenticated tracking return separate HTTP contracts', async (t) => {
  t.mock.method(require('dotenv'), 'config', () => ({}));
  process.env.JWT_SECRET = 'local-test-only';
  process.env.MONGO_URI = 'mongodb://127.0.0.1/test';
  t.mock.method(mongoose, 'connect', async () => mongoose);
  let server;
  t.mock.method(express.application, 'listen', function () {
    server = http.createServer(this).listen(0, '127.0.0.1');
    return server;
  });
  require('../server');
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
  t.after(() => { delete mongoose.connection.readyState; });
  t.after(() => server.close());
  await require('node:events').once(server, 'listening');

  const record = {
    id: 'TEST-ONLY', _id: 'private-id', location: 'private-location',
    updateNote: 'private-note', phone: 'private-number', status: 'private-status',
    history: [{ actorId: 'private-id', actorName: 'private-name', note: 'private-note' }],
    milestoneCompletionMode: 'manual',
    milestones: {
      originWarehouse: { manualCompleted: true, note: 'private-note' },
      ningboPort: { estimatedDate: '2000-03-01', updatedAt: { name: 'private-name' } },
      loadingOnBoard: { estimatedDate: { note: 'private-note' } },
    },
  };
  // Deliberately ignore the projection to catch leaks in the response itself.
  t.mock.method(mongoose.model('Shipment'), 'findOne', async ({ id }) =>
    id === record.id ? record : null
  );
  t.mock.method(mongoose.model('User'), 'findById', async () => ({ active: true, role: 'admin' }));
  const get = (path, headers) => fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, { headers });
  const response = await get('shipment/test-only');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const result = await response.json();
  assert.deepEqual(Object.keys(result).sort(), ['id', 'milestoneSequence', 'status', 'statusAr']);
  assert.equal(result.id, record.id);
  assert.doesNotMatch(JSON.stringify(result), /private-/);
  assert.equal(result.milestoneSequence.length, 6);
  for (const step of result.milestoneSequence) {
    assert.deepEqual(Object.keys(step).sort(), ['estimatedDate', 'icon', 'labelAr', 'titleAr', 'visualState']);
    assert.ok(Object.values(step).every(value => typeof value === 'string'));
  }
  assert.equal(result.milestoneSequence[0].visualState, 'completed');
  assert.equal(result.milestoneSequence[1].visualState, 'current');
  assert.equal(result.milestoneSequence[1].estimatedDate, '2000-03-01');
  assert.equal(result.statusAr, result.milestoneSequence[1].labelAr);
  assert.equal((await get('shipment/missing')).status, 404);
  assert.equal((await get('shipments')).status, 401);
  assert.equal((await get('shipments/test-only')).status, 401);
  const headers = { Authorization: 'Bearer ' + jwt.sign({ sub: 'fixture' }, process.env.JWT_SECRET) };
  const admin = await (await get('shipments/test-only', headers)).json();
  assert.deepEqual(admin.history, record.history);
  assert.equal(admin.updateNote, record.updateNote);
  delete record.milestoneCompletionMode;
  const legacy = await (await get('shipment/test-only', headers)).json();
  assert.equal(legacy.milestoneSequence[1].visualState, 'completed');
  assert.doesNotMatch(JSON.stringify(legacy), /private-/);
});
