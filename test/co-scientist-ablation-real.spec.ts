import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { apiBaseUrl, authorizationHeader } from "./e2e-auth.js";
import { requireRealEnv, requireRealStack, test } from "./helpers/e2e.ts";
import { getIdeaResearchView, listIdeaResearches } from "./helpers/idea-research-api.ts";
import { cleanupJourney, createProjectAndSession, openProjectSession } from "./helpers/journeys.ts";

const flags = ["audit", "evidence", "pairwise", "proximity"] as const;
const arms = [[], ...flags.map(flag => [flag]), [...flags], ...flags.map(flag => flags.filter(other => flag !== other))];
const tasks = [
  {
    id: "packaging",
    templateId: "scientific-hypothesis-general/v1",
    objective: "Compare humidity-durable coatings or seals for recyclable paper packaging. Target a 70% recovery rate after 10 cycles at 80% relative humidity. Separate existing measurements, uncertainties, and proposed controls. A prior design uses a paper fiber coating with calcium carbonate binder. Its measured recovery rate is missing from the provided materials.",
  },
  {
    id: "water-treatment",
    templateId: "water-treatment-materials/v1",
    objective: "Compare low-cost reusable iron-based materials for near-neutral water treatment. Consider recovery, leaching, pH, and an appropriate no-treatment control. Propose the next falsifiable screening step under the same operating conditions. No measured performance values are supplied.",
  },
];
const skip = test.skip;
const terminal = /^(completed|interrupted|paused|ended|budget_exhausted)$/;

