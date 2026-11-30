import { expect } from "@playwright/test";
import { apiBaseUrl, authorizationHeader } from "./e2e-auth.js";
import { test } from "./helpers/e2e.ts";
import { getIdeaResearchView, listIdeaResearches } from "./helpers/idea-research-api.ts";
import { ideaResearchModel } from "./helpers/idea-research-model.ts";
import { cleanupJourney, createProjectAndSession, openProjectSession } from "./helpers/journeys.ts";

const designs = [
  { hypothesis: "Design A: paper fiber laminate coating with calcium carbonate binder", direction: "Fiber Laminate", score: 7.3 },
  { hypothesis: "Design B: paper fiber laminate coating using calcium carbonate and wax binder", direction: "Fiber Laminate", score: 7.2 },
  { hypothesis: "Design C: paper fiber laminate coating using calcium carbonate and starch binder", direction: "Fiber Laminate", score: 7.1 },
  { hypothesis: "Design D: use removable silicone seal to block moisture at packaging seams", direction: "Removable Seal", score: 7.0 },
];
const gap = "Check A's recovery rate after humidity conditioning";
const flags = ["audit", "evidence", "pairwise", "proximity"] as const;
const arms = [[], ...flags.map(flag => [flag]), [...flags], ...flags.map(flag => flags.filter(other => flag !== other))];

