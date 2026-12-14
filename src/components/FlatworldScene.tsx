import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { InterventionTool } from "../experience";
import { DimensionalState, type CameraMode, type CameraPoseSave, type ExperienceMode, type QualityPreference, type RenderSnapshot, type ResidentStatic, type Vec2, type Venue, type WorldStatic } from "../types";
import { drawAtlas, focusTile } from "./atlas";
import "./atlas.css";
import { previewLandingIssue } from "../simulation/placement";
import { resolveBoundaryEditCandidate, type BoundaryEditAction, type BoundaryEditCandidate } from "./boundaryEditing";
import { groundInteractionIntent } from "./groundInteraction";
import {
  clampSurveyTarget,
  framingDistance,
  overview,
  VERTICAL_FOV,
  SURVEY_CAMERA_POSITION,
  SURVEY_MAX_DISTANCE,
  SURVEY_MAX_POLAR_DEGREES,
  SURVEY_MIN_DISTANCE,
  SURVEY_MIN_POLAR_DEGREES
} from "./cameraNavigation";
import { BOUNDARY_Y, SELECTION_Y } from "./sceneDepth";
import { citizenMarks } from "./citizenMarks";
import { MapRecovery } from "./MapRecovery";

export type SceneExperience = {
  mode: ExperienceMode;
  cameraMode: CameraMode;
  projection: "perspective" | "orthographic";
  selectedResidentId: number | null;
  followedResidentId: number | null;
  controlledResidentId: number | null;
  carriedResidentId: number | null;
  fallingResidentId: number | null;
  introActive: boolean;
  interventionTool: InterventionTool;
};

export type CameraInput = { forward: number; right: number; altitude: number; fast: boolean };

type SceneProps = {
  world: WorldStatic;
  residents: ResidentStatic[];
  snapshot?: RenderSnapshot;
  experience: SceneExperience;
  cameraInput: CameraInput;
  quality: QualityPreference;
  renderActive?: boolean;
  frameSignal: number;
  resetSignal: number;
  restorePose?: CameraPoseSave;
  restorePoseSignal: number;
  showTrade?: boolean;
  previewTarget?: Vec2 & { label?: string };
  venueFocus?: { center: Vec2; signal: number };
  onSelect: (id: number) => void;
  onWorldPoint: (point: Vec2) => void;
  onBoundaryEdit: (action: BoundaryEditAction, point: Vec2) => void;
  onCameraInteraction: () => void;
  onCameraPose: (pose: CameraPoseSave) => void;
  activationVerb?: "Click" | "Tap";
};

function CameraSet({ projection }: { projection: SceneExperience["projection"] }) {
  const { camera, set, size } = useThree();
  const perspective = useRef<THREE.PerspectiveCamera>(null);
  const orthographic = useRef<THREE.OrthographicCamera>(null);
  const initialized = useRef(false);

  useLayoutEffect(() => {
    const next = projection === "orthographic" ? orthographic.current : perspective.current;
    if (!next) return;
    if (!initialized.current) {
      initialized.current = true;
    } else if (next !== camera) {
      next.position.copy(camera.position);
      next.quaternion.copy(camera.quaternion);
    }
    if (next instanceof THREE.PerspectiveCamera) next.aspect = size.width / size.height;
    if (next instanceof THREE.OrthographicCamera) {
      next.left = -size.width / 2;
      next.right = size.width / 2;
      next.top = size.height / 2;
      next.bottom = -size.height / 2;
      next.zoom = Math.min(size.width / 150, size.height / 116);
    }
    next.updateProjectionMatrix();
    if (next !== camera) set({ camera: next });
  }, [camera, projection, set, size]);

  return (
    <>
      <perspectiveCamera name="atlas" ref={perspective} fov={VERTICAL_FOV} near={0.3} far={460} position={[SURVEY_CAMERA_POSITION.x, SURVEY_CAMERA_POSITION.y, SURVEY_CAMERA_POSITION.z]} />
      <orthographicCamera name="atlas" ref={orthographic} near={0.3} far={460} position={[0, 112, 18]} />
    </>
  );
}

function residentPose(snapshot: RenderSnapshot | undefined, residentId: number | null) {
  if (!snapshot || residentId === null || residentId >= snapshot.residentCount) return undefined;
  const offset = residentId * snapshot.stride;
  return {
    x: snapshot.data[offset],
    z: snapshot.data[offset + 1],
    rotation: snapshot.data[offset + 2]
  };
}

type SnapshotHistory = { previous?: RenderSnapshot; current?: RenderSnapshot; receivedAt: number };

function interpolatedPose(history: SnapshotHistory, residentId: number | null, now = performance.now()) {
  const current = history.current;
  if (!current || residentId === null || residentId >= current.residentCount) return undefined;
  const previous = history.previous && residentId < history.previous.residentCount ? history.previous : current;
  const currentOffset = residentId * current.stride;
  const previousOffset = residentId * previous.stride;
  const alpha = THREE.MathUtils.clamp((now - history.receivedAt) / (1000 / 15), 0, 1);
  let rotationDelta = current.data[currentOffset + 2] - previous.data[previousOffset + 2];
  while (rotationDelta > Math.PI) rotationDelta -= Math.PI * 2;
  while (rotationDelta < -Math.PI) rotationDelta += Math.PI * 2;
  const lateSeconds = THREE.MathUtils.clamp((now - history.receivedAt - 1000 / 15) / 1000, 0, 0.1);
  return {
    x: THREE.MathUtils.lerp(previous.data[previousOffset], current.data[currentOffset], alpha) + (current.data[currentOffset + 8] ?? 0) * lateSeconds,
    z: THREE.MathUtils.lerp(previous.data[previousOffset + 1], current.data[currentOffset + 1], alpha) + (current.data[currentOffset + 9] ?? 0) * lateSeconds,
    rotation: previous.data[previousOffset + 2] + rotationDelta * alpha,
    altitude: THREE.MathUtils.lerp(previous.data[previousOffset + 3], current.data[currentOffset + 3], alpha)
  };
}

