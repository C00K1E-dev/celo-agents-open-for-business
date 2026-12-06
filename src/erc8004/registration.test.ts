import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { OASF_ENDPOINT, REGISTRATION_TYPE, agentMetadataToDataUri, buildAgentRegistrationJson } from './registration.js';

describe('buildAgentRegistrationJson', () => {
  it('builds the wizard shape', () => {
    const j = buildAgentRegistrationJson({
      name: ' Audit ',
      description: 'Audits contracts',
      mcp: 'https://example.com/mcp',
      web: 'https://example.com',
      skills: ['analytical_skills/coding_skills/code_review'],
      domains: ['technology/blockchain'],
      x402support: true,
    });
    assert.equal(j.type, REGISTRATION_TYPE);
    assert.equal(j.name, 'Audit');
    assert.equal(j.active, true);
    assert.deepEqual(j.supportedTrusts, ['reputation']);
    assert.equal(j.x402support, true);
    assert.deepEqual(j.services.map((s) => s.name), ['MCP', 'custom', 'OASF']);
    assert.equal(j.services[2].endpoint, OASF_ENDPOINT);
  });

  it('rejects an empty name', () => {
    assert.throws(() => buildAgentRegistrationJson({ name: ' ', description: '' }));
  });

  it('round-trips through a data URI', () => {
    const j = buildAgentRegistrationJson({ name: 'A', description: 'd' });
    const uri = agentMetadataToDataUri(j);
    assert.ok(uri.startsWith('data:application/json;base64,'));
    assert.deepEqual(JSON.parse(Buffer.from(uri.split(',')[1], 'base64').toString()), j);
  });
});