for (const arm of arms) {
  const name = arm.join("+") || "baseline";
  /**
   * E2E-META
   * Purpose: Verify the four optional research mechanisms and their ablations on the JiuwenSwarm entry path.
   * Steps:
   *   1. Start an isolated Session for each arm via /idea-tree.
   *   2. Verify completion, provenance, evidence feedback, shortlist ordering and call counts.
   * Environment: JiuwenSwarm backend with SCIENCE_AGENT_IDEA_EVIDENCE_CORPUS set to test/fixtures/co-scientist-evidence.json.
   * Type: mocked
   * LLM: Local HTTP fixture; all workflow, persistence and MCP handoff paths are real.
   * WebSearch: none
   * PaperSources: synthetic packaging fixture
   * MCP: start-research tool exposed to JiuwenSwarm by ScienceDiscovery.
   * OtherExternal: none
   * Credentials: isolated E2E_API_TOKEN
   * CostSideEffects: no external cost; temporary projects and models removed.
   */
  test(`Co-scientist ablation ${name}`, { tag: ["@mocked", "@category:e2e", "@os:linux", "@arch:amd64", "@model:mock", "@sandbox:bubblewrap", "@isolation:global"] }, async ({ page, journey }, info) => {
    test.setTimeout(120_000);
    const headers = authorizationHeader();
    journey.scenario({ goal: `Check the fixed packaging task with ${name}`, preconditions: ["JiuwenSwarm", "local model and evidence fixtures"] });
    const backend = await page.request.get(`${apiBaseUrl()}/api/web/settings`, { headers });
    expect(backend.ok()).toBeTruthy();
    expect((await backend.json()).backend).toBe("jiuwenswarm");
    const stub = await ideaResearchModel({ holdDesign: false, respond(payload, system) {
      if (payload.maximumCandidates) {
        const parentId = payload.selectedParentIds[0];
        return { candidates: designs.slice(payload.round === 1 ? 0 : 2, payload.round === 1 ? 2 : 4)
          .map(({ hypothesis, direction }) => ({ hypothesis, direction, parentId, refinements: [], explorationType: "explore", rationale: "Cover this alternative in the screening fixture" })),
        reason: "Compare fixed fixture designs" };
      }
      if (payload.gap) {
        if (!payload.sources.some((source: any) => source.id === "packaging-rh-fixture-01")) return { text: "No matching fixture source", outcome: "unresolved", sourceIds: [] };
        return { text: "A did not meet the recovery requirement at the specified humidity.", outcome: "contradicted", sourceIds: ["packaging-rh-fixture-01"] };
      }
      if (payload.A && payload.B) {
        const winner = payload.A.hypothesis.startsWith("Design B") ? "A" : payload.B.hypothesis.startsWith("Design B") ? "B" : "tie";
        return { text: "B offers the more feasible control in the fixture.", winner };
      }
      if (payload.perspective) {
        const design = designs.find(row => payload.candidate.text?.includes(row.hypothesis));
        return { text: "Fixture appraisal", score: design?.score ?? 1 };
      }
      if (payload.assessments) return {
        text: "Fixture appraisal", strengths: [], failureModes: [], uncertainties: [],
        evidenceGaps: payload.candidate.text?.includes("Design A:") ? [gap] : [], recommendedNextMoves: [], constraintFlags: [], confidence: 0.7,
      };
      if (payload.hypothesis && system.includes("falsifiable research design")) return { text: payload.hypothesis };
      return undefined;
    } });
    let fixture: Awaited<ReturnType<typeof createProjectAndSession>> | undefined;
    try {
      fixture = await createProjectAndSession(page, { model: { ...stub, name: `Co-scientist ${name}` }, approvalMode: "always_allow", projectName: `Co-scientist ${name}`, sessionTitle: "Packaging research" });
      const sessionId = fixture.session.id;
      const configured = await page.request.patch(`${apiBaseUrl()}/api/sessions/${sessionId}`, { headers, data: {
        ideaTreeOverride: { templateId: "scientific-hypothesis-general/v1", maxDepth: 4, explorationIntensity: "quick", coScientist: Object.fromEntries(flags.map(flag => [flag, arm.includes(flag)])) },
      } });
      expect(configured.ok()).toBeTruthy();
      await openProjectSession(page, fixture);
      await page.locator("form.composer").getByRole("textbox").fill("/idea-tree Start a quick research on humidity-durable paper packaging. Use the supplied fixture material; skip literature search.");
      const started = Date.now();
      await page.getByRole("button", { name: /^(Run analysis|运行分析)$/ }).click();
      const read = async () => (await listIdeaResearches(page.request, sessionId, { headers }))[0]?.research;
      await expect.poll(async () => (await read())?.status, { timeout: 90_000, intervals: [250, 500, 1000] })
        .toMatch(/^(completed|interrupted|ended|budget_exhausted)$/);
      const id = (await read())!.id;
      const { research, graph } = await getIdeaResearchView(page.request, sessionId, id, { headers });
      expect(research.status, research.reason ?? undefined).toBe("completed");
      const candidates = graph.nodes.filter(node => node.kind === "candidate" && typeof node.score === "number");
      expect(candidates).toHaveLength(4);
      expect(research.settings.coScientist).toEqual(Object.fromEntries(flags.map(flag => [flag, arm.includes(flag)])));
      const rubric = [...candidates].sort((a, b) => b.score! - a.score!).map(node => node.id);
      const recommended = research.recommendedCandidateIds ?? rubric.slice(0, 3);
      const top = recommended.map(candidateId => designs.findIndex(row => row.hypothesis === candidates.find(node => node.id === candidateId)?.hypothesis));
      expect(top[0]).toBe(arm.includes("pairwise") ? 1 : 0);
      const mechanisms = new Set(top.map(index => designs[index].direction)).size;
      expect(mechanisms).toBe(arm.includes("proximity") ? 2 : 1);
      const evidenceFeedback = stub.requests.filter(({ payload }) => payload.maximumCandidates && payload.evidenceFindings?.[0]?.result?.outcome === "contradicted").length;
      expect(evidenceFeedback).toBe(arm.includes("evidence") ? 1 : 0);
      const audited = (research.activities ?? []).filter(activity => typeof activity.inputHash === "string" && typeof activity.resultHash === "string").length;
      expect(audited).toBe(arm.includes("audit") ? stub.requests.length : 0);
      expect(Boolean(research.researchManifest)).toBe(arm.includes("audit"));
      const result = { name, backend: "jiuwenswarm", model: "fixture", status: research.status, elapsedMs: Date.now() - started,
        candidates: candidates.length, calls: stub.requests.length, tokens: research.tokens, audited, evidenceFeedback,
        citations: candidates.find(node => node.hypothesis === designs[0].hypothesis)?.evidenceReview?.result?.sourceIds ?? [],
        comparisons: research.pairwiseComparisons?.length ?? 0, top: top.map(index => String.fromCharCode(65 + index)), mechanisms };
      console.log(`CO_SCIENTIST_RESULT ${JSON.stringify(result)}`);
      await info.attach("co-scientist-result", { body: JSON.stringify(result, null, 2), contentType: "application/json" });
    } finally {
      if (fixture) await cleanupJourney(page, fixture);
      await stub.stop();
    }
  });
}