function CameraController({ showTrade, previewTarget, snapshot, experience, cameraInput, frameSignal, resetSignal, venueFocus, restorePose, restorePoseSignal, controls, manualLookUntil, onCameraPose }: Pick<SceneProps, "showTrade" | "previewTarget" | "snapshot" | "experience" | "cameraInput" | "frameSignal" | "resetSignal" | "venueFocus" | "restorePose" | "restorePoseSignal" | "onCameraPose"> & { controls: React.RefObject<any>; manualLookUntil: React.MutableRefObject<number> }) {
  const { camera, size } = useThree();
  const temporaryView = useRef<{ aspect: number; position: THREE.Vector3; target: THREE.Vector3; zoom: number } | undefined>(undefined);
  const lastVenueFrame = useRef<string | undefined>(undefined);
  const automaticSurvey = useRef<{ aspect: number; lastInteraction: number } | undefined>(undefined);
  const lastFrameSignal = useRef(frameSignal);
  const lastResetSignal = useRef(resetSignal);
  const lastMode = useRef<string>("");
  const lastRestorePoseSignal = useRef(0);
  const lastTarget = useRef<THREE.Vector3 | undefined>(undefined);
  const lastCarriedId = useRef<number | null>(experience.carriedResidentId);
  const poseFrame = useRef(0);
  const history = useRef<SnapshotHistory>({ receivedAt: performance.now() });
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    if (!snapshot) return;
    history.current = { previous: history.current.current ?? snapshot, current: snapshot, receivedAt: performance.now() };
  }, [snapshot]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useFrame((_, dt) => {
    const orbit = controls.current;
    // The first frame can still see Fiber's temporary default camera.
    if (!orbit || camera !== orbit.object || camera.name !== "atlas") return;
    const aspect = size.width / Math.max(1, size.height);
    const experiment = snapshot?.experiment;
    if (experiment) {
      // Looking from the east keeps the destination to the right. Keep this
      // frame locked so that lifting, crossing and landing are distinguishable.
      const { origin, target } = experiment;
      const focus = new THREE.Vector3(origin.x, 1.85, (origin.z + target.z) / 2 + 1.7);
      const offset = new THREE.Vector3(0.77, 0.64, 0).normalize();
      camera.position.copy(focus).addScaledVector(offset, framingDistance(aspect, 26, 16.75));
      camera.lookAt(focus);
      orbit?.target.copy(focus);
      return;
    }
    // Frame a named destination even if it's across town from the lifted citizen.
    // Choosing again restores the original camera, as does closing the ledger.
    const named = experience.interventionTool === "reinsert" && previewTarget?.label ? previewTarget : undefined;
    if (named || (showTrade && experience.controlledResidentId === null && experience.carriedResidentId === null)) {
      if (temporaryView.current?.aspect !== aspect) {
        temporaryView.current ??= { aspect, position: camera.position.clone(), target: orbit.target.clone(), zoom: camera.zoom };
        temporaryView.current.aspect = aspect;
        const width = named ? 40 : 155;
        const height = named ? 28 : 114;
        const focus = named ? new THREE.Vector3(named.x, 0, named.z) : new THREE.Vector3(0, 0, 3);
        camera.position.set(0, 1, 0.15).setLength(Math.min(SURVEY_MAX_DISTANCE, framingDistance(aspect, width, height))).add(focus);
        if (camera instanceof THREE.OrthographicCamera) {
          camera.zoom = Math.min(size.width / width, size.height / height);
          camera.updateProjectionMatrix();
        }
        orbit.target.copy(focus);
        camera.lookAt(focus);
        orbit.update();
      }
      return;
    }
    if (temporaryView.current) {
      const { position, target, zoom } = temporaryView.current;
      camera.position.copy(position);
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      orbit.target.copy(target);
      camera.lookAt(target);
      orbit.update();
      temporaryView.current = undefined;
    }
    const survey = () => {
      const { x, y, z } = SURVEY_CAMERA_POSITION;
      const view = overview(aspect);
      automaticSurvey.current = { aspect, lastInteraction: manualLookUntil.current };
      const centre = camera instanceof THREE.OrthographicCamera ? new THREE.Vector3() : new THREE.Vector3(view.x, 0, view.z);
      camera.position.set(x, y, z).setLength(view.distance).add(centre);
      orbit.target.copy(centre);
      camera.lookAt(centre);
      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = Math.min(size.width / 150, size.height / 116);
        camera.updateProjectionMatrix();
      }
      orbit?.update();
    };
    const blend = (rate: number) => reducedMotion ? 1 : 1 - Math.exp(-dt * rate);
    const modeKey = `${experience.cameraMode}-${experience.followedResidentId}-${experience.controlledResidentId}-${experience.carriedResidentId}`;
    const trackedId = experience.carriedResidentId !== null
      ? experience.carriedResidentId
      : ["chase", "overhead", "native"].includes(experience.cameraMode)
      ? experience.controlledResidentId
      : experience.cameraMode === "follow"
        ? experience.followedResidentId
        : null;
    const tracked = interpolatedPose(history.current, trackedId);

    if (lastRestorePoseSignal.current !== restorePoseSignal && restorePose) {
      automaticSurvey.current = undefined;
      camera.position.set(...restorePose.position);
      orbit?.target.set(...restorePose.target);
      orbit?.update();
      lastRestorePoseSignal.current = restorePoseSignal;
      lastMode.current = modeKey;
    }

    const modeChanged = lastMode.current !== modeKey;
    const returningFromCarry = lastCarriedId.current !== null
      && experience.carriedResidentId === null
      && trackedId === lastCarriedId.current;
    lastCarriedId.current = experience.carriedResidentId;
    if (modeChanged) {
      lastMode.current = modeKey;
      lastTarget.current = undefined;
      if (tracked) {
        const target = new THREE.Vector3(tracked.x, experience.carriedResidentId === null ? 0.18 : Math.max(0.18, tracked.altitude), tracked.z);
        const forward = new THREE.Vector3(Math.sin(tracked.rotation), 0, Math.cos(tracked.rotation));
        if (!returningFromCarry) {
          if (experience.introActive) camera.position.set(tracked.x + 9.5, 6.2, tracked.z - 9);
          else if (experience.carriedResidentId !== null) camera.position.set(tracked.x + 5, tracked.altitude + 12, tracked.z + 16);
          else if (experience.cameraMode === "overhead") camera.position.set(tracked.x, 30, tracked.z + 8);
          else camera.position.copy(target).addScaledVector(forward, experience.cameraMode === "chase" ? -8.5 : -13.5).add(new THREE.Vector3(2.2, experience.cameraMode === "chase" ? 5.2 : 11, 0));
          orbit?.target.copy(target);
          camera.lookAt(target);
          orbit?.update();
        }
        lastTarget.current = target;
      } else if (experience.cameraMode === "survey") {
        survey();
      }
    }

    if (lastResetSignal.current !== resetSignal) {
      lastResetSignal.current = resetSignal;
      if (tracked) {
        const target = new THREE.Vector3(tracked.x, 0.18, tracked.z);
        const forward = new THREE.Vector3(Math.sin(tracked.rotation), 0, Math.cos(tracked.rotation));
        camera.position.copy(target).addScaledVector(forward, -8.5).add(new THREE.Vector3(0, 5.2, 0));
        orbit?.target.copy(target);
      } else {
        survey();
      }
      orbit?.update();
    }

    // A resize may follow the reset (for example, dismissing a bottom sheet).
    // Readjust an untouched overview, but preserve manual navigation and restores.
    const automatic = automaticSurvey.current;
    if (venueFocus || experience.cameraMode !== "survey" || tracked
      || cameraInput.forward || cameraInput.right || cameraInput.altitude
      || automatic?.lastInteraction !== manualLookUntil.current) {
      automaticSurvey.current = undefined;
    } else if (automatic && automatic.aspect !== aspect) {
      survey();
    }

    // Opening an inspector can resize the measured canvas on the next frame.
    // Reframe only when the destination, viewport, or camera owner changes,
    // leaving deliberate user pan and zoom alone after the transition.
    const venueFrame = venueFocus && [venueFocus.signal, size.width, size.height, modeKey].join("/");
    const focusChanged = lastVenueFrame.current !== venueFrame;
    lastVenueFrame.current = venueFrame;
    if (venueFocus && focusChanged) {
      const focus = new THREE.Vector3(venueFocus.center.x, 0, venueFocus.center.z);
      const offset = new THREE.Vector3(0, 1, 0.37).normalize();
      camera.position.copy(focus).addScaledVector(offset, framingDistance(aspect, 24, 23));
      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = Math.min(size.width / 24, size.height / 23);
        camera.updateProjectionMatrix();
      }
      orbit?.target.copy(focus);
      camera.lookAt(focus);
      orbit?.update();
    } else if (!tracked && (lastFrameSignal.current !== frameSignal || experience.cameraMode === "framed")) {
      const d = Math.min(SURVEY_MAX_DISTANCE, framingDistance(aspect, 150, 116));
      if (camera instanceof THREE.OrthographicCamera && lastFrameSignal.current !== frameSignal) {
        camera.zoom = Math.min(size.width / 150, size.height / 116);
        camera.updateProjectionMatrix();
      }
      camera.position.lerp(new THREE.Vector3(0, d, d * 0.1), blend(3.2));
      orbit?.target.lerp(new THREE.Vector3(0, 0, 0), blend(4));
      orbit?.update();
      lastFrameSignal.current = frameSignal;
    } else if (tracked && experience.carriedResidentId !== null) {
      const target = new THREE.Vector3(tracked.x, Math.max(0.18, tracked.altitude), tracked.z);
      if (lastTarget.current) {
        const carryDelta = target.clone().sub(lastTarget.current);
        if (experience.fallingResidentId === trackedId) carryDelta.y = 0;
        camera.position.add(carryDelta);
      }
      orbit?.target.lerp(target, blend(experience.fallingResidentId === trackedId ? 2.4 : 9));
      orbit?.update();
      lastTarget.current = target;
    } else if (tracked && experience.cameraMode === "chase") {
      const target = new THREE.Vector3(tracked.x, 0.18, tracked.z);
      const forward = new THREE.Vector3(Math.sin(tracked.rotation), 0, Math.cos(tracked.rotation));
      const lookAhead = target.clone().addScaledVector(forward, 2.1);
      if (performance.now() >= manualLookUntil.current) {
        const desiredPosition = target.clone().addScaledVector(forward, -8.5).add(new THREE.Vector3(0, 5.2, 0));
        camera.position.lerp(desiredPosition, blend(5.8));
        orbit?.target.lerp(lookAhead, blend(7.5));
      } else if (lastTarget.current) camera.position.add(target.clone().sub(lastTarget.current));
      orbit?.update();
      lastTarget.current = target;
    } else if (tracked && experience.cameraMode === "overhead") {
      const target = new THREE.Vector3(tracked.x, 0.18, tracked.z);
      camera.position.lerp(new THREE.Vector3(tracked.x, 30, tracked.z + 8), blend(6));
      orbit?.target.lerp(target, blend(8));
      orbit?.update();
      lastTarget.current = target;
    } else if (tracked && experience.cameraMode === "follow") {
      const target = new THREE.Vector3(tracked.x, 0.18, tracked.z);
      if (lastTarget.current) camera.position.add(target.clone().sub(lastTarget.current));
      orbit?.target.lerp(target, blend(8));
      orbit?.update();
      lastTarget.current = target;
    } else if (experience.cameraMode === "survey" && (experience.mode === "explore" || experience.mode === "intervene")) {
      const forward = orbit ? orbit.target.clone().sub(camera.position).setY(0) : new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).setY(0);
      if (forward.lengthSq() < 0.001) forward.set(0, 0, -1);
      forward.normalize();
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      const speed = (cameraInput.fast ? 34 : 15) * dt * Math.max(0.65, camera.position.y / 32);
      const delta = forward.multiplyScalar(cameraInput.forward * speed).add(right.multiplyScalar(cameraInput.right * speed));
      if (delta.lengthSq() || cameraInput.altitude) {
        camera.position.add(delta);
        camera.position.y = THREE.MathUtils.clamp(camera.position.y + cameraInput.altitude * speed, 6, 125);
        orbit?.target.add(delta);
        if (orbit) {
          orbit.update();
        }
      }
    }

    poseFrame.current += 1;
    if (poseFrame.current % 30 === 0) {
      const target = orbit?.target ?? new THREE.Vector3(0, 0, 0);
      onCameraPose({ position: [camera.position.x, camera.position.y, camera.position.z], target: [target.x, target.y, target.z], projection: experience.projection });
    }
  });
  return null;
}

