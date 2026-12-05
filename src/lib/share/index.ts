import type { Tool } from '../storage/index.ts';

/**
 * Share links put the whole scenario in the URL fragment, which browsers never send to the server:
 *   #s=1.<base64url(deflate-raw(JSON))>   compressed
 *   #s=1u.<base64url(JSON)>               where CompressionStream is unavailable
 * The JSON is an envelope { t: tool, sv: scenario version, d: scenario data }.
 */

export const FORMAT_VERSION = 1;
export const MAX_LINK_LENGTH = 2000;
const PARAM = 's';

export interface ScenarioSchema<T = unknown> {
  /** Current version of this tool's scenario data. */
  version: number;
  /** Returns true when `data` is a usable scenario at the current version. */
  validate(data: unknown): data is T;
  /** Upgrades data saved at an older version. Throw if it cannot be upgraded. */
  migrate?(fromVersion: number, data: unknown): unknown;
}

const schemas = new Map<Tool, ScenarioSchema>();

/** Each tool registers how to validate and upgrade its scenario data. */
export function registerScenarioSchema<T>(tool: Tool, schema: ScenarioSchema<T>): void {
  schemas.set(tool, schema as ScenarioSchema);
}

export type DecodeFailure = 'damaged' | 'invalid' | 'wrong-tool' | 'unsupported';

export type DecodeResult =
  | { ok: true; tool: Tool; scenario: unknown; migratedFrom?: number }
  | { ok: false; reason: DecodeFailure; tool?: Tool };

export async function encodeScenario(tool: Tool, scenario: unknown): Promise<string> {
  const schema = schemas.get(tool);
  if (!schema) throw new Error(`No scenario schema registered for "${tool}"`);
  const json = JSON.stringify({ t: tool, sv: schema.version, d: scenario });
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream === 'function') {
    return `${PARAM}=${FORMAT_VERSION}.${toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')))}`;
  }
  return `${PARAM}=${FORMAT_VERSION}u.${toBase64Url(bytes)}`;
}

/** Builds the full share URL for the current page. */
export async function shareUrl(pageUrl: string, tool: Tool, scenario: unknown): Promise<string> {
  const u = new URL(pageUrl);
  u.hash = await encodeScenario(tool, scenario);
  return u.toString();
}

/** Reads `#s=...` from a URL hash. Returns null when the hash holds no shared scenario. */
export function readShareParam(hash: string): string | null {
  const h = hash.startsWith('#') ? hash.slice(1) : hash;
  for (const part of h.split('&')) {
    if (part.startsWith(`${PARAM}=`)) return part.slice(PARAM.length + 1);
  }
  return null;
}

export async function decodeScenario(value: string, expectedTool: Tool): Promise<DecodeResult> {
  const m = /^(\d+)(u?)\.([A-Za-z0-9_-]*)$/.exec(value);
  if (!m) return { ok: false, reason: 'damaged' };
  const format = Number(m[1]);
  if (format !== FORMAT_VERSION) return { ok: false, reason: format > FORMAT_VERSION ? 'unsupported' : 'damaged' };

  let envelope: unknown;
  try {
    let bytes = fromBase64Url(m[3]);
    if (m[2] !== 'u') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
    envelope = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return { ok: false, reason: 'damaged' };
  }

  const env = envelope as { t?: unknown; sv?: unknown; d?: unknown };
  if (!env || typeof env !== 'object' || (env.t !== 'sizing' && env.t !== 'prop') || typeof env.sv !== 'number') {
    return { ok: false, reason: 'invalid' };
  }
  if (env.t !== expectedTool) return { ok: false, reason: 'wrong-tool', tool: env.t };
  const schema = schemas.get(env.t);
  if (!schema) return { ok: false, reason: 'invalid' };

  let data = env.d;
  let migratedFrom: number | undefined;
  if (env.sv > schema.version) return { ok: false, reason: 'unsupported' };
  if (env.sv < schema.version) {
    if (!schema.migrate) return { ok: false, reason: 'unsupported' };
    try {
      data = schema.migrate(env.sv, data);
      migratedFrom = env.sv;
    } catch {
      return { ok: false, reason: 'invalid' };
    }
  }
  if (!schema.validate(data)) return { ok: false, reason: 'invalid' };
  return { ok: true, tool: env.t, scenario: data, migratedFrom };
}

const TOOL_NAMES: Record<Tool, string> = { sizing: 'sizing comparison', prop: 'prop firm' };

/** The first sentence of the message shown when a link cannot be used. */
export function failureSentence(f: { reason: DecodeFailure; tool?: Tool }): string {
  switch (f.reason) {
    case 'damaged':
      return 'This link is incomplete or damaged.';
    case 'invalid':
      return 'This link contains settings this version of the site cannot use.';
    case 'wrong-tool':
      return `This link is for the ${TOOL_NAMES[f.tool ?? 'sizing']} tool.`;
    case 'unsupported':
      return 'This link was made by a newer version of the site.';
  }
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
