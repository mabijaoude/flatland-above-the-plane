import { afterEach, describe, expect, it, vi } from "vitest";
import type { SimCommand, WorkerMessage } from "../types";

async function worker() {
  vi.useFakeTimers();
  vi.resetModules();
  const messages: WorkerMessage[] = [];
  vi.stubGlobal("self", {
    postMessage: (message: WorkerMessage) => messages.push(structuredClone(message))
  });
  await import("./simulation.worker");
  return {
    send: (data: SimCommand) => self.onmessage!({ data } as MessageEvent<SimCommand>),
    latest: <T extends WorkerMessage["type"]>(type: T) =>
      messages.filter((message): message is Extract<WorkerMessage, { type: T }> => message.type === type).at(-1)!
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("worker publication", () => {
  it("publishes a market once, including a paused snapshot and event", async () => {
    const { send, latest } = await worker();
    send({ type: "initialize", seed: 1884 });
    send({ type: "set-clock", paused: true });
    send({ type: "ring-market" });
    expect(latest("command-result").ok).toBe(true);
    const current = latest("snapshot");
    expect(current.economy?.market.day).toBe(current.day);
    expect(latest("events").events.at(-1)?.type).toBe("trade");
    send({ type: "ring-market" });
    expect(latest("command-result").ok).toBe(false);
  });

  it("publishes the newest events even as the retained length stays at 160, and after a load", async () => {
    const { send, latest } = await worker();
    send({ type: "initialize", seed: 1884 });
    send({ type: "set-clock", paused: true });
    const target = { x: 0, z: 0 };
    for (let cycle = 0; cycle < 100; cycle++) {
      send({ type: "lift", residentId: 18 });
      send({ type: "reinsert", residentId: 18, target });
    }
    send({ type: "request-save", requestId: 1 });
    const save = latest("save-result").save;
    const published = latest("events").events;
    expect(save.events).toHaveLength(120);
    expect(published).toHaveLength(160);
    expect(published.at(-1)?.id).toBeGreaterThan(160);
    expect(published.slice(-120)).toEqual(save.events);
    send({ type: "load-save", save });
    const restoredTail = latest("ready").events.at(-1)!.id;
    send({ type: "lift", residentId: 18 });
    expect(latest("events").events.at(-1)!.id).toBe(restoredTail + 1);
  });

  it("keeps experiment commands separate from sandbox actions and save requests", async () => {
    const { send, latest } = await worker();
    send({ type: "initialize", seed: 1884, experiment: true });
    const initial = latest("snapshot");
    expect(initial.experiment?.stage).toBe("inside");
    vi.advanceTimersByTime(1000);
    expect(latest("snapshot")).toBe(initial);
    send({ type: "cut-at", target: { x: 36, z: 12 } });
    expect(latest("command-result").ok).toBe(false);
    send({ type: "request-save", requestId: 1 });
    expect(latest("save-result")).toBeUndefined();
    for (const action of ["lift", "cross", "return"] as const) {
      send({ type: "experiment", action, reducedMotion: true });
      vi.advanceTimersByTime(300);
    }
    const settled = latest("snapshot");
    expect(settled.experiment).toMatchObject({ stage: "outside", boundaryUnchanged: true, planarRoute: false });
    vi.advanceTimersByTime(1000);
    expect(latest("snapshot")).toBe(settled);
    send({ type: "experiment", action: "reset" });
    expect(latest("snapshot").experiment?.stage).toBe("inside");
    send({ type: "experiment", action: "lift" });
    vi.advanceTimersByTime(600);
    const midLift = latest("snapshot");
    expect(midLift.experiment?.stage).toBe("lifting");
    expect(new Float32Array(midLift.buffer)[midLift.experiment!.residentId * midLift.stride + 3]).toBeGreaterThan(0);
    send({ type: "experiment", action: "reset" });
    vi.advanceTimersByTime(1000);
    expect(latest("snapshot").experiment?.stage).toBe("inside");
  });
});
