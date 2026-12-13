import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Box, Check, ChevronsDown, ChevronsUp, Footprints, RotateCcw } from "lucide-react";
import { SimulationClient } from "../simulation/client";
import type { ExperimentAction, ExperimentStatus, RenderSnapshot, WorkerMessage } from "../types";
import { FlatworldScene } from "./FlatworldScene";
import { Seal } from "./Seal";
import "./closed-room.css";

type Stage = ExperimentStatus["stage"];
const steps = {
  inside:    [1, "Can Soren walk out?", "Soren Abbott lives in two dimensions. A single unbroken line surrounds him. Try walking to the mark outside.", "Try walking", "walk", Footprints],
  walking:   [1, "Can Soren walk out?", "Watch where his path meets the wall.", "Walking…", null, Footprints],
  blocked:   [2, "The line stops him.", "You can see inside the room because you’re above it. Take Soren with you, in a direction he can’t point to.", "Lift Soren", "lift", ChevronsUp],
  lifting:   [2, "Out of Flatland", "Soren is leaving his two-dimensional world.", "Lifting…", null, ChevronsUp],
  above:     [3, "Where did he go?", "To anyone in Flatland, Soren has vanished. From here, you can move him past the line without touching it.", "Cross the boundary", "cross", ArrowRight],
  crossing:  [3, "Across the line", "Soren is passing above the boundary. The wall lies entirely in the plane.", "Crossing…", null, ArrowRight],
  across:    [4, "Above the street", "Soren is still out of sight to the townspeople. Lower him onto the mark. Where will he reappear?", "Return to the plane", "return", ChevronsDown],
  returning: [4, "Back to Flatland", "Soren is descending to the street.", "Returning…", null, ChevronsDown],
  outside:   [4, "Soren is outside.", "The room is still sealed. A third direction gave Soren a way out. Could a fourth do the same for us?", "Explore the 4D analogy", "study", Box],
  error:     [0, "Experiment interrupted", "", "Retry", "reset", RotateCcw]
} as const;

type RoomProps = {
  onExit: () => void;
  onStudy: () => void;
  onSource: () => void;
  reducedMotion: boolean;
  covered: boolean;
  fromCover: boolean;
};

const idle = { forward: 0, right: 0, altitude: 0, fast: false };
const observe = () => {};

export function ClosedRoom({ onExit, onStudy, onSource, reducedMotion, covered, fromCover }: RoomProps) {
  const worker = useRef<SimulationClient | null>(null);
  const [town, setTown] = useState<Extract<WorkerMessage, { type: "ready" }>>();
  const [frame, setFrame] = useState<RenderSnapshot>();
  const [failure, setFailure] = useState("");
  const [pending, setPending] = useState<Stage>();
  const primary = useRef<HTMLButtonElement>(null);
  const room = frame?.experiment;
  const stage = failure ? "error" : room?.stage;
  const [number, title, copy, actionLabel, action, Icon] = steps[stage ?? "inside"];
  const waiting = !stage || !action || pending === stage;

  useEffect(() => {
    const client = new SimulationClient({ experiment: true });
    worker.current = client;
    client.subscribeLifecycle(state => {
      if (state.status === "error") setFailure(state.message);
    });
    client.subscribe(message => {
      if (message.type === "ready") setTown(message);
      if (message.type === "snapshot") setFrame({ ...message, data: new Float32Array(message.buffer) });
      if (message.type === "command-result" && !message.ok) setFailure(message.message);
    });
    return () => client.dispose();
  }, []);

  useEffect(() => {
    if (stage !== pending && stage) setPending(undefined);
    if (!waiting) return;
    const id = setTimeout(() => setFailure("The experiment stopped responding. Your town is still safe."), 10000);
    return () => clearTimeout(id);
  }, [stage, pending, waiting]);

  useEffect(() => {
    if (!covered) primary.current?.focus({ preventScroll: true });
  }, [covered]);

  const run = (step: ExperimentAction | "study" | null) => {
    if (step === "study") return onStudy();
    const client = worker.current;
    if (!step || !client) return;
    if (step === "reset") {
      setFailure("");
      setPending(undefined);
      setFrame(undefined);
      setTown(undefined);
      client.restart();
      primary.current?.focus({ preventScroll: true });
      return;
    }
    if (waiting) return;
    setPending(stage);
    client.send({ type: "experiment", action: step, reducedMotion });
  };

  return (
    <section className="closed-room paper-grain" aria-labelledby="room-title" inert={covered} data-stage={stage}>
      <header className="room-header">
        <button onClick={onExit}><ArrowLeft />{fromCover ? "Back to title" : "Return to my town"}</button>
        <div><Seal /><h2 id="room-title">The Closed Room</h2></div>
        <button onClick={() => run("reset")} aria-label="Restart experiment"><RotateCcw /><span>Restart</span></button>
      </header>
      <div className="room-content">
        <div className="room-map">
          {town && frame && room && (
            <FlatworldScene
              world={town.world} residents={town.residents} snapshot={frame}
              experience={{
                mode: "explore", cameraMode: "survey", projection: "perspective", selectedResidentId: room.residentId,
                followedResidentId: null, controlledResidentId: null, carriedResidentId: null,
                fallingResidentId: null, introActive: false, interventionTool: "none"
              }}
              cameraInput={idle} quality="auto" renderActive={!covered} frameSignal={0} resetSignal={0} restorePoseSignal={0}
              onSelect={observe} onWorldPoint={observe} onBoundaryEdit={observe}
              onCameraInteraction={observe} onCameraPose={observe}
            />
          )}
        </div>
        <aside className="room-notes">
          <div className="room-text" aria-live="polite" aria-atomic="true">
            <div className="room-index">
              <span>{stage === "outside" ? "Observation" : "Experiment"} {number > 0 && <>0{number} / 04</>}</span>
              <i aria-hidden="true">{[1,2,3,4].map(i => <b key={i} className={i <= number ? "filled" : ""} />)}</i>
            </div>
            <h3>{stage ? title : "Preparing the room…"}</h3>
            {stage && <p>{stage === "error" ? failure || room?.message : copy}</p>}
            {room && stage !== "error" && (
              <dl>
                <div><dt>Boundary</dt><dd>{room.boundaryUnchanged ? "Unchanged" : "Changed"}</dd></div>
                <div><dt>Route in 2D</dt><dd>{room.planarRoute ? "Open" : "None"}</dd></div>
                <div><dt>Soren</dt><dd>{stage === "outside" ? <><Check /> Outside</> :
                  stage === "above" || stage === "across" || stage === "crossing" ? "Above the plane" :
                  stage === "lifting" ? "Rising" : stage === "returning" ? "Descending" : "Inside"}</dd></div>
              </dl>
            )}
          </div>
          <button ref={primary} className="ink-button" aria-disabled={waiting} onClick={() => run(action)}>
            <Icon />{stage ? actionLabel : "Preparing…"}
          </button>
          <div className="room-bottom">
            {stage === "outside" ? (
              <button onClick={onSource}><BookOpen />Read section 17</button>
            ) : <span>Temporary experiment · Your town stays untouched</span>}
          </div>
        </aside>
      </div>
    </section>
  );
}
