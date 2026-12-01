// Minimal Anthropic Messages API client. The API key lives only in the server environment.
import { HttpError } from './util.ts';

const API_KEY = Deno.env.get('ANTHROPIC_API_KEY') ?? '';
const MODEL = Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5';

export type ContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: string; data: string } }
  | { type: 'document'; source: { type: 'base64'; media_type: 'application/pdf'; data: string } };

export type Message = { role: 'user' | 'assistant'; content: string | ContentBlock[] };

async function call(body: Record<string, unknown>) {
  if (!API_KEY) throw new HttpError(503, 'AI is not configured yet (missing ANTHROPIC_API_KEY).');
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, ...body }),
  });
  if (!res.ok) {
    console.error('Anthropic error', res.status, (await res.text()).slice(0, 300));
    throw new HttpError(502, 'Holly is having trouble right now. Please try again.');
  }
  return await res.json();
}

/** Ask Claude for a reply as structured data that matches `schema` (via a forced tool call). */
export async function structured<T>(opts: {
  system: string;
  messages: Message[];
  toolName: string;
  description: string;
  schema: Record<string, unknown>;
  maxTokens?: number;
}): Promise<T> {
  const data = await call({
    max_tokens: opts.maxTokens ?? 4000,
    system: opts.system,
    messages: opts.messages,
    tools: [{ name: opts.toolName, description: opts.description, input_schema: opts.schema }],
    tool_choice: { type: 'tool', name: opts.toolName },
  });
  const block = (data.content ?? []).find((b: { type: string }) => b.type === 'tool_use');
  if (!block) throw new HttpError(502, 'Holly could not finish that. Please try again.');
  return block.input as T;
}

/** Plain text reply. */
export async function chat(opts: { system: string; messages: Message[]; maxTokens?: number }): Promise<string> {
  const data = await call({ max_tokens: opts.maxTokens ?? 1200, system: opts.system, messages: opts.messages });
  return (data.content ?? [])
    .filter((b: { type: string }) => b.type === 'text')
    .map((b: { text: string }) => b.text)
    .join('\n')
    .trim();
}