function Atlas({ world, quality }: { world: WorldStatic; quality: QualityPreference }) {
  const gl = useThree(s => s.gl);
  const texture = useMemo(() => {
    // The print contains only immutable ground information. All topology,
    // resident and focus cues are drawn live, above the same coordinate space.
    const detail = quality === "lite" ? 12 : quality === "cinematic" ? 30 : 22;
    const density = Math.min(detail, Math.floor(gl.capabilities.maxTextureSize / (world.bounds.maxX - world.bounds.minX)));
    const map = new THREE.CanvasTexture(drawAtlas(world, density));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return map;
  }, [gl, quality, world.seed, world.generatorVersion]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[world.bounds.maxX - world.bounds.minX, world.bounds.maxZ - world.bounds.minZ]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** Move the active building label to the margin. The centre stays clear
 * when several people are sharing the same room. */
function VenueDetail({ venue, rehearsal }: { venue: Venue; rehearsal: boolean }) {
  const texture = useMemo(() => {
    const map = new THREE.CanvasTexture(focusTile(venue, rehearsal));
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    return map;
  }, [venue, rehearsal]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={[venue.center.x, BOUNDARY_Y / 2, venue.center.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[venue.size.x, venue.size.z]} />
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  );
}

/** Each live boundary and portal tick is a pair of coplanar triangles.
 * Drawing from the mutable network keeps opened sides genuinely blank. */
function Boundaries({ world }: { world: WorldStatic }) {
  const geometry = useMemo(() => {
    const vertices: number[] = [];
    function rule(a: Vec2, b: Vec2, width: number) {
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      const dx = Math.cos(angle) * width / 2;
      const dz = Math.sin(angle) * width / 2;
      const p = [a.x - dx + dz, BOUNDARY_Y, a.z - dz - dx];
      const q = [a.x - dx - dz, BOUNDARY_Y, a.z - dz + dx];
      const r = [b.x + dx - dz, BOUNDARY_Y, b.z + dz + dx];
      const s = [b.x + dx + dz, BOUNDARY_Y, b.z + dz - dx];
      vertices.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
    for (const wall of world.walls) rule(wall.a, wall.b, wall.heritage ? 0.26 : 0.19);
    for (const { a, b } of world.portals) {
      const angle = Math.atan2(b.z - a.z, b.x - a.x);
      const x = Math.sin(angle) * 0.35;
      const z = -Math.cos(angle) * 0.35;
      for (const p of [a, b]) rule({ x: p.x - x, z: p.z - z }, { x: p.x + x, z: p.z + z }, 0.19);
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    return result;
  }, [world.walls, world.portals]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial color="#192f3d" toneMapped={false} />
    </mesh>
  );
}

function TargetPreviewMarker({ point }: { point: Vec2 }) {
  const marker = useRef<THREE.Group>(null);
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useFrame(({ clock }) => {
    if (!marker.current) return;
    const pulse = reducedMotion ? 1 : 1 + Math.sin(clock.elapsedTime * 4.5) * 0.12;
    marker.current.scale.setScalar(pulse);
    marker.current.rotation.y = reducedMotion ? 0 : clock.elapsedTime * 0.35;
  });
  return (
    <group ref={marker} position={[point.x, 0.16, point.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.2, 1.55, 36]} />
        <meshBasicMaterial color="#fff4c8" transparent opacity={0.96} toneMapped={false} depthTest={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.78, 1.9, 36]} />
        <meshBasicMaterial color="#3f716b" transparent opacity={0.9} toneMapped={false} depthTest={false} />
      </mesh>
    </group>
  );
}

function ExperimentMarks({ snapshot }: { snapshot: RenderSnapshot }) {
  const { target, origin, stage, residentId } = snapshot.experiment!;
  const [trace, setTrace] = useState<THREE.Vector3[]>([]);
  // A record of the four settled worker positions, in the same 3D projection
  // as the motion. No predicted paths or fabricated collision/landing points.
  useLayoutEffect(() => {
    if (stage === "inside") {
      setTrace([new THREE.Vector3(origin.x, 0.05, origin.z)]);
    } else if (stage === "blocked" || stage === "above" || stage === "across" || stage === "outside") {
      const offset = residentId * snapshot.stride;
      const end = new THREE.Vector3(snapshot.data[offset], 0.05 + snapshot.data[offset + 3], snapshot.data[offset + 1]);
      setTrace(points => points.at(-1)?.equals(end) ? points : [...points, end]);
    }
  }, [stage, snapshot, residentId, origin.x, origin.z]);
  const gradient = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    const fade = context.createRadialGradient(64, 64, 9, 64, 64, 14.5);
    fade.addColorStop(0, "black");
    fade.addColorStop(1, "white");
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => gradient.dispose(), [gradient]);
  const ring = useMemo(() => Array.from({ length: 81 }, (_, i) => {
    const angle = i * Math.PI / 40;
    return new THREE.Vector3(Math.cos(angle) * 1.7, 0.01, Math.sin(angle) * 1.7);
  }), []);
  return (
    <>
      <mesh position={[origin.x, 0.04, (origin.z + target.z) / 2 + 1.7]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[128, 128]} />
        <meshBasicMaterial alphaMap={gradient} transparent color="#f6f0df" opacity={0.81} depthWrite={false} toneMapped={false} />
      </mesh>
      {trace.length > 1 && (
        <group>
          <mesh position={trace[0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.19, 0.33, 40]} />
            <meshBasicMaterial color="#a43b20" toneMapped={false} />
          </mesh>
          <Line points={trace} lineWidth={2.2} color="#a43b20" dashed dashSize={0.27} gapSize={0.18} toneMapped={false} />
        </group>
      )}
      <group position={[target.x, 0.035, target.z]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.7, 80]} />
          <meshBasicMaterial color="#147974" transparent opacity={0.14} depthWrite={false} toneMapped={false} />
        </mesh>
        <Line points={ring} lineWidth={3} color="#06645e" dashed dashSize={0.4} gapSize={0.26} toneMapped={false} />
        {stage !== "outside" &&
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.21, 32]} />
            <meshBasicMaterial color="#09645e" toneMapped={false} />
          </mesh>
        }
        <Html center position={[2.6, 0, 0]} style={{ pointerEvents: "none" }} zIndexRange={[2, 1]}>
          <span className="atlas-target">Outside</span>
        </Html>
      </group>
    </>
  );
}

