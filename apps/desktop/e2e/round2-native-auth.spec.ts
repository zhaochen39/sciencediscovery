import { test, expect } from "./round2-native-fixture.js";

test.describe("Round2 native Windows local token recovery", { tag: ["@category:st", "@status:reviewed", "@isolation:global", "@os:windows", "@arch:amd64", "@model:mock", "@mocked"] }, () => {
  test("R2-APPC-008 actual non-health 401 responses on both UI and control API origins open the native token recovery page", { annotation: { type: "case", description: "R2-APPC-008" } }, async ({ native, product }) => {
    const unauthorized = await fetch(`${product.origin}/api/models`, { headers: { authorization: "Bearer owned-invalid-token" } });
    expect(unauthorized.status).toBe(401);
    await native.renderer(async () => { await fetch("/api/models", { headers: { authorization: "Bearer owned-invalid-token" } }).catch(() => {}); }).catch(() => {});
    await expect.poll(() => native.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.getURL())).toMatch(/\/fallback\.html$/);
    expect(await native.renderer(() => Boolean((window as any).sdShell))).toBe(true);
    await native.restart();
    expect(await native.renderer(() => Boolean(document.querySelector(".app-shell")))).toBe(true);
    await native.app.evaluate(async ({ BrowserWindow }, url) => {
      await BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript(`fetch(${JSON.stringify(url)}, { headers: { authorization: "Bearer owned-invalid-token" } }).catch(() => {})`).catch(() => {});
    }, `${product.origin}/api/models`);
    await expect.poll(() => native.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.getURL())).toMatch(/\/fallback\.html$/);
    expect(await native.renderer(() => Boolean(document.querySelector("input")))).toBe(true);
  });
});
