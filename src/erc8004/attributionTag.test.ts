import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toAttributionSuffix, withCeloAttribution } from './attributionTag.js';

describe('attribution tag', () => {
  it('matches the SDK bytes for the solo tag', () => {
    assert.equal(
      toAttributionSuffix('celo_7cc25e4858dc'),
      '0x63656c6f5f376363323565343835386463110080218021802180218021802180218021',
    );
  });
  it('only tags Celo mainnet', () => {
    assert.equal(withCeloAttribution(56, '0xabcd'), '0xabcd');
    assert.ok(withCeloAttribution(42220, '0xabcd').startsWith('0xabcd63656c6f'));
  });
});