type DestinationMark = {
  key: string;
  point: Vec2;
  radius: number;
};

function destinationMark(world: WorldStatic, snapshot: RenderSnapshot | undefined, residentId: number | null): DestinationMark | undefined {
  if (!snapshot || residentId === null) return undefined;
  const telemetry = snapshot.telemetry.find((resident) => resident.residentId === residentId);
  if (!telemetry) return undefined;

  const destinationId = telemetry.destinationBuildingId ?? telemetry.waitingVenueId;
  const normalizedName = telemetry.destinationName.trim().toLocaleLowerCase();
  const building = world.buildings.find((candidate) => candidate.id === destinationId)
    ?? world.buildings.find((candidate) => candidate.name.toLocaleLowerCase() === normalizedName || candidate.shortName.toLocaleLowerCase() === normalizedName);
  if (building) {
    return {
      key: `building-${building.id}`,
      point: building.center,
      radius: THREE.MathUtils.clamp(Math.min(building.size.x, building.size.z) * 0.2, 1.65, 2.55)
    };
  }

  const place = world.publicPlaces.find((candidate) => candidate.name.toLocaleLowerCase() === normalizedName);
  if (!place) return undefined;
  return {
    key: `place-${place.id}`,
    point: place.center,
    radius: THREE.MathUtils.clamp(Math.min(place.size.x, place.size.z) * 0.24, 1.65, 2.7)
  };
}

