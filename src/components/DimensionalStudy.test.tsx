import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DimensionalStudy, sectionAt } from "./DimensionalStudy";

describe("paired sections of a sphere and a hypersphere", () => {
  it("distinguishes an absent visitor, tangent point and maximum section", () => {
    expect(sectionAt(-1.25)).toEqual({ radius: null, phase: "Before contact" });
    expect(sectionAt(-1)).toEqual({ radius: 0, phase: "A single point" });
    expect(sectionAt(0)).toEqual({ radius: 1, phase: "Widest section" });
    expect(sectionAt(1)).toEqual({ radius: 0, phase: "A single point" });
    expect(sectionAt(1.25)).toEqual({ radius: null, phase: "Passed through" });
  });

  it("keeps the radius symmetric as the section grows and shrinks", () => {
    expect(sectionAt(-.6)).toEqual({ radius: .8, phase: "Growing" });
    expect(sectionAt(.6)).toEqual({ radius: .8, phase: "Shrinking" });
    for (let step = 0; step <= 100; step++) {
      const offset = step / 100;
      const radius = sectionAt(offset).radius!;
      expect(radius).toEqual(sectionAt(-offset).radius);
      expect(Math.hypot(offset, radius)).toBeCloseTo(1, 10);
    }
  });

  it("starts with both sections visible and explains the geometric assumption", () => {
    const page = renderToStaticMarkup(<DimensionalStudy onClose={vi.fn()} onReadChapter={vi.fn()} />);
    expect(page).toContain('aria-valuetext="Growing. Radius 80% of maximum."');
    expect(page).toContain("url(#study-cut)");
    expect(page).toContain("url(#study-orb)");
    expect(page).toContain("fourth spatial direction");
    expect(page).toContain("Read section 17");
    expect(page).toContain("Read section 19");
  });
});
