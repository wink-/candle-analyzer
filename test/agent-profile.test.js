import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { agentProfile, openApiDocument } from '../server/agent-profile.js';
import { createApp } from '../server/app.js';

function request(server, pathname) {
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}${pathname}`;
  return fetch(url).then(async (response) => ({
    status: response.status,
    headers: response.headers,
    body: await response.json(),
  }));
}

test('agent profile endpoints return the same profile JSON', async () => {
  const server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, resolve));

  try {
    const agents = await request(server, '/agents.json');
    const wellKnown = await request(server, '/.well-known/agent.json');

    assert.equal(agents.status, 200);
    assert.equal(wellKnown.status, 200);
    assert.deepEqual(agents.body, agentProfile);
    assert.deepEqual(wellKnown.body, agentProfile);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});

test('openapi endpoint exposes the agent-facing schema', async () => {
  const server = http.createServer(createApp());
  await new Promise((resolve) => server.listen(0, resolve));

  try {
    const response = await request(server, '/openapi.json');
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, openApiDocument);
    assert.ok(response.body.paths['/api/health']);
    assert.ok(response.body.paths['/api/analyze']);
    assert.match(response.body.info.description, /Not investment advice/i);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});