function DestinationPulse({ world, snapshot, selectedId }: { world: WorldStatic; snapshot?: RenderSnapshot; selectedId: number | null }) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.MeshBasicMaterial>(null);
  const reducedMotion = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const destination = useMemo(() => destinationMark(world, snapshot, selectedId), [selectedId, snapshot, world]);

  useFrame(({ camera, clock }) => {
    if (!group.current || !ring.current) return;
    const visible = Boolean(destination) && camera.position.y >= 11 && camera.position.y <= 132;
    group.current.visible = visible;
    if (!visible) return;
    const wave = reducedMotion ? 0.45 : (Math.sin(clock.elapsedTime * 2.25) + 1) / 2;
    group.current.scale.setScalar(1 + wave * 0.13);
    ring.current.opacity = 0.58 - wave * 0.22;
  });

  if (!destination) return null;
  return (
    <group ref={group} key={destination.key} position={[destination.point.x, 0.126, destination.point.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={9}>
        <ringGeometry args={[destination.radius, destination.radius + 0.11, 48]} />
        <meshBasicMaterial ref={ring} color="#c08b35" transparent opacity={0.5} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((rotation) => (
        <mesh key={rotation} position={[Math.cos(rotation) * (destination.radius + 0.42), 0, Math.sin(rotation) * (destination.radius + 0.42)]} rotation={[0, -rotation, 0]}>
          <boxGeometry args={[0.52, 0.022, 0.055]} />
          <meshBasicMaterial color="#9a6728" transparent opacity={0.72} depthTest={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function Residents({ residents, snapshot, selectedId, interactive = true }: { residents: ResidentStatic[]; snapshot?: RenderSnapshot; selectedId: number | null; interactive?: boolean }) {
  const invalidate = useThree(s => s.invalidate);
  const marks = useMemo(() => citizenMarks(residents), [residents]);
  useEffect(() => () => marks.dispose(), [marks]);
  const hits = useRef<THREE.InstancedMesh>(null);
  const selection = useRef<THREE.Mesh>(null);
  const hoverHalo = useRef<THREE.Mesh>(null);
  const hoverLabel = useRef<THREE.Group>(null);
  const heightGuide = useRef<THREE.Group>(null);
  const landingRing = useRef<THREE.Mesh>(null);
  const landingRingMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const landingCue = useRef<{ residentId: number; startedAt: number } | undefined>(undefined);
  const airborneGroundCue = useRef<THREE.Group>(null);
  const airborneShadowMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const labelledId = hoveredId ?? selectedId;
  useEffect(() => {
    if (!interactive) setHoveredId(null);
    return () => { document.body.style.cursor = ""; };
  }, [interactive]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const history = useRef<SnapshotHistory>({ receivedAt: performance.now() });

  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.experiment) invalidate();
    const previous = history.current.current;
    if (previous) {
      const count = Math.min(previous.residentCount, snapshot.residentCount);
      for (let residentId = 0; residentId < count; residentId += 1) {
        const previousState = previous.data[residentId * previous.stride + 4];
        const currentState = snapshot.data[residentId * snapshot.stride + 4];
        if (previousState === DimensionalState.BeingReinserted && currentState === DimensionalState.OnPlane) {
          landingCue.current = { residentId, startedAt: performance.now() };
          break;
        }
      }
    }
    history.current = { previous: history.current.current ?? snapshot, current: snapshot, receivedAt: performance.now() };
  }, [snapshot]);

  useFrame(({ camera, size }) => {
    if (!snapshot) return;
    if (snapshot.experiment && (landingCue.current || performance.now() - history.current.receivedAt < 110)) invalidate();
    residents.forEach((resident, index) => {
      const pose = interpolatedPose(history.current, resident.id);
      if (!pose) return;
      marks.update(index, pose);
      if (hits.current) {
        dummy.position.set(pose.x, 0.34 + pose.altitude, pose.z);
        const hitRadius = Math.max(1.75, resident.radius * 1.85);
        dummy.scale.set(hitRadius, 1, hitRadius);
        dummy.updateMatrix();
        hits.current.setMatrixAt(index, dummy.matrix);
      }
    });
    marks.upload();
    if (hits.current) hits.current.instanceMatrix.needsUpdate = true;
    if (selection.current) {
      if (selectedId === null || selectedId >= snapshot.residentCount) selection.current.visible = false;
      else {
        const resident = residents[selectedId];
        const pose = interpolatedPose(history.current, selectedId);
        if (!pose) return;
        selection.current.visible = true;
        selection.current.position.set(pose.x, SELECTION_Y + pose.altitude, pose.z);
        selection.current.scale.setScalar(resident.radius * 1.27);
      }
    }
    if (airborneGroundCue.current && airborneShadowMaterial.current) {
      const selectedState = selectedId === null ? DimensionalState.OnPlane : snapshot.data[selectedId * snapshot.stride + 4];
      const pose = interpolatedPose(history.current, selectedId);
      const airborne = selectedState !== DimensionalState.OnPlane;
      airborneGroundCue.current.visible = airborne && Boolean(pose);
      if (airborne && pose && selectedId !== null) {
        const resident = residents[selectedId];
        airborneGroundCue.current.position.set(pose.x, 0.102, pose.z);
        const scale = resident.radius * (1.05 + Math.min(10, pose.altitude) * 0.025);
        airborneGroundCue.current.scale.setScalar(scale);
        if (heightGuide.current) heightGuide.current.scale.y = Math.max(0, pose.altitude - 0.09) / (6 * scale);
        airborneShadowMaterial.current.opacity = THREE.MathUtils.clamp(0.34 - pose.altitude * 0.02, 0.1, 0.31);
      }
    }
    if (hoverLabel.current) {
      const pose = interpolatedPose(history.current, labelledId);
      hoverLabel.current.visible = Boolean(pose);
      if (pose) {
        const label = hoverLabel.current;
        label.position.set(pose.x, 0.1 + pose.altitude, pose.z);
        const pixelsPerUnit = camera instanceof THREE.OrthographicCamera
          ? camera.zoom
          : size.height / (0.89 * camera.position.distanceTo(label.position));
        const rise = Math.max(18 / pixelsPerUnit, 1.18);
        label.position.add(new THREE.Vector3(0, rise, 0).applyQuaternion(camera.quaternion));
      }
    }
    if (hoverHalo.current) {
      const pose = interpolatedPose(history.current, hoveredId);
      hoverHalo.current.visible = Boolean(pose) && hoveredId !== selectedId;
      if (pose && hoveredId !== null) {
        hoverHalo.current.position.set(pose.x, 0.092 + pose.altitude, pose.z);
        hoverHalo.current.scale.setScalar(residents[hoveredId].radius * 1.3);
      }
    }
    if (landingRing.current && landingRingMaterial.current) {
      const cue = landingCue.current;
      const elapsed = cue ? (performance.now() - cue.startedAt) / 620 : 1;
      const pose = cue ? interpolatedPose(history.current, cue.residentId) : undefined;
      if (!cue || !pose || elapsed >= 1) {
        landingRing.current.visible = false;
        if (elapsed >= 1) landingCue.current = undefined;
      } else {
        const radius = residents[cue.residentId]?.radius ?? 1;
        landingRing.current.visible = true;
        landingRing.current.position.set(pose.x, 0.105, pose.z);
        landingRing.current.scale.setScalar(radius * (1.15 + elapsed * 1.35));
        landingRingMaterial.current.opacity = 0.72 * (1 - elapsed);
      }
    }
  });

  return (
    <group>
      <mesh geometry={marks.geometry} frustumCulled={false}>
        <meshBasicMaterial map={marks.texture} alphaTest={0.45} toneMapped={false} />
      </mesh>
      {interactive && (
        <instancedMesh
          ref={hits}
          args={[undefined, undefined, residents.length]}
          frustumCulled={false}
          onPointerOver={(event) => {
            event.stopPropagation();
            const resident = event.instanceId === undefined ? undefined : residents[event.instanceId];
            setHoveredId(resident?.id ?? null);
            document.body.style.cursor = resident ? "pointer" : "default";
          }}
          onPointerOut={() => {
            setHoveredId(null);
            document.body.style.cursor = "default";
          }}
        >
          <cylinderGeometry args={[1, 1, 0.65, 12]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </instancedMesh>
      )}
      <mesh ref={selection} rotation={[Math.PI / 2, 0, 0]} renderOrder={2}>
        <torusGeometry args={[1, 0.049, 8, 64]} />
        <meshBasicMaterial color="#bc4524" transparent toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={hoverHalo} visible={false} rotation={[Math.PI / 2, 0, 0]} renderOrder={20}>
        <torusGeometry args={[1, 0.025, 8, 40]} />
        <meshBasicMaterial color="#3f716b" transparent opacity={0.72} toneMapped={false} depthTest={false} />
      </mesh>
      <mesh ref={landingRing} visible={false} rotation={[Math.PI / 2, 0, 0]} renderOrder={21}>
        <torusGeometry args={[1, 0.045, 8, 48]} />
        <meshBasicMaterial ref={landingRingMaterial} color="#f0cb6e" transparent opacity={0} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      <group ref={airborneGroundCue} visible={false} renderOrder={19}>
        <group ref={heightGuide} visible={snapshot?.experiment?.stage !== "above"}>
          <Line points={[[0, 0, 0], [0, 6, 0]]} dashed dashSize={0.24} gapSize={0.22} lineWidth={2.8} color="#bb4825" toneMapped={false} />
        </group>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1, 40]} />
          <meshBasicMaterial ref={airborneShadowMaterial} color="#302b25" transparent opacity={0.18} depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.16, 0.035, 8, 40]} />
          <meshBasicMaterial color="#8b4c2a" transparent opacity={0.72} depthTest={false} depthWrite={false} toneMapped={false} />
        </mesh>
      </group>
      <group ref={hoverLabel} visible={false}>
        {labelledId !== null && (
          <Html center zIndexRange={[3, 2]} style={{ pointerEvents: "none" }}>
            <span className="atlas-name">{residents[labelledId]?.name}</span>
          </Html>
        )}
      </group>
    </group>
  );
}

function BoundaryEditHighlight({
  candidate,
  onApply,
  onActionEngagementChange
}: {
  candidate: BoundaryEditCandidate;
  onApply: () => void;
  onActionEngagementChange: (engaged: boolean) => void;
}) {
  const dx = candidate.b.x - candidate.a.x;
  const dz = candidate.b.z - candidate.a.z;
  const length = Math.hypot(dx, dz);
  const remove = candidate.action === "cut";
  return (
    <group>
      <mesh
        position={[(candidate.a.x + candidate.b.x) / 2, 0.2, (candidate.a.z + candidate.b.z) / 2]}
        rotation={[0, -Math.atan2(dz, dx), 0]}
        renderOrder={40}
      >
        <boxGeometry args={[length, 0.12, 0.66]} />
        <meshBasicMaterial
          color={remove ? "#b94f46" : "#2e8067"}
          transparent
          opacity={0.9}
          toneMapped={false}
          depthTest={false}
          depthWrite={false}
        />
      </mesh>
      <Html
        center
        position={[candidate.point.x, 0.75, candidate.point.z]}
        zIndexRange={[11, 0]}
        style={{ pointerEvents: "none" }}
      >
        <div
          className="boundary-toggle-hit-area"
          onPointerEnter={() => onActionEngagementChange(true)}
          onPointerLeave={() => onActionEngagementChange(false)}
          onFocusCapture={() => onActionEngagementChange(true)}
          onBlurCapture={() => onActionEngagementChange(false)}
        >
          <button
            type="button"
            className={`boundary-toggle-action ${remove ? "is-remove" : "is-add"}`}
            data-boundary-action={candidate.action}
            aria-label={remove ? "Remove wall and create an opening" : "Add wall and seal this opening"}
            onPointerDown={(event) => event.stopPropagation()}
            onPointerUp={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onApply();
            }}
          >
            <span aria-hidden="true">{remove ? "−" : "+"}</span>
            {remove ? "Remove wall" : "Add wall"}
          </button>
        </div>
      </Html>
    </group>
  );
}

