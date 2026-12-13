export type CameraBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export const VERTICAL_FOV = 48;
export const SURVEY_CAMERA_POSITION = { x: 0, y: 97, z: 28 } as const;
export const SURVEY_MIN_POLAR_DEGREES = 5;
export const SURVEY_MAX_POLAR_DEGREES = 60;
export const SURVEY_MIN_DISTANCE = 12;
export const SURVEY_MAX_DISTANCE = 260;

function clamp(value: number, minimum: number, maximum: number) {
  return Math.max(minimum, Math.min(maximum, value));
}

export function clampSurveyTarget(bounds: CameraBounds, target: { x: number; z: number }) {
  const width = Math.max(0, bounds.maxX - bounds.minX);
  const depth = Math.max(0, bounds.maxZ - bounds.minZ);
  const insetX = Math.min(12, width * 0.2);
  const insetZ = Math.min(10, depth * 0.2);
  return {
    x: clamp(target.x, bounds.minX + insetX, bounds.maxX - insetX),
    z: clamp(target.z, bounds.minZ + insetZ, bounds.maxZ - insetZ)
  };
}

/** Size the view to fit a given width and height in the focal plane. */
export function framingDistance(aspect: number, width: number, height: number) {
  return Math.max(height, width / Math.max(0.1, aspect)) / (2 * Math.tan(VERTICAL_FOV * Math.PI / 360));
}

export function overview(aspect: number) {
  // The centre of the street grid is empty at the start of the day. Start
  // narrow phones over the market where residents are already moving.
  if (aspect > 2.2) return { x: 0, z: 3, distance: framingDistance(aspect, 118, 54) };
  return {
    x: aspect < 0.85 ? -22 : 0,
    z: 5.3,
    distance: aspect < 0.85
      ? framingDistance(aspect, 51, 85)
      : Math.min(123, framingDistance(aspect, 134, 103))
  };
}