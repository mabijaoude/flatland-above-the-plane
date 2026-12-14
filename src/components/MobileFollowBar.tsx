import { Box, Eye, ScanLine, Square } from "lucide-react";
import type { ResidentStatic, ResidentTelemetry } from "../types";

type MobileFollowBarProps = {
  resident: ResidentStatic;
  telemetry?: ResidentTelemetry;
  onOpenActions: () => void;
  onPickUp: () => void;
  onNativeView: () => void;
  onStop: () => void;
};

export function MobileFollowBar({
  resident,
  telemetry,
  onOpenActions,
  onPickUp,
  onNativeView,
  onStop
}: MobileFollowBarProps) {
  return (
    <aside className="mobile-follow-bar parchment-panel" aria-label={`Following ${resident.name}`}>
      {telemetry && <div className="follow-journey">
        <span>{telemetry.blockedReason || telemetry.intent}</span>
        {telemetry.routeStatus === "routing" && <progress aria-label="Journey progress" value={telemetry.routeProgress} max={1} />}
      </div>}
      <button
        type="button"
        className="mobile-follow-bar__resident"
        aria-label={`Open actions for ${resident.name}`}
        onClick={onOpenActions}
      >
        <Eye aria-hidden="true" />
        <span><small>Following</small><strong>{resident.name}</strong></span>
      </button>
      <button type="button" className="mobile-follow-bar__pickup" onClick={onPickUp}>
        <Box aria-hidden="true" />
        <span>Pick up</span>
      </button>
      <button type="button" aria-label="View through their eyes" onClick={onNativeView}>
        <ScanLine aria-hidden="true" />
        <span>View</span>
      </button>
      <button type="button" className="mobile-follow-bar__stop" aria-label="Stop following" onClick={onStop}>
        <Square aria-hidden="true" />
        <span>Stop</span>
      </button>
    </aside>
  );
}
