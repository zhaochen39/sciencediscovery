import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { apiBaseUrl, authorizationHeader } from "./e2e-auth.js";
import { requireRealEnv, requireRealStack, test } from "./helpers/e2e.ts";
import { getIdeaResearchView, listIdeaResearches } from "./helpers/idea-research-api.ts";
import { cleanupJourney, createProjectAndSession, openProjectSession } from "./helpers/journeys.ts";

const flags = ["audit", "evidence", "pairwise", "proximity", "scheduler", "execution", "memory"] as const;
type Flag = typeof flags[number];
type Arm = "baseline" | "all";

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
] as const;

const enabledFlags = (arm: Arm): Record<Flag, boolean> => Object.fromEntries(
  flags.map(flag => [flag, arm === "all"]),
) as Record<Flag, boolean>;

const terminal = /^(completed|interrupted|paused|ended|budget_exhausted)$/;
const skip = test.skip;

function metrics(research: any, graph: any, wallMs: number) {
  const candidates = graph.nodes.filter((node: any) => node.kind === "candidate" && typeof node.score === "number");
  const ordered = [...candidates].sort((a: any, b: any) => b.score - a.score);
  const recommended = (research.recommendedCandidateIds ?? ordered.slice(0, 3).map((node: any) => node.id))
    .map((id: string) => candidates.find((node: any) => node.id === id))
    .filter(Boolean);
  const selected = recommended.length ? recommended : ordered.slice(0, 3);
  const insightRecords = candidates.flatMap((node: any) => node.insightRecords ?? []);
  const reviews = graph.nodes.map((node: any) => node.evidenceReview).filter(Boolean);
  const executionRecords = research.executionRecords ?? [];
  const schedule = research.schedulerLog ?? [];
  const scheduleTasks = schedule.flatMap((entry: any) => entry.tasks ?? []);
  const statuses = executionRecords.map((record: any) => record.status);
  const mechanisms = new Set(selected.map((node: any) => node.mechanismSignature).filter(Boolean));
  const duplicateLinks = candidates.filter((node: any) => node.similarTo).length;
  const constraintFlags = insightRecords.flatMap((record: any) => record.constraintFlags ?? []);
  const validationMoves = insightRecords.flatMap((record: any) => record.recommendedNextMoves ?? []);
  return {
    status: research.status,
    round: research.round,
    wallMs,
    stageCalls: (research.activities ?? []).length,
    completedStages: (research.activities ?? []).filter((activity: any) => activity.status === "completed").length,
    failedStages: (research.activities ?? []).filter((activity: any) => activity.status === "failed").length,
    tokens: research.usageKnown ? research.tokens : null,
    candidates: candidates.length,
    top1Score: selected[0]?.score ?? null,
    top3MeanScore: selected.length ? selected.reduce((sum: number, node: any) => sum + node.score, 0) / selected.length : null,
    topCandidateIds: selected.map((node: any) => node.id),
    mechanismCoverage: mechanisms.size,
    nearDuplicateLinks: duplicateLinks,
    evidenceReviews: reviews.length,
    evidenceCitations: reviews.reduce((sum: number, review: any) => sum + (review.result?.sourceIds?.length ?? 0), 0),
    evidenceOutcomes: reviews.map((review: any) => review.result?.outcome).filter(Boolean),
    constraintFlags: constraintFlags.length,
    validationMoves: validationMoves.length,
    pairwiseComparisons: (research.pairwiseComparisons ?? []).length,
    pairwiseBallots: (research.pairwiseComparisons ?? []).reduce((sum: number, item: any) => sum + (item.ballots?.length ?? 0), 0),
    scheduleEntries: schedule.length,
    scheduledTasks: scheduleTasks.length,
    scheduledKinds: scheduleTasks.reduce((counts: Record<string, number>, task: any) => {
      counts[task.kind] = (counts[task.kind] ?? 0) + 1;
      return counts;
    }, {}),
    executionTotal: executionRecords.length,
    executionSucceeded: statuses.filter((status: string) => status === "succeeded").length,
    executionFailed: statuses.filter((status: string) => status === "failed").length,
    executionSkipped: statuses.filter((status: string) => status === "budget_skipped").length,
    negativeResults: candidates.flatMap((node: any) => node.insightRecords ?? []).filter((record: any) => record.source === "execution").length,
    memoryRecords: (research.memoryRecords ?? []).length,
    memoryNegativeResults: (research.memoryRecords ?? []).filter((record: any) => record.kind === "negative_result").length,
    auditedStages: (research.activities ?? []).filter((activity: any) => activity.inputHash && activity.resultHash).length,
    recommendationChanged: JSON.stringify((research.recommendedCandidateIds ?? []).slice(0, 3)) !== JSON.stringify(ordered.slice(0, 3).map((node: any) => node.id)),
  };
}