for (const task of tasks) for (const enabled of arms) {
  const arm = enabled.join("+") || "baseline";
  /**
   * E2E-META
   * Purpose: Collect same-task per-feature ablation outputs for independent assessment with a live provider on JiuwenSwarm.
   * Steps:
   *   1. Start the task via the composer with isolated Session settings.
   *   2. Save the research outcome, candidate order and usage for each arm, plus a separately keyed review artifact.
   * Environment: Isolated JiuwenSwarm stack with a fixed approved corpus snapshot.
   * Type: real
   * LLM: OpenAI-compatible provider supplied by E2E_LLM_BASE_URL, E2E_LLM_MODEL and E2E_LLM_TOKEN.
   * WebSearch: none
   * PaperSources: Deployment-supplied fixed corpus. The included packaging corpus is synthetic.
   * MCP: ScienceDiscovery start-research tool via JiuwenSwarm.
   * OtherExternal: configured live provider.
   * Credentials: E2E_API_TOKEN, E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * CostSideEffects: billable model calls, temporary project and model removed.
   */
  test(`Co-scientist live ${task.id} ${arm}`, { tag: ["@real", "@tier:l4", "@category:e2e", "@os:linux", "@arch:amd64", "@model:real", "@sandbox:bubblewrap", "@isolation:global"] }, async ({ page, journey }, info) => {
    skip(process.env.E2E_CO_SCIENTIST_ABLATION !== "1", "explicit opt-in for the live ablation matrix");
    test.setTimeout(2_550_000);
    const real = requireRealEnv(info, "E2E_LLM_BASE_URL", "E2E_LLM_MODEL", "E2E_LLM_TOKEN");
    await requireRealStack(info);
    const headers = authorizationHeader();
    const response = await page.request.get(`${apiBaseUrl()}/api/web/settings`, { headers });
    expect(response.ok()).toBeTruthy();
    expect((await response.json()).backend).toBe("jiuwenswarm");
    journey.scenario({ goal: `Measure ${task.id} with ${arm}`, preconditions: ["JiuwenSwarm", "live model", "fixed approved evidence snapshot"] });
    let fixture: Awaited<ReturnType<typeof createProjectAndSession>> | undefined;
    let started = Date.now();
    const reviewKey = randomUUID();
    try {
      fixture = await createProjectAndSession(page, {
        approvalMode: "always_allow", projectName: `Co-scientist ablation ${reviewKey}`, sessionTitle: "Ablation research",
        model: { name: `Ablation ${reviewKey}`, baseUrl: real.E2E_LLM_BASE_URL, model: real.E2E_LLM_MODEL, apiToken: real.E2E_LLM_TOKEN },
      });
      const sessionId = fixture.session.id;
      const settings = await page.request.patch(`${apiBaseUrl()}/api/sessions/${sessionId}`, { headers, data: { ideaTreeOverride: {
        explorationIntensity: "quick", maxDepth: 4, templateId: task.templateId, scoreDirection: "maximize",
        coScientist: Object.fromEntries(flags.map(flag => [flag, enabled.includes(flag)])),
      } } });
      expect(settings.ok()).toBeTruthy();
      await openProjectSession(page, fixture);
      await page.locator("form.composer").getByRole("textbox")
        .fill(`/idea-tree Use only the supplied materials, skip literature search, and call create_idea_research now with this objective. ${task.objective}`);
      started = Date.now();
      await page.getByRole("button", { name: /^(Run analysis|运行分析)$/ }).click();
      const read = async () => (await listIdeaResearches(page.request, sessionId, { headers, maxRetries: 2 }))[0]?.research;
      const runState = async () => {
        const runs = await page.request.get(`${apiBaseUrl()}/api/sessions/${sessionId}/runs`, { headers });
        if (!runs.ok()) throw new Error(`Run list returned HTTP ${runs.status()}`);
        return (await runs.json())[0]?.status as string | undefined;
      };
      await expect.poll(async () => {
        if (await read()) return "started";
        const status = await runState();
        return ["failed", "cancelled", "blocked"].includes(status ?? "") ? status : "waiting";
      }, { timeout: 600_000, intervals: [2000, 5000] }).toMatch(/^(started|failed|cancelled|blocked)$/);
      const id = (await read())?.id;
      expect(id, "JiuwenSwarm must invoke the start-research tool").toBeTruthy();
      await expect.poll(async () => (await read())?.status, { timeout: 1_800_000, intervals: [5000, 10_000] }).toMatch(terminal);
      const view = await getIdeaResearchView(page.request, sessionId, id!, { headers, maxRetries: 2 });
      const { research, graph } = view;
      const candidates = graph.nodes.filter(node => node.kind === "candidate" && node.score !== null);
      const rubric = [...candidates].sort((a, b) => b.score! - a.score!);
      const top = (research.recommendedCandidateIds ?? rubric.slice(0, 3).map(node => node.id))
        .map(id => candidates.find(node => node.id === id)).filter(node => node !== undefined);
      await info.attach("review-input", { contentType: "application/json", body: JSON.stringify({
        reviewKey, task: task.id, objective: task.objective, candidates: top.map(node => ({ hypothesis: node.hypothesis,
          plan: node.stages?.design?.text, assessment: node.insight, evidence: node.evidenceReview?.result?.sourceIds ?? [] })),
      }, null, 2) });
      await info.attach("research-outcome", { contentType: "application/json", body: JSON.stringify({
        reviewKey, arm, task: task.id, repetition: info.repeatEachIndex, backend: "jiuwenswarm", model: real.E2E_LLM_MODEL,
        wallMs: Date.now() - started, topCandidateIds: top.map(node => node.id), research, graph,
      }, null, 2) });
      expect(research.settings.coScientist).toEqual(Object.fromEntries(flags.map(flag => [flag, enabled.includes(flag)])));
      expect(research.status, research.reason ?? undefined).toBe("completed");
      expect(candidates.length).toBeGreaterThan(0);
    } catch (error) {
      await info.attach("ablation-error", { contentType: "application/json", body: JSON.stringify({
        reviewKey, arm, task: task.id, repetition: info.repeatEachIndex, elapsedMs: Date.now() - started,
        reason: error instanceof Error ? error.message : String(error),
      }) });
      throw error;
    } finally {
      if (fixture) await cleanupJourney(page, fixture);
    }
  });
}
