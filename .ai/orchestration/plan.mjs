/* Turns a short request into an execution mode and a chain of tasks over the seven SDLC stages.
 * Stages: analysis, design, development, review (an independent gate on development), testing, delivery, memory.
 * Groups (reusable responsibilities, not permanent agents): coordinator, designer, developer, qa, delivery. */
export const MODES = {
  QUICK: { workers: 1, label: "one worker, direct change, targeted check" },
  STANDARD: { workers: 2, label: "reuse existing architecture, independent review" },
  ADVANCED: { workers: 4, label: "analysis, parallel development, independent verification" },
  FULL: { workers: 5, label: "complete lifecycle, comprehensive review and verification" },
};
export const TYPES = [
  ["new-tool", /\b(new tool|add (a )?tool|tool for)\b/i],
  ["bug-fix", /\b(bug|fix|broken|error|crash|wrong|incorrect|fails?)\b/i],
  ["database", /\b(database|migration|flyway|schema|postgres)\b/i],
  ["translation", /\b(translat|khmer|i18n|locali[sz])\w*/i],
  ["security", /\b(security|vulnerab|auth|secret|xss|csrf|injection)\b/i],
  ["performance", /\b(performance|slow|speed up|optimi[sz]e|memory)\b/i],
  ["refactor", /\b(refactor|simplif|dedupe|duplicate)\b/i],
  ["ui", /\b(ui|ux|design|layout|responsive|style|theme|redesign|page|colou?r|spacing|font)\b/i],
  ["backend", /\b(backend|api|endpoint|service|spring)\b/i],
  ["testing", /\b(test|coverage|regression)\b/i],
  ["documentation", /\b(docs?|documentation|readme)\b/i],
  ["infrastructure", /\b(docker|deploy|ci\b|pipeline|build script|infrastructure)\b/i],
  ["cleanup", /\b(cleanup|clean up|remove unused|tidy)\b/i],
  ["full-verification", /\b(verify (all|everything)|full (project )?verification)\b/i],
];
export const classifyRequest = (text) => TYPES.find(([, re]) => re.test(text))?.[0] ?? "feature";

/** Pick the lightest mode that fits. The owner never has to choose; `--mode` overrides. */
export function classifyMode(text, type) {
  if (/\b(redesign|repository-wide|whole (app|project|repository)|entire|full verification|verify (all|everything)|architecture upgrade|rewrite)\b/i.test(text) || type === "full-verification") return "FULL";
  if (type === "database" || /\b(new (module|feature|page)|integration|third-party|frontend and backend|backend and frontend|shared component|migration|refactor)\b/i.test(text) || (type === "feature" && text.split(/\s+/).length > 12)) return "ADVANCED";
  const words = text.trim().split(/\s+/).length;
  if (words <= 14 && ["translation", "bug-fix", "documentation", "cleanup"].includes(type)) return "QUICK";
  if (words <= 10 && type === "ui" && /\b(colou?r|spacing|font|text|padding|margin|align)\b/i.test(text)) return "QUICK";
  return "STANDARD";
}

const GROUP_CAPS = { coordinator: ["analysis"], designer: ["design"], developer: ["frontend"], qa: ["testing"], delivery: ["devops"] };
const DEV_CAPS = { backend: ["backend"], database: ["database"], security: ["security"], performance: ["performance"], infrastructure: ["devops"], documentation: ["documentation"] };
const STAGES = {
  analysis: { group: "coordinator", title: "Analysis and research: requirements, acceptance criteria, reuse, edge cases, approach", caps: ["analysis"] },
  design: { group: "designer", title: "UI/UX design: shared components, responsive, states, accessibility, English and Khmer", caps: ["design"] },
  development: { group: "developer", title: "Development: implement with tests and translations", gates: ["review"] },
  testing: { group: "qa", title: "Testing and correction: functional, regression, actual output", caps: ["testing"] },
  delivery: { group: "delivery", title: "Build and delivery: typecheck, lint, format, translations, build, cleanup", caps: ["devops"], needs: ["heavy"] },
  memory: { group: "delivery", title: "Memory and documentation: update memory, record verified results", caps: ["documentation"] },
};
/** Stages per mode and type. Visual work adds the design stage; light modes drop stages instead of adding agents. */
export function stagesFor(mode, type) {
  const visual = ["ui", "new-tool", "feature"].includes(type);
  if (mode === "QUICK") return ["development"];
  if (mode === "STANDARD") return [...(visual && type === "ui" ? ["design"] : []), "development", "delivery"];
  if (mode === "ADVANCED") return ["analysis", ...(visual ? ["design"] : []), "development", "testing", "delivery", "memory"];
  return ["analysis", "design", "development", "testing", "delivery", "memory"];
}

export function planRequest(text, { type, mode, feature, owns = [], priority = 50 }) {
  const kind = type || classifyRequest(text);
  const chosen = (mode || classifyMode(text, kind)).toUpperCase();
  const fid = feature || `F-${Date.now().toString(36)}`;
  const stages = stagesFor(chosen, kind);
  const tasks = [];
  let prev = null;
  for (const st of stages) {
    const d = STAGES[st];
    const dev = st === "development";
    const id = `${fid}/${st}`;
    tasks.push({
      stage: st,
      spec: {
        id, feature: fid, stage: st, title: `${d.title} — ${text.slice(0, 60)}`, description: `Request: ${text}`, role: d.group,
        capabilities: dev ? (DEV_CAPS[kind] ?? ["frontend"]) : d.caps, needs: d.needs ?? [], priority, deps: prev ? [prev] : [],
        owns: dev || st === "design" ? owns : [], gates: dev && chosen !== "QUICK" ? (chosen === "STANDARD" ? ["review"] : ["review", "test"]) : [],
      },
    });
    prev = id;
  }
  return { type: kind, mode: chosen, workers: MODES[chosen].workers, feature: fid, stages, tasks };
}
