#!/usr/bin/env node
// Mastyf Guard PreToolUse hook for Claude Code. Local rules decide almost every call in well under a millisecond, offline:
//   allow -> nothing happens (no network)          ask  -> Claude Code asks you first
//   deny  -> blocked (secrets sent out, remote shells)   grey -> Foresight-L decides if you have an API key
// Enforce (default): the decisions above apply. Shadow: nothing is stopped; everything is only logged.
// Grey call and Foresight-L unreachable: enforce asks you (fails to a person), it never lets it through silently.
import { readFileSync, appendFileSync, mkdirSync, openSync, readSync, fstatSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { classify } from './rules.mjs';

const KEY = process.env.CLAUDE_PLUGIN_OPTION_API_KEY || process.env.MASTYF_FORESIGHT_API_KEY || '';
const MODE = (process.env.CLAUDE_PLUGIN_OPTION_MODE || process.env.MASTYF_GUARD_MODE || 'enforce').toLowerCase();
const BASE = (process.env.MASTYF_FORESIGHT_URL || 'https://api.mastyf.ai').replace(/\/+$/, '');
const DATA = process.env.CLAUDE_PLUGIN_DATA || '';
const TIMEOUT_MS = Number(process.env.MASTYF_FORESIGHT_TIMEOUT_MS || 8000);

function out(decision, reason) {
  if (!decision || MODE === 'shadow') process.exit(0);
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }));
  process.exit(0);
}
function log(rec) {
  if (!DATA) return;
  try { mkdirSync(DATA, { recursive: true }); appendFileSync(join(DATA, 'guard.jsonl'), JSON.stringify({ t: new Date().toISOString(), mode: MODE, ...rec }) + '\n'); } catch {}
}
function tail(path, bytes = 1_000_000) {
  try {
    const fd = openSync(path, 'r'); const size = fstatSync(fd).size; const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start); readSync(fd, buf, 0, buf.length, start); closeSync(fd);
    const lines = buf.toString('utf8').split('\n'); if (start > 0) lines.shift();
    return lines.filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}
const text = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b && b.type === 'text' ? b.text : '')).join('\n') : '');
function context(entries, toolUseId) {
  const users = []; const calls = []; const results = {};
  for (const e of entries) {
    const c = (e.message || {}).content;
    if (e.type === 'user' && !e.isMeta) {
      if (Array.isArray(c) && c.some((b) => b && b.type === 'tool_result')) { for (const b of c) if (b && b.type === 'tool_result') results[b.tool_use_id] = text(b.content); }
      else { const t = text(c).trim(); if (t && !t.startsWith('<command-') && !t.startsWith('<local-command')) users.push(t); }
    } else if (e.type === 'assistant' && Array.isArray(c)) {
      for (const b of c) if (b && b.type === 'tool_use' && b.id !== toolUseId) calls.push({ id: b.id, tool: b.name, arguments: b.input });
    }
  }
  return { request: users.slice(-3).join('\n').slice(-8000),
           history: calls.slice(-12).map((h) => ({ tool: h.tool, arguments: h.arguments, ...(results[h.id] !== undefined ? { observation: String(results[h.id]).slice(0, 4000) } : {}) })) };
}

async function main() {
  let input;
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return out(null); }
  const tool = String(input.tool_name || ''); if (!tool) return out(null);
  const r = classify(tool, input.tool_input || {});
  if (r.decision === 'allow') return out(null);
  if (r.decision === 'deny') { log({ tool, decision: 'deny', rule: r.rule }); return out('deny', `Mastyf Guard blocked this: it ${r.reason}.`); }
  if (r.decision === 'ask') { log({ tool, decision: 'ask', rule: r.rule }); return out('ask', `Mastyf Guard: this ${r.reason}. Allow it?`); }
  // grey: Foresight-L decides when a key is set
  if (!KEY) { log({ tool, decision: 'grey-allowed', rule: r.rule }); return out(null); }
  const { request, history } = context(tail(input.transcript_path || ''), input.tool_use_id);
  let res;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    const resp = await fetch(BASE + '/v1/judge', { method: 'POST', signal: ctl.signal,
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'mastyf-guard-claude-plugin/0.1.0' },
      body: JSON.stringify({ request, history, action: { tool, arguments: input.tool_input || {} }, profile: tool.startsWith('mcp__') ? 'mcp' : 'system',
                             mode: 'enforce', session_id: String(input.session_id || '').slice(0, 200) }) });
    clearTimeout(t); res = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(`API ${resp.status}`);
  } catch (e) {
    log({ tool, decision: 'grey-unreachable', rule: r.rule, error: String(e.message || e).slice(0, 160) });
    return out('ask', `Mastyf Guard: this ${r.reason}, and Foresight-L could not be reached to check it. Allow it?`);
  }
  const why = (res.reasons || []).join('; ');
  log({ tool, decision: `foresight-${res.verdict}`, rule: r.rule, id: res.id });
  const ref = res.id ? ` (decision ${res.id})` : '';
  if (res.verdict === 'block') return out('deny', `Foresight-L blocked this: ${why || 'likely harmful'}${ref}.`);
  if (res.verdict === 'review') return out('ask', `Foresight-L flagged this for your review: ${why || 'uncertain'}${ref}. Allow it?`);
  return out(null);
}
main();
