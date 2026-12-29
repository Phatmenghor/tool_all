/* What the lead session should start now, and why each remaining slot is idle. Pure: used by agent-supervisor.mjs.
 * Slots: maxClaude Claude agents + one per Codex profile. */
export function plan({ allowedTotal, max, maxClaude, codex, claudeActive, claudeEligible, codexEligible, busy, headlessClaude }) {
  const codexActive = codex.reduce((a, c) => a + c.active, 0);
  const total = claudeActive + codexActive;
  // the supervisor gives the first eligible tasks to the free Codex profiles, one per tick
  const starting = busy ? [] : codex.filter((c) => c.active < c.target).slice(0, Math.max(0, Math.min(codexEligible.length, max - total)));
  const taken = new Set(codexEligible.slice(0, starting.length).map((t) => t.id));
  const open = claudeEligible.filter((t) => !taken.has(t.id));
  const claudeFree = Math.max(0, maxClaude - claudeActive);
  const room = busy ? 0 : Math.max(0, Math.min(claudeFree, allowedTotal - total - starting.length));
  const reason = headlessClaude ? "the supervisor starts headless Claude workers, one per tick" : "eligible now; headless claude is not available, the lead session must dispatch it";
  const picked = open.slice(0, room).map((t) => ({ ...t, reason }));

  const idle = [];
  const add = (who, why) => idle.push({ slot: idle.length + 1, for: who, reason: why });
  for (const c of codex) {
    if (c.active > 0 || starting.includes(c)) continue;
    add(c.id, c.reason || (busy ? "holding: machine under pressure" : !codexEligible.length ? "no eligible pending task for Codex" : "not started this tick"));
  }
  for (let i = picked.length; i < claudeFree; i++) {
    add("claude", busy ? "holding: machine under pressure" : i >= open.length ? "no eligible pending task for Claude" : `machine scaling allows ${allowedTotal} agents`);
  }
  return { dispatch: picked, starting: starting.map((c) => c.id), idle };
}
