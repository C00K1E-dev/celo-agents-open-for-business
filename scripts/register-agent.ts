/**
 * Register an agent on the ERC-8004 identity registry on Celo mainnet.
 *
 *   PRIVATE_KEY=0x... npx tsx scripts/register-agent.ts --file agent.json
 *
 * agent.json is an AgentSpec (name, description, image, mcp, a2a, web, skills, domains, x402support).
 * The key is read from the environment only and is never printed. The ERC-8021 tag is appended to the calldata.
 */
import { readFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, encodeFunctionData, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { celo } from 'viem/chains';

import { withCeloAttribution } from '../src/erc8004/attributionTag.js';
import { agentMetadataToDataUri, buildAgentRegistrationJson, type AgentSpec } from '../src/erc8004/registration.js';

const REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432' as const;
const abi = parseAbi(['function register(string agentURI) returns (uint256 agentId)']);

async function main() {
  const i = process.argv.indexOf('--file');
  const file = i > -1 ? process.argv[i + 1] : undefined;
  if (!file) throw new Error('usage: register-agent.ts --file agent.json');
  const pk = process.env.PRIVATE_KEY?.trim();
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) throw new Error('PRIVATE_KEY env var (0x + 64 hex) is required');

  const spec = JSON.parse(readFileSync(file, 'utf8')) as AgentSpec;
  const uri = agentMetadataToDataUri(buildAgentRegistrationJson(spec));
  const account = privateKeyToAccount(pk as `0x${string}`);
  const transport = http(process.env.CELO_RPC_URL?.trim() || undefined);
  const wallet = createWalletClient({ account, chain: celo, transport });
  const pub = createPublicClient({ chain: celo, transport });

  const data = withCeloAttribution(celo.id, encodeFunctionData({ abi, functionName: 'register', args: [uri] }));
  const hash = await wallet.sendTransaction({ to: REGISTRY, data });
  console.log(`owner ${account.address}\ntx ${hash}`);
  const receipt = await pub.waitForTransactionReceipt({ hash });
  console.log(`status ${receipt.status}`);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