for (const task of tasks) for (const arm of ["baseline", "all"] as const) {
  /**
   * E2E-META
   * Purpose: Measure the complete JiuwenSwarm research loop with all seven co-scientist mechanisms against a disabled baseline.
   * Steps:
   *   1. Start the same packaging or water-treatment task with an isolated Session.
   *   2. Collect candidate quality, evidence, scheduling, execution and audit state.
   *   3. Run a second research in the same project for the all-enabled arm and verify memory propagation.
   * Environment: Isolated JiuwenSwarm stack with the configured live provider.
   * Type: real
   * LLM: OpenAI-compatible provider supplied by E2E_LLM_BASE_URL, E2E_LLM_MODEL and E2E_LLM_TOKEN.
   * WebSearch: none
   * PaperSources: Deployment-supplied fixed corpus when configured.
   * MCP: ScienceDiscovery start-research tool via JiuwenSwarm.
   * OtherExternal: configured live provider.
   * Credentials: E2E_API_TOKEN, E2E_LLM_BASE_URL, E2E_LLM_MODEL, E2E_LLM_TOKEN.
   * CostSideEffects: billable model calls, temporary project and model removed.
   */
  test(`Co-scientist full-stack ${task.id} ${arm}`, { tag: ["@real", "@tier:l4", "@category:e2e", "@os:linux", "@arch:amd64", "@model:real", "@sandbox:bubblewrap", "@isolation:global"] }, async ({ page, journey }, info) => {
    skip(process.env.E2E_CO_SCIENTIST_FULL_STACK !== "1", "explicit opt-in for the full-stack live validation matrix");
    test.setTimeout(2_700_000);
    const real = requireRealEnv(info, "E2E_LLM_BASE_URL", "E2E_LLM_MODEL", "E2E_LLM_TOKEN");
    await requireRealStack(info);
    const headers = authorizationHeader();
    const backend = await page.request.get(`${apiBaseUrl()}/api/web/settings`, { headers });
    expect(backend.ok()).toBeTruthy();
    expect((await backend.json()).backend).toBe("jiuwenswarm");
    journey.scenario({ goal: `Measure ${task.id} with ${arm === "all" ? "all seven co-scientist mechanisms" : "all mechanisms disabled"}`, preconditions: ["JiuwenSwarm", "live model", "same task, template and budget"] });
    const reviewKey = randomUUID();
    let fixture: Awaited<ReturnType<typeof createProjectAndSession>> | undefined;
    const started = Date.now();
    const runs: Array<{ label: string; research: any; graph: any; metrics: ReturnType<typeof metrics> }> = [];
    try {
      fixture = await createProjectAndSession(page, {
        approvalMode: "always_allow",
        projectName: `Co-scientist full-stack ${reviewKey}`,
        sessionTitle: "Full-stack validation",
        model: { name: `Co-scientist full-stack ${reviewKey}`, baseUrl: real.E2E_LLM_BASE_URL, model: real.E2E_LLM_MODEL, apiToken: real.E2E_LLM_TOKEN },
      });
      const configured = await page.request.patch(`${apiBaseUrl()}/api/sessions/${fixture.session.id}`, {
        headers,
        data: { ideaTreeOverride: {
          explorationIntensity: "quick",
          maxDepth: 4,
          templateId: task.templateId,
          scoreDirection: "maximize",
          coScientist: enabledFlags(arm),
        } },
      });
      expect(configured.ok()).toBeTruthy();
      await openProjectSession(page, fixture);

      const runResearch = async (label: string) => {
        const before = new Set((await listIdeaResearches(page.request, fixture!.session.id, { headers, maxRetries: 2 }))
          .map(item => item.research.id));
        const content = `/idea-tree Use only the supplied materials, skip literature search, and call create_idea_research now with this objective. ${task.objective}`;
        if (label === "memory-continuation") {
          const response = await page.request.post(`${apiBaseUrl()}/api/sessions/${fixture!.session.id}/idea-tree/research`, {
            headers,
            data: { operation: "create", content },
          });
          expect(response.ok(), await response.text()).toBeTruthy();
        } else {
          await openProjectSession(page, fixture!);
          await page.locator("form.composer").getByRole("textbox").fill(content);
          await page.getByRole("button", { name: /^(Run analysis|运行分析)$/ }).click();
        }
        const readNew = async () => (await listIdeaResearches(page.request, fixture!.session.id, { headers, maxRetries: 2 }))
          .map(item => item.research).find(research => !before.has(research.id));
        await expect.poll(async () => {
          if (await readNew()) return "started";
          const statusResponse = await page.request.get(`${apiBaseUrl()}/api/sessions/${fixture!.session.id}/runs`, { headers });
          if (!statusResponse.ok()) return "waiting";
          const status = (await statusResponse.json())[0]?.status as string | undefined;
          return ["failed", "cancelled", "blocked"].includes(status ?? "") ? status : "waiting";
        }, { timeout: 600_000, intervals: [2000, 5000] }).toMatch(/^(started|failed|cancelled|blocked)$/);
        const id = (await readNew())?.id;
        expect(id, "JiuwenSwarm must invoke a new start-research tool call").toBeTruthy();
        await expect.poll(async () => (await readNew())?.status, { timeout: 1_800_000, intervals: [5000, 10_000] }).toMatch(terminal);
        const view = await getIdeaResearchView(page.request, fixture!.session.id, id!, { headers, maxRetries: 2 });
        const runMetrics = metrics(view.research, view.graph, Date.now() - started);
        runs.push({ label, research: view.research, graph: view.graph, metrics: runMetrics });
        expect(view.research.status, view.research.reason ?? undefined).toBe("completed");
        expect(view.graph.nodes.filter((node: any) => node.kind === "candidate" && node.score !== null).length).toBeGreaterThan(0);
      };

      await runResearch("primary");
      if (arm === "all") await runResearch("memory-continuation");

      const primary = runs[0];
      const top = primary.metrics.topCandidateIds.map(id => primary.graph.nodes.find((node: any) => node.id === id)).filter(Boolean);
      await info.attach("review-input", { contentType: "application/json", body: JSON.stringify({
        reviewKey, task: task.id, arm, objective: task.objective,
        candidates: top.map((node: any) => ({ hypothesis: node.hypothesis, plan: node.stages?.design?.text, assessment: node.insight, evidence: node.evidenceReview?.result?.sourceIds ?? [] })),
      }, null, 2) });
      const outcome = { reviewKey, task: task.id, arm, backend: "jiuwenswarm", model: real.E2E_LLM_MODEL, flags: enabledFlags(arm), runs, elapsedMs: Date.now() - started };
      await info.attach("research-outcome", { contentType: "application/json", body: JSON.stringify(outcome, null, 2) });
      console.log(`CO_SCIENTIST_FULL_RESULT ${JSON.stringify(outcome)}`);
      expect(primary.research.settings.coScientist).toEqual(enabledFlags(arm));
      if (arm === "all") {
        expect(runs).toHaveLength(2);
        expect(new Set(runs.map(run => run.research.id)).size).toBe(2);
        expect(runs[1].metrics.memoryRecords).toBeGreaterThan(runs[0].metrics.memoryRecords);
        expect(runs[0].metrics.scheduleEntries + runs[1].metrics.scheduleEntries).toBeGreaterThan(0);
        expect(runs[0].metrics.executionTotal + runs[1].metrics.executionTotal).toBeGreaterThan(0);
      }
    } finally {
      if (fixture) await cleanupJourney(page, fixture);
    }
  });
}
