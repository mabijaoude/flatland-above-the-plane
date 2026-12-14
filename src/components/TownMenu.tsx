import { forwardRef, useState } from "react";
import {
  BookOpenText,
  Compass,
  BookMarked, ChartNoAxesCombined, Layers, Orbit, UserRoundPlus, X,
  Eye,
  Frame,
  HelpCircle,
  History,
  Info,
  Map,
  Pause,
  Play,
  RotateCcw,
  Save,
  ScanLine
} from "lucide-react";
import type { CameraMode, ExperienceMode, QualityPreference } from "../types";

export const TOWN_MENU_SECTION_TITLES = ["Town", "View & pace", "Library"] as const;

type TownMenuProps = {
  open: boolean;
  introActive: boolean;
  hasSidePanel: boolean;
  mode: ExperienceMode;
  projection: "perspective" | "orthographic";
  camera: CameraMode;
  controlled: boolean;
  carrying: boolean;
  nativeViewAvailable: boolean;
  paused: boolean;
  timeScale: number;
  quality: QualityPreference;
  savedAt?: string;
  saveDirty: boolean;
  storageProtected?: boolean;
  onClose: () => void;
  onFrameTown: () => void;
  onToggleProjection: () => void;
  onSetCamera: (camera: CameraMode) => void;
  onTogglePaused: () => void;
  onSetTimeScale: (value: number) => void;
  onSetQuality: (quality: QualityPreference) => void;
  onOpenMarket: () => void;
  onCreate: () => void;
  onOpenStudy: () => void;
  onOpenBook: () => void;
  onExperiment: () => void;
  onOpenGazette: () => void;
  onReplayGuidedVisit: () => void;
  onSave: () => void;
  onRecall: () => void;
  onStartNewTown: () => void;
  onOpenHelp: () => void;
  onOpenAbout: () => void;
};