function GroundInteraction({ world, mode, tool, residents, snapshot, carriedId, activationVerb, onApply, onBoundaryEdit, onSelectNear }: { world: WorldStatic; mode: ExperienceMode; tool: InterventionTool; residents: ResidentStatic[]; snapshot?: RenderSnapshot; carriedId: number | null; activationVerb: "Click" | "Tap"; onApply: (point: Vec2) => void; onBoundaryEdit: (action: BoundaryEditAction, point: Vec2) => void; onSelectNear: (point: Vec2) => void }) {
  const [placementPoint, setPlacementPoint] = useState<Vec2>();
  const [boundaryCandidate, setBoundaryCandidate] = useState<BoundaryEditCandidate>();
  const boundaryCandidateRef = useRef<BoundaryEditCandidate | undefined>(undefined);
  const pendingBoundaryCandidate = useRef<BoundaryEditCandidate | undefined>(undefined);
  const pendingBoundaryKey = useRef<string | undefined>(undefined);
  const boundarySwapTimer = useRef<ReturnType<typeof window.setTimeout> | undefined>(undefined);
  const boundaryActionEngaged = useRef(false);
  const pointerDown = useRef<{ x: number; y: number } | undefined>(undefined);
  const interactionIntent = groundInteractionIntent(mode, tool);
  const boundaryEditing = interactionIntent === "edit-boundary";
  const placementActive = interactionIntent === "place";
  const selectable = interactionIntent === "select";
  const boundaryDistance = activationVerb === "Tap" ? 6 : 4;
  const makePlacementPreview = (point: Vec2) => {
    if (!snapshot || carriedId === null) return { point, valid: false, reason: "Select a lifted citizen first." };
    const issue = previewLandingIssue(world, residents, snapshot, carriedId, point);
    return { point, valid: !issue, reason: issue ?? (activationVerb === "Tap" ? "Tap to land here." : "Click to mark this spot.") };
  };
  const placementPreview = placementPoint && placementActive ? makePlacementPreview(placementPoint) : undefined;
  const clearBoundarySwap = useCallback(() => {
    if (boundarySwapTimer.current !== undefined) window.clearTimeout(boundarySwapTimer.current);
    boundarySwapTimer.current = undefined;
    pendingBoundaryCandidate.current = undefined;
    pendingBoundaryKey.current = undefined;
  }, []);
  const replaceBoundaryCandidate = useCallback((candidate: BoundaryEditCandidate | undefined) => {
    clearBoundarySwap();
    boundaryCandidateRef.current = candidate;
    setBoundaryCandidate(candidate);
  }, [clearBoundarySwap]);
  const updateDesktopBoundaryCandidate = useCallback((candidate: BoundaryEditCandidate | undefined) => {
    if (boundaryActionEngaged.current) return;
    const current = boundaryCandidateRef.current;
    if (current?.id === candidate?.id && current?.action === candidate?.action) {
      clearBoundarySwap();
      return;
    }
    if (!current) {
      replaceBoundaryCandidate(candidate);
      return;
    }
    const candidateKey = candidate ? `${candidate.id}:${candidate.action}` : "none";
    if (pendingBoundaryKey.current === candidateKey) return;
    clearBoundarySwap();
    pendingBoundaryCandidate.current = candidate;
    pendingBoundaryKey.current = candidateKey;
    boundarySwapTimer.current = window.setTimeout(() => {
      if (boundaryActionEngaged.current) return;
      boundaryCandidateRef.current = pendingBoundaryCandidate.current;
      setBoundaryCandidate(pendingBoundaryCandidate.current);
      boundarySwapTimer.current = undefined;
      pendingBoundaryCandidate.current = undefined;
      pendingBoundaryKey.current = undefined;
    }, 550);
  }, [clearBoundarySwap, replaceBoundaryCandidate]);

  useEffect(() => {
    replaceBoundaryCandidate(undefined);
    setPlacementPoint(undefined);
  }, [boundaryEditing, placementActive, replaceBoundaryCandidate, world.topologyVersion]);

  useEffect(() => () => clearBoundarySwap(), [clearBoundarySwap]);

  return (
    <>
      <mesh
        position={[0, 0.11, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerDown={(event: ThreeEvent<PointerEvent>) => {
          if (!boundaryEditing && !placementActive && !selectable) return;
          pointerDown.current = { x: event.clientX, y: event.clientY };
        }}
        onPointerLeave={() => { if (activationVerb === "Click") setPlacementPoint(undefined); }}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => {
          const point = { x: event.point.x, z: event.point.z };
          if (boundaryEditing && activationVerb === "Click") {
            updateDesktopBoundaryCandidate(resolveBoundaryEditCandidate(world, point, boundaryDistance));
          }
          else if (placementActive) setPlacementPoint(point);
        }}
        onPointerUp={(event: ThreeEvent<PointerEvent>) => {
          if ((!boundaryEditing && !placementActive && !selectable) || !pointerDown.current) return;
          const distance = Math.hypot(event.clientX - pointerDown.current.x, event.clientY - pointerDown.current.y);
          pointerDown.current = undefined;
          if (selectable) {
            if (distance < (activationVerb === "Tap" ? 16 : 7)) onSelectNear({ x: event.point.x, z: event.point.z });
            return;
          }
          if (boundaryEditing) {
            if (distance < (activationVerb === "Tap" ? 16 : 7)) {
              replaceBoundaryCandidate(resolveBoundaryEditCandidate(world, { x: event.point.x, z: event.point.z }, boundaryDistance));
            }
            return;
          }
          const preview = makePlacementPreview({ x: event.point.x, z: event.point.z });
          if (distance < (activationVerb === "Tap" ? 14 : 5) && preview.valid) {
            setPlacementPoint(undefined);
            onApply(preview.point);
          } else setPlacementPoint(preview.point);
        }}
      >
        <planeGeometry args={[world.bounds.maxX - world.bounds.minX, world.bounds.maxZ - world.bounds.minZ]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {placementActive && placementPreview && (
        <group position={[placementPreview.point.x, 0.14, placementPreview.point.z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.25, 1.45, 40]} />
            <meshBasicMaterial color={placementPreview.valid ? "#3f716b" : "#b9654a"} toneMapped={false} />
          </mesh>
          <Html center zIndexRange={[7, 5]} style={{ pointerEvents: "none" }}>
            <span className={`atlas-placement${placementPreview.valid ? "" : " is-invalid"}`}>
              {placementPreview.reason}
            </span>
          </Html>
        </group>
      )}
      {boundaryEditing && boundaryCandidate && (
        <BoundaryEditHighlight
          candidate={boundaryCandidate}
          onActionEngagementChange={(engaged) => {
            boundaryActionEngaged.current = engaged;
            if (engaged) clearBoundarySwap();
          }}
          onApply={() => {
            replaceBoundaryCandidate(undefined);
            onBoundaryEdit(boundaryCandidate.action, boundaryCandidate.point);
          }}
        />
      )}
    </>
  );
}

function Scene(props: SceneProps) {
  const controls = useRef<any>(null);
  const manualLookUntil = useRef(0);
  const experiment = props.snapshot?.experiment;
  const centre = experiment?.origin ?? props.venueFocus?.center;
  const focusedVenue = centre && props.world.buildings.find(v => v.center.x === centre.x && v.center.z === centre.z);
  const orbitEnabled = !experiment && props.experience.cameraMode !== "native";
  const surveyOrbit = props.experience.cameraMode === "survey" || props.experience.cameraMode === "framed";
  const constrainSurveyOrbit = () => {
    const orbit = controls.current;
    if (!surveyOrbit || !orbit) return;

    const camera = orbit.object as THREE.Camera;
    const clampedTarget = clampSurveyTarget(props.world.bounds, orbit.target);
    const correctionX = clampedTarget.x - orbit.target.x;
    const correctionZ = clampedTarget.z - orbit.target.z;
    if (correctionX || correctionZ) {
      orbit.target.x = clampedTarget.x;
      orbit.target.z = clampedTarget.z;
      camera.position.x += correctionX;
      camera.position.z += correctionZ;
    }

  };
  const selectNearestResident = (point: Vec2) => {
    if (!props.snapshot) return;
    let nearestId: number | null = null;
    let nearestDistance = props.activationVerb === "Tap" ? 5 : 3.25;
    for (const resident of props.residents) {
      const pose = residentPose(props.snapshot, resident.id);
      if (!pose) continue;
      const distance = Math.hypot(pose.x - point.x, pose.z - point.z);
      if (distance < nearestDistance) {
        nearestId = resident.id;
        nearestDistance = distance;
      }
    }
    if (nearestId !== null) props.onSelect(nearestId);
  };
  return (
    <>
      <CameraSet projection={props.experience.projection} />
      <Atlas world={props.world} quality={props.quality} />
      {focusedVenue && <VenueDetail venue={focusedVenue} rehearsal={!!experiment} /> }
      <Boundaries world={props.world} />
      {props.showTrade && props.snapshot && <DeliveryRoutes snapshot={props.snapshot} residents={props.residents} />}
      {!experiment && <DestinationPulse world={props.world} snapshot={props.snapshot} selectedId={props.experience.selectedResidentId} />}
      {props.previewTarget && !experiment && <>
        <TargetPreviewMarker point={props.previewTarget} />
        {props.experience.interventionTool === "reinsert" && (
          <Html center position={[props.previewTarget.x, 0.3, props.previewTarget.z]} zIndexRange={[6, 4]} style={{ pointerEvents: "none" }}>
            <span className="map-folio">{props.previewTarget.label ?? "Marked spot"}</span>
          </Html>
        )}
      </>}
      {experiment && props.snapshot && <ExperimentMarks snapshot={props.snapshot} />}
      <Residents
        residents={props.residents}
        snapshot={props.snapshot}
        selectedId={experiment?.residentId ?? props.experience.selectedResidentId}
        interactive={!experiment && props.experience.carriedResidentId === null && props.experience.mode === "explore" && !(["cut", "seal", "reinsert"] as string[]).includes(props.experience.interventionTool)}
      />
      {!experiment && <GroundInteraction
        world={props.world}
        mode={props.experience.mode}
        tool={props.experience.interventionTool}
        residents={props.residents}
        snapshot={props.snapshot}
        carriedId={props.experience.carriedResidentId}
        activationVerb={props.activationVerb ?? "Click"}
        onApply={props.onWorldPoint}
        onBoundaryEdit={props.onBoundaryEdit}
        onSelectNear={selectNearestResident}
      />}
      <OrbitControls
        ref={controls}
        makeDefault
        enabled={orbitEnabled}
        enablePan={surveyOrbit}
        minDistance={surveyOrbit ? SURVEY_MIN_DISTANCE : 4}
        maxDistance={surveyOrbit ? SURVEY_MAX_DISTANCE : 80}
        maxPolarAngle={THREE.MathUtils.degToRad(surveyOrbit ? SURVEY_MAX_POLAR_DEGREES : 75)}
        minPolarAngle={THREE.MathUtils.degToRad(surveyOrbit ? SURVEY_MIN_POLAR_DEGREES : 12)}
        screenSpacePanning={false}
        touches={{ ONE: surveyOrbit ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }}
        enableDamping
        dampingFactor={0.09}
        mouseButtons={{ LEFT: surveyOrbit ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
        onChange={constrainSurveyOrbit}
        onStart={() => {
          manualLookUntil.current = Number.POSITIVE_INFINITY;
          props.onCameraInteraction();
        }}
        onEnd={() => { manualLookUntil.current = performance.now() + 1200; }}
      />
      <CameraController
        showTrade={props.showTrade}
        previewTarget={props.previewTarget}
        snapshot={props.snapshot}
        experience={props.experience}
        cameraInput={props.cameraInput}
        frameSignal={props.frameSignal}
        resetSignal={props.resetSignal}
        venueFocus={props.venueFocus}
        restorePose={props.restorePose}
        restorePoseSignal={props.restorePoseSignal}
        controls={controls}
        manualLookUntil={manualLookUntil}
        onCameraPose={props.onCameraPose}
      />
    </>
  );
}

export function FlatworldScene(props: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [renderer, setRenderer] = useState<THREE.WebGLRenderer | "failed">();
  const failed = renderer === "failed";

  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element || failed) return;
    const lost = (event: Event) => {
      event.preventDefault();
      setRenderer("failed");
    };
    // Start on the actual canvas before Fiber measures it. Renderer creation
    // otherwise runs inside an async configure() outside React error boundaries.
    element.addEventListener("webglcontextlost", lost);
    try {
      const options = { alpha: true, antialias: true, powerPreference: "high-performance" } as const;
      const context = element.getContext("webgl2", options) as WebGL2RenderingContext | null;
      if (!context || context.isContextLost()) setRenderer("failed");
      else setRenderer(new THREE.WebGLRenderer({ canvas: element, context, ...options }));
    } catch {
      setRenderer("failed");
    }
    return () => element.removeEventListener("webglcontextlost", lost);
  }, [failed]);

  if (failed) return <MapRecovery {...props} onRetry={() => setRenderer(undefined)} />;
  return (
    <Canvas
      ref={canvas}
      style={renderer ? undefined : { display: "none" }}
      flat
      id={props.snapshot?.experiment ? "experiment-canvas" : "flatworld-canvas"}
      // Keep simulation state live, but do not draw a hidden 3D view behind
      // Native vision or long-form reading. Returning resumes the frame loop.
      frameloop={props.renderActive === false ? "never" : props.snapshot?.experiment ? "demand" : "always"}
      tabIndex={props.snapshot?.experiment ? -1 : 0}
      aria-label={props.snapshot?.experiment ? "Soren and the Closed Room" : "Interactive map of Flatland"}
      onContextMenu={(event) => event.preventDefault()}
      dpr={props.quality === "cinematic" ? [1, 2] : [1, 1.5]}
      gl={renderer}
    >
      <Scene {...props} />
    </Canvas>
  );
}

/** Mark the actual remaining waypoints. No line is drawn through a sealed room. */
function DeliveryRoutes({ snapshot, residents }: { snapshot: RenderSnapshot; residents: ResidentStatic[] }) {
  const e = snapshot.economy;
  if (!e) return null;
  const open = e.market.until > (snapshot.day - 1) * 1440 + snapshot.timeMinutes;
  return <>
    {open && <Html center position={[0, 0.3, 1]} zIndexRange={[6, 4]} style={{ pointerEvents: "none" }}>
      <span className="map-folio stall-mark">Penny market</span>
    </Html>}
    {snapshot.telemetry.map((t, id) => {
      const order = e.accounts[id]?.parcel;
      const offset = id * snapshot.stride;
      if (!order || snapshot.data[offset + 4] !== 0) return null;
      const print = order.kind === "print";
      const x = snapshot.data[offset], z = snapshot.data[offset + 1];
      const points: [number, number, number][] = [[x, 0.17, z]];
      for (const pt of t.deliveryRoute ?? []) points.push([pt.x, 0.17, pt.z]);
      return <group key={id}>
        {points.length > 1 && <Line points={points} color={print ? "#ad3d20" : "#136963"} lineWidth={2} dashed dashSize={1.1} gapSize={0.6} />}
        <Html center position={[x, 0.22, z]} zIndexRange={[7, 5]} style={{ pointerEvents: "none" }}>
          <span className={"map-folio " + (print ? "print-route" : "food-route")}>{residents[id]?.name.split(" ")[0]}</span>
        </Html>
      </group>;
    })}
  </>;
}
