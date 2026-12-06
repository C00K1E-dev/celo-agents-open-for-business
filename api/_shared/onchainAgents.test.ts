import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { describe, it } from 'node:test';

import { decodeDataUri, registrationToRow } from './onchainAgents.js';

const meta = {
  name: 'Sentinels Trading Analyst',
  description: 'Analysis only.',
  image: 'https://blob.8004scan.app/x.webp',
  services: [
    { name: 'MCP', endpoint: 'https://smartsentinels.net/api/trading-analyst-mcp' },
    { name: 'A2A', endpoint: 'https://example.com/agent-card.json' },
    { name: 'custom', endpoint: 'https://smartsentinels.net/hub/analyst' },
    { name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', skills: ['a/b'], domains: ['c/d'] },
  ],
  x402support: false,
};

describe('onchain agent records', () => {
  it('decodes base64 and gzip data URIs', () => {
    const json = JSON.stringify(meta);
    const b64 = `data:application/json;base64,${Buffer.from(json).toString('base64')}`;
    const gz = `data:application/json;enc=gzip;level=6;base64,${zlib.gzipSync(json).toString('base64')}`;
    assert.equal(decodeDataUri(b64)?.name, meta.name);
    assert.equal(decodeDataUri(gz)?.name, meta.name);
    assert.equal(decodeDataUri('https://x.test/a.json'), null);
    assert.equal(decodeDataUri('data:application/json;base64,@@@'), null);
  });

  it('maps a registration file to a scan-style row', () => {
    const row = registrationToRow(meta, { chainId: 42220, tokenId: '10282', owner: '0xabc' });
    assert.equal(row.agent_id, '42220:10282');
    assert.equal(row.mcp_server, 'https://smartsentinels.net/api/trading-analyst-mcp');
    assert.deepEqual(row.services?.oasf, { skills: ['a/b'], domains: ['c/d'] });
    assert.deepEqual(row.supported_protocols.sort(), ['A2A', 'MCP', 'OASF']);
    assert.equal(row.x402_supported, false);
  });

  it('handles the older endpoints shape and drops unsafe urls', () => {
    const row = registrationToRow(
      { name: 'Old', endpoints: [{ name: 'MCP', endpoint: 'http://insecure.test/mcp' }], image: 'javascript:alert(1)' },
      { chainId: 56, tokenId: '1', owner: null },
    );
    assert.equal(row.mcp_server, null);
    assert.equal(row.image_url, null);
    assert.equal(row.name, 'Old');
  });
});