function savedTimeLabel(savedAt: string | undefined) {
  if (!savedAt) return undefined;
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return undefined;
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export const TownMenu = forwardRef<HTMLElement, TownMenuProps>(function TownMenu({
  open,
  introActive,
  hasSidePanel,
  mode,
  projection,
  camera,
  controlled,
  carrying,
  nativeViewAvailable,
  paused,
  timeScale,
  quality,
  savedAt,
  saveDirty,
  storageProtected,
  onClose,
  onFrameTown,
  onToggleProjection,
  onSetCamera,
  onTogglePaused,
  onSetTimeScale,
  onSetQuality,
  onOpenMarket,
  onCreate,
  onOpenStudy,
  onOpenBook,
  onExperiment,
  onOpenGazette,
  onReplayGuidedVisit,
  onSave,
  onRecall,
  onStartNewTown,
  onOpenHelp,
  onOpenAbout
}, ref) {
  const [page, setPage] = useState(0);
  const savedTime = savedTimeLabel(savedAt);
  const saveStatus = storageProtected ? "Autosave off" : saveDirty
    ? "Unsaved changes"
    : savedAt
      ? savedTime ? `Saved ${savedTime}` : "Saved locally"
      : "Autosave ready";
  const actThenClose = (action: () => void) => () => {
    action();
    onClose();
  };

  if (!open || introActive) return null;
  const busy = controlled || carrying;
  const reason = carrying ? "Place your citizen first" : controlled ? "Stop control first" : "";
  return (
    <aside ref={ref} id="town-controls" className={"town-panel" + (hasSidePanel ? " alongside" : "")}
      aria-labelledby="town-menu-title">
      <header>
        <div><p className="eyebrow">Town menu</p><h2 id="town-menu-title">Manage Flatland</h2></div>
        <button className="panel-x" aria-label="Dismiss town controls" onClick={onClose}><X /></button>
      </header>
      <nav className="index-tabs" aria-label="Town menu sections">
        {TOWN_MENU_SECTION_TITLES.map((title, i) =>
          <button type="button" key={title} data-town-menu-autofocus={page === i || undefined}
            aria-pressed={page === i} onClick={() => setPage(i)}>{title}</button>)}
      </nav>
      <div className="index-page" key={page}>
        {page === 0 && <>
          <div className="index-block">
            <button aria-keyshortcuts="L" disabled={busy} onClick={onOpenMarket}><ChartNoAxesCombined />Market &amp; deliveries{busy ? <small>{reason}</small> : <kbd aria-hidden="true">L</kbd>}</button>
            <button onClick={onOpenGazette}><BookOpenText />Town Gazette</button>
            <button onClick={onCreate} disabled={busy}><UserRoundPlus />Create a citizen{busy && <small>{reason}</small>}</button>
            <button aria-keyshortcuts="H" onClick={onOpenHelp}><HelpCircle />Controls &amp; shortcuts<kbd aria-hidden="true">H</kbd></button>
          </div>
          <div className="index-block saves">
            <p className="eyebrow">This browser <span role="status">{saveStatus}</span></p>
            <button className="primary" onClick={actThenClose(onSave)} disabled={storageProtected}><Save />Save current town</button>
            <button onClick={onRecall} disabled={!savedAt}><History />Restore saved town<small>{savedTime || "No save yet"}</small></button>
            <button className="danger" onClick={onStartNewTown}><RotateCcw />Start a new town</button>
          </div>
        </>}
        {page === 1 && <>
          <div className="index-block">
            <p className="eyebrow">Town clock</p>
            <button onClick={onTogglePaused}>{paused ? <Play /> : <Pause />}{paused ? "Resume town" : "Pause town"}<kbd aria-hidden="true">P</kbd></button>
            <div className="index-tabs" role="group" aria-label="Town speed">
              {[1, 4, 8, 16].map(n => <button key={n} aria-pressed={n === timeScale} disabled={controlled}
                onClick={() => onSetTimeScale(n)}>{n}×</button>)}
            </div>
            {controlled && <p className="index-caption">The clock stays at 1× during direct control.</p>}
          </div>
          <div className="index-block">
            <p className="eyebrow">Camera</p>
            {mode === "explore" && <>
              <button onClick={actThenClose(onFrameTown)}><Frame />Frame town</button>
              <button onClick={actThenClose(onToggleProjection)}><Map />{projection === "perspective" ? "Map view" : "Perspective"}<kbd aria-hidden="true">O</kbd></button>
            </>}
            {controlled && !carrying &&
              <button onClick={actThenClose(() => onSetCamera(camera === "overhead" ? "chase" : "overhead"))}>
                <Eye />{camera === "overhead" ? "Chase view" : "Overhead"}<kbd aria-hidden="true">F</kbd>
              </button>}
            {nativeViewAvailable && !carrying &&
              <button onClick={actThenClose(() => onSetCamera(camera === "native" ? (controlled ? "chase" : "follow") : "native"))}>
                <ScanLine />{camera === "native" ? "Leave native" : "Native vision"}<kbd aria-hidden="true">V</kbd>
              </button>}
            <label>Visual detail<select value={quality} onChange={event => onSetQuality(event.target.value as QualityPreference)}>
              <option value="auto">Auto</option><option value="cinematic">Cinematic</option><option value="balanced">Balanced</option><option value="lite">Lite</option>
            </select></label>
          </div>
        </>}
        {page === 2 && <>
          <div className="index-block">
            <p className="eyebrow">Try an experiment</p>
            <button onClick={onReplayGuidedVisit} disabled={busy}><Compass />Guided visit<small>{reason || "90 seconds"}</small></button>
            <button onClick={onExperiment}><Layers />Try the Closed Room</button>
            <button onClick={onOpenStudy}><Orbit />The 4D analogy</button>
          </div>
          <div className="index-block">
            <p className="eyebrow">Edwin A. Abbott · 1884</p>
            <button onClick={onOpenBook}><BookMarked />Read the book</button>
            <button onClick={onOpenAbout}><Info />Source &amp; context</button>
          </div>
        </>}
      </div>
    </aside>
  );
});
