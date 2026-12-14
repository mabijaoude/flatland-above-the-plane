/// <reference lib="webworker" />
import type { SimCommand, WorkerMessage } from "../types";
import { ClosedRoomExperiment } from "./experiment";
import { FlatworldSimulation } from "./simulation";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const simulation = new FlatworldSimulation(1884);
let experiment: ClosedRoomExperiment | undefined;
let lastEventId: number | undefined;
let initialized = false;
const STEP_INTERVAL_MS = 1000 / 30;
const SNAPSHOT_INTERVAL_MS = 1000 / 15;

function post(message: WorkerMessage, transfer: Transferable[] = []) {
  scope.postMessage(message, transfer);
}

function snapshot() {
  const current = simulation.snapshot();
  post({
    type: "snapshot",
    experiment: experiment?.status,
    tick: current.tick,
    timeMinutes: current.timeMinutes,
    day: current.day,
    stride: current.stride,
    residentCount: current.residentCount,
    telemetry: current.telemetry,
    economy: current.economy,
    buffer: current.data.buffer as ArrayBuffer
  }, [current.data.buffer as ArrayBuffer]);
}

function events() {
  const latestId = simulation.events.at(-1)?.id;
  if (latestId === lastEventId) return;
  post({ type: "events", events: simulation.events });
  lastEventId = latestId;
}

function ready() {
  post({ type: "ready", world: simulation.world, residents: simulation.getResidentStatics(), events: simulation.events });
  lastEventId = simulation.events.at(-1)?.id;
}

function result(command: SimCommand["type"], response: { ok: boolean; message: string }, residentId?: number, requestId?: number) {
  post({ type: "command-result", command, ok: response.ok, message: response.message, residentId, requestId });
}

function publishMutation(response: { ok: boolean }) {
  if (!response.ok) return;
  snapshot();
  events();
}

scope.onmessage = ({ data: command }: MessageEvent<SimCommand>) => {
  if (experiment && command.type !== "experiment") {
    result(command.type, { ok: false, message: "Leave the experiment to change or save your town." });
    return;
  }
  switch (command.type) {
    case "initialize":
      if (command.experiment) experiment = new ClosedRoomExperiment(simulation, command.seed);
      else simulation.initialize(command.seed);
      initialized = true;
      ready();
      snapshot();
      break;
    case "experiment":
      if (!experiment) {
        result(command.type, { ok: false, message: "Open a temporary experiment first." });
      } else if (command.action === "reset") {
        experiment = new ClosedRoomExperiment(simulation);
        ready();
        snapshot();
      } else {
        const response = experiment.act(command.action, command.reducedMotion);
        snapshot();
        events();
        result(command.type, response, experiment.status.residentId);
      }
      break;
    case "begin-resident-control": {
      const response = simulation.beginControl(command.residentId);
      result(command.type, response, command.residentId, command.requestId);
      publishMutation(response);
      break;
    }
    case "set-resident-input":
      simulation.setInput(command.residentId, command.move, command.sprint, command.sequence, command.sentAt);
      break;
    case "set-resident-steering":
      simulation.setSteeringInput(command.residentId, command.forward, command.turn, command.sprint, command.sequence, command.sentAt);
      break;
    case "end-resident-control": {
      const response = simulation.endControl(command.residentId, command.resumeRoutine);
      result(command.type, response, command.residentId, command.requestId);
      publishMutation(response);
      break;
    }
    case "recover-resident": {
      const response = simulation.recoverResident(command.residentId);
      result(command.type, response, command.residentId);
      publishMutation(response);
      break;
    }
    case "create-resident": {
      const response = simulation.createResident(command.profile);
      if (response.ok) post({ type: "residents-changed", residents: simulation.getResidentStatics() });
      result(command.type, response, response.resident?.id, command.requestId);
      publishMutation(response);
      break;
    }
    case "lift": {
      const response = simulation.lift(command.residentId);
      result(command.type, response, command.residentId);
      publishMutation(response);
      break;
    }
    case "move-lifted":
      simulation.moveLifted(command.residentId, command.target, command.altitude);
      break;
    case "rotate-lifted":
      simulation.rotateLifted(command.residentId, command.radians);
      break;
    case "drop": {
      const response = simulation.drop(command.residentId, command.target, command.reducedMotion, command.venueId);
      if (!response.ok) result(command.type, response, command.residentId);
      publishMutation(response);
      break;
    }
    case "reinsert": {
      const response = simulation.reinsert(command.residentId, command.target);
      result(command.type, response, command.residentId);
      publishMutation(response);
      break;
    }
    case "cut-at": {
      const response = simulation.cutAt(command.target);
      result(command.type, response);
      if (response.ok) post({ type: "world-changed", world: simulation.world });
      publishMutation(response);
      break;
    }
    case "seal-at": {
      const response = simulation.sealAt(command.target);
      result(command.type, response);
      if (response.ok) post({ type: "world-changed", world: simulation.world });
      publishMutation(response);
      break;
    }
    case "reset-plane": {
      const response = simulation.resetPlane();
      result(command.type, response);
      post({ type: "world-changed", world: simulation.world });
      publishMutation(response);
      break;
    }
    case "undo-intervention": {
      const response = simulation.undoIntervention();
      result(command.type, response);
      if (response.ok) {
        post({ type: "world-changed", world: simulation.world });
      }
      publishMutation(response);
      break;
    }
    case "ring-market": {
      const response = simulation.ringMarket();
      result(command.type, response);
      publishMutation(response);
      break;
    }
    case "set-clock":
      simulation.setClock(command.paused, command.timeScale);
      snapshot();
      break;
    case "request-save":
      post({ type: "save-result", requestId: command.requestId, save: simulation.save() });
      break;
    case "load-save":
      simulation.load(command.save);
      ready();
      snapshot();
      break;
  }
};

setInterval(() => {
  if (!initialized) return;
  if (experiment) {
    if (!experiment.moving) return;
    // Always publish the settled frame, even between regular animation samples.
    if (experiment.step()) snapshot();
    simulation.takeCompletedDrops();
    events();
    return;
  }
  simulation.step();
  const completedDrops = simulation.takeCompletedDrops();
  if (completedDrops.length) snapshot();
  events();
  completedDrops.forEach((completion) => {
    result("drop", completion, completion.residentId);
  });
}, STEP_INTERVAL_MS);

setInterval(() => {
  if (initialized && (!experiment || experiment.moving)) snapshot();
}, SNAPSHOT_INTERVAL_MS);
