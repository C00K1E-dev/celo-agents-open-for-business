export const REGISTRATION_TYPE = 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1';
export const OASF_ENDPOINT = 'https://github.com/agntcy/oasf/';

export type AgentSpec = {
  name: string;
  description: string;
  image?: string;
  mcp?: string;
  a2a?: string;
  web?: string;
  skills?: string[];
  domains?: string[];
  x402support?: boolean;
};

export type AgentRegistration = {
  type: typeof REGISTRATION_TYPE;
  name: string;
  description: string;
  image: string;
  services: Array<{ name: string; endpoint: string; version?: string; skills?: string[]; domains?: string[] }>;
  x402support: boolean;
  active: true;
  supportedTrusts: ['reputation'];
};

/** Build the registration JSON in the shape the 8004scan wizard writes. */
export function buildAgentRegistrationJson(spec: AgentSpec): AgentRegistration {
  const name = spec.name.trim();
  if (!name) throw new Error('name is required');
  const services: AgentRegistration['services'] = [];
  if (spec.mcp) services.push({ name: 'MCP', endpoint: spec.mcp });
  if (spec.a2a) services.push({ name: 'A2A', endpoint: spec.a2a });
  if (spec.web) services.push({ name: 'custom', endpoint: spec.web });
  if (spec.skills?.length || spec.domains?.length) {
    services.push({ name: 'OASF', endpoint: OASF_ENDPOINT, skills: spec.skills ?? [], domains: spec.domains ?? [] });
  }
  return {
    type: REGISTRATION_TYPE,
    name,
    description: spec.description.trim(),
    image: spec.image ?? '',
    services,
    x402support: spec.x402support === true,
    active: true,
    supportedTrusts: ['reputation'],
  };
}

/** Inline the registration as a base64 JSON data URI, usable as the agentURI. */
export function agentMetadataToDataUri(meta: AgentRegistration): string {
  return `data:application/json;base64,${Buffer.from(JSON.stringify(meta), 'utf8').toString('base64')}`;
}
