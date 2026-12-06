import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { classifyAgent, recordToRow, rowToRecord } from './erc8004Index.js';
import { findMaxId, registrationToRow } from './onchainAgents.js';

const row = (meta: Record<string, unknown>) => registrationToRow(meta, { chainId: 56, tokenId: '1', owner: '0xabc' });

describe('classifyAgent (order, never exclusion)', () => {
  it('ranks an agent with endpoints and skills above a plain one', () => {
    const plain = classifyAgent(row({ name: 'Market Watcher', description: 'Summarises on-chain market moves for traders.', image: 'https://x.test/a.png' }));
    const rich = classifyAgent(
      row({
        name: 'Market Watcher',
        description: 'Summarises on-chain market moves for traders.',
        image: 'https://x.test/a.png',
        x402support: true,
        services: [{ name: 'MCP', endpoint: 'https://x.test/mcp' }, { name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', skills: ['security_privacy/threat_detection'] }],
      }),
    );
    assert.ok(rich.rank > plain.rank);
    assert.equal(rich.x402, true);
  });

  it('sorts placeholders, numbered series and one-word descriptions last but still ranks them', () => {
    const good = classifyAgent(row({ name: 'Auditor', description: 'Reviews Solidity contracts for security bugs and gas waste.', image: 'https://x.test/a.png' }));
    for (const meta of [
      { name: 'Agent #123', description: 'A long enough description for anyone to read here.' },
      { name: 'Spinner #997', description: 'A Spin trading agent on Robinhood Chain.' },
      { name: 'hello', description: 'hi', image: 'https://x.test/a.png' },
      { name: '', description: '' },
    ]) {
      assert.ok(classifyAgent(row(meta)).rank < good.rank, JSON.stringify(meta));
    }
  });
});

describe('index records', () => {
  it('round-trips an agent through the compact record', () => {
    const r = row({
      name: 'Trading Analyst',
      description: 'Timed briefs from live markets.',
      image: 'https://x.test/a.png',
      services: [
        { name: 'MCP', endpoint: 'https://x.test/mcp' },
        { name: 'A2A', endpoint: 'https://x.test/card.json' },
        { name: 'OASF', endpoint: 'https://github.com/agntcy/oasf/', skills: ['a/b'], domains: ['c/d'] },
      ],
    });
    const back = recordToRow(rowToRecord(r, classifyAgent(r)));
    assert.equal(back.agent_id, '56:1');
    assert.equal(back.mcp_server, 'https://x.test/mcp');
    assert.deepEqual(back.services?.oasf, { skills: ['a/b'], domains: ['c/d'] });
    assert.deepEqual(back.supported_protocols.sort(), ['A2A', 'MCP', 'OASF']);
  });

  it('keeps an agent with no usable record, using a fallback name and dropping inline images', () => {
    const r = row({ name: '', description: null, image: 'data:image/png;base64,AAAA' });
    const rec = rowToRecord(r, classifyAgent(r));
    assert.equal(rec.name, 'Agent #1');
    assert.equal(rec.image_url, null);
  });
});

describe('findMaxId', () => {
  const exists = (max: number) => async (id: number) => id >= 1 && id <= max;
  it('finds the newest id from scratch', async () => {
    for (const max of [1, 2, 7, 1000, 10282, 422638]) assert.equal(await findMaxId(1, 0, exists(max)), max);
  });
  it('walks forward from a known id', async () => {
    assert.equal(await findMaxId(1, 100, exists(130)), 130);
    assert.equal(await findMaxId(1, 100, exists(100)), 100);
  });
  it('tolerates a burned id when walking forward', async () => {
    assert.equal(await findMaxId(1, 100, async (id) => id !== 102 && id <= 105), 105);
  });
});
