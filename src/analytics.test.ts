import { expect, it } from "vitest";
import { automatic, installQueue, validRuntime } from "./analytics";
import runtime from "../public/runtime-config.json";

it("queues Google commands as Arguments objects", () => {
  const target = {} as Window;
  installQueue(target);
  target.gtag("consent", "default", { ad_storage: "denied" });
  const command = target.dataLayer[0];
  expect(Object.prototype.toString.call(command)).toBe("[object Arguments]");
  expect(Array.isArray(command)).toBe(false);
  expect(Array.from(command)).toEqual(["consent", "default", { ad_storage: "denied" }]);
});

it("requires an enabled runtime and a same-origin policy", () => {
  expect(validRuntime(runtime.analytics)).toBe(false);
  const active = { ...runtime.analytics, provider: "ga4", enabled: true, measurementId: "G-TEST1" };
  expect(validRuntime(active)).toBe(true);
  expect(validRuntime({ ...active, regionPolicy: { ...active.regionPolicy, endpoint: "//invalid.test/" } })).toBe(false);
});

it("rejects inconsistent, stale and missing region decisions", () => {
  const valid = { region: "general", consentMode: "regional-basic", policyVersion: 1, requiresConsent: false, analyticsDefault: "granted" };
  expect(automatic(valid)).toBe(true);
  expect(automatic(undefined)).toBe(false);
  for (const diff of [{ policyVersion: 0 }, { region: "unknown" }, { requiresConsent: true }, { analyticsDefault: "denied" }]) {
    expect(automatic({ ...valid, ...diff })).toBe(false);
  }
});
