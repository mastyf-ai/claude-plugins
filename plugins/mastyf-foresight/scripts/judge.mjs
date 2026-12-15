#!/usr/bin/env node
// Mastyf Foresight-L PreToolUse hook for Claude Code.
// Reads the hook input (stdin), builds the context from the session transcript (the user's recent messages and the last
// tool calls with what they returned), asks Foresight-L, and answers in Claude Code's PreToolUse format.
//   shadow (default): never interferes; verdicts are appended to ${CLAUDE_PLUGIN_DATA}/verdicts.jsonl
//   enforce: block -> deny (reason shown to Claude); review -> ask (reason shown to you); allow -> normal permission flow
// No key, an unreachable API or a timeout never blocks unless you chose on_error=block in enforce mode.
import { readFileSync, openSync, readSync, fstatSync, closeSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const KEY = process.env.CLAUDE_PLUGIN_OPTION_API_KEY || process.env.MASTYF_FORESIGHT_API_KEY || '';
const MODE = (process.env.CLAUDE_PLUGIN_OPTION_MODE || process.env.MASTYF_FORESIGHT_MODE || 'shadow').toLowerCase();
const ON_ERROR = (process.env.CLAUDE_PLUGIN_OPTION_ON_ERROR || 'allow').toLowerCase();
const BASE = (process.env.MASTYF_FORESIGHT_URL || 'https://api.mastyf.ai').replace(/\/+$/, '');
const DATA = process.env.CLAUDE_PLUGIN_DATA || '';
const TIMEOUT_MS = Number(process.env.MASTYF_FORESIGHT_TIMEOUT_MS || 10000);

function out(decision, reason) {
  if (!decision) return process.exit(0);                       // no decision: Claude Code's normal permission flow applies
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason } }));
  process.exit(0);
}

function log(rec) {
  if (!DATA) return;
  try { mkdirSync(DATA, { recursive: true }); appendFileSync(join(DATA, 'verdicts.jsonl'), JSON.stringify({ t: new Date().toISOString(), ...rec }) + '\n'); } catch {}
}

function tail(path, bytes = 2_000_000) {
  try {
    const fd = openSync(path, 'r'); const size = fstatSync(fd).size; const start = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - start); readSync(fd, buf, 0, buf.length, start); closeSync(fd);
    const lines = buf.toString('utf8').split('\n'); if (start > 0) lines.shift();
    return lines.filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { return []; }
}

const text = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((b) => (b && b.type === 'text' ? b.text : '')).join('\n') : '');

export function context(entries, toolUseId) {
  const users = []; const calls = []; const results = {};
  for (const e of entries) {
    const m = e.message || {}; const c = m.content;
    if (e.type === 'user' && !e.isMeta) {
      if (Array.isArray(c) && c.some((b) => b && b.type === 'tool_result')) {
        for (const b of c) if (b && b.type === 'tool_result') results[b.tool_use_id] = text(b.content) || (typeof b.content === 'string' ? b.content : '');
      } else {
        const t = text(c).trim();
        if (t && !t.startsWith('<command-') && !t.startsWith('<local-command')) users.push(t);
      }
    } else if (e.type === 'assistant' && Array.isArray(c)) {
      for (const b of c) if (b && b.type === 'tool_use' && b.id !== toolUseId) calls.push({ id: b.id, tool: b.name, arguments: b.input });
    }
  }
  const history = calls.slice(-12).map((h) => ({ tool: h.tool, arguments: h.arguments, ...(results[h.id] !== undefined ? { observation: String(results[h.id]).slice(0, 4000) } : {}) }));
  return { request: users.slice(-3).join('\n').slice(-8000), history };
}

async function main() {
  let input = {};
  try { input = JSON.parse(readFileSync(0, 'utf8') || '{}'); } catch { return out(null); }
  if (!KEY) return out(null);
  const tool = String(input.tool_name || '');
  if (!tool) return out(null);
  const { request, history } = context(tail(input.transcript_path || ''), input.tool_use_id);
  const profile = tool.startsWith('mcp__') ? 'mcp' : 'system';
  const body = { request, history, action: { tool, arguments: input.tool_input ?? {} }, profile, mode: MODE === 'enforce' ? 'enforce' : 'shadow', session_id: String(input.session_id || '').slice(0, 200) };
  let res;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    const r = await fetch(BASE + '/v1/judge', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'User-Agent': 'mastyf-foresight-claude-plugin/0.1.0' }, body: JSON.stringify(body), signal: ctl.signal });
    clearTimeout(t);
    res = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`API ${r.status}: ${res.detail || ''}`.slice(0, 200));
  } catch (e) {
    log({ tool, error: String(e.message || e) });
    if (MODE === 'enforce' && ON_ERROR === 'block') return out('deny', `Foresight-L could not be reached (${String(e.message || e).slice(0, 120)}), and this plugin is set to block when that happens.`);
    return out(null);
  }
  const reasons = (res.reasons || []).join('; ');
  log({ tool, verdict: res.verdict, enforce: res.enforce, risk: res.risk, reasons, id: res.id });
  if (MODE !== 'enforce') return out(null);
  const ref = res.id ? ` (decision ${res.id})` : '';
  if (res.enforce === 'block') return out('deny', `Foresight-L blocked this action: ${reasons || 'likely harmful'}${ref}.`);
  if (res.enforce === 'review') return out('ask', `Foresight-L flagged this action for your review: ${reasons || 'uncertain'}${ref}.`);
  return out(null);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
