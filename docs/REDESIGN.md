# Flatland and the Closed Room

This review starts at `0ba206b` and the [v0.2.0 release notes](FIRST_RELEASE.md). The Astra 6.3 iteration drew on the [source notes](SOURCE_AND_CONTEXT.md), early designs, desktop and touch feedback, and the November 2026 handoff. The images here show the design in progress in Chromium, before the Analytics choices control was added. [Compare the two releases](images/README.md).

![The title page offers free exploration or a short experiment under an engraving of the Sphere.](redesign/frontispiece.jpg)

## Where the original visit lost the thread

The tour followed Soren, entered his field of vision, cut a wall and undid the cut. That made a good introduction to the tools. It also ended at precisely the point where a visitor might conclude that a closed boundary has to change for someone to leave. The most interesting evidence was buried in a different set of controls.

The two ways out now sit side by side. **Explore freely** opens the working town. **Try the Closed Room** asks a single question about an unbroken boundary. The earlier tour is still available and leads into that experiment if the visitor wants to continue. Selecting the Flatland name in the town returns to the title page without loading a new save.

### Hold the wall fixed

![Soren is suspended above the boundary. The dashed line shows the walk to the wall and the vertical lift.](redesign/sealed-room.jpg)

1. Try walking. Soren's ordinary movement stops at the edge. The route planner independently finds no connection to the street.
2. Lift Soren. To the observer above the map he is still visible. To a citizen in the plane he has disappeared.
3. Carry him across. The mark below him is an observer's annotation. Nothing on the boundary has moved.
4. Lower him outside. The simulation checks the landing, the room's walls and openings, and the absence of a planar route before reporting the result.

A separate worker runs this visit. It uses the town's collision, lift, descent and navigation code. The ordinary town pauses in place, and the experiment cannot write its save. It is safe to leave halfway through, open the source, or start over.

### Change the wall instead

![A running town with narrow gaps in its walls, labelled buildings and moving polygonal citizens.](redesign/survey.jpg)

In the town, pause the clock and choose **Buildings → Tea Room → Seal south**. Use **Bring a citizen** to pick up Soren Abbott, Iris Judd and Felix Grove one at a time. Choose **Place inside Tea Room** after each pickup. The building remains the destination, so there is no need to reacquire it on the map. Open the north wall, follow Soren and resume time.

| Three citizens inside | A new exit to North Lane |
| --- | --- |
| ![The Tea Room has no planar exit.](redesign/enclosed.jpg) | ![A gap opens in the north edge.](redesign/opened.jpg) |

Occupancy comes from live positions. The list remembers who was present when the edge changed, so a citizen can still be followed after leaving. A gap makes a route possible. Each citizen's own destination and the traffic at the door determine when they move.

From a selected citizen, use **F** to follow, **E** to pick up or **C** to take control. While following or in control, **V** opens Native vision. A citizen sees directions along a line. The display uses thickness and brightness to help convey distance. It shows the closest visible surface on each ray. On touch screens the movement pad stays at the lower right while choosing an exact landing.

## Why the Sphere matters

[Section 17](https://www.gutenberg.org/files/97/97-h/97-h.htm#chap17) gives the Sphere two arguments. The first is an object taken from a locked cupboard. The second is a change to the Square's own point of view when the Sphere lifts him. Soren's escape is a new scene that combines the two.

In [section 19](https://www.gutenberg.org/files/97/97-h/97-h.htm#chap19) the pupil turns his teacher's argument around. Why assume the third dimension is the last one? The Sphere's confidence becomes a problem for the reader.

That reversal matters in an 1884 book whose narrator also thinks he can read a person's rank and capacities from their outline. [Xiang Fu's account of the education debates](https://www.open.ac.uk/blogs/MathEd/index.php/2022/09/12/flatland-as-social-satire-womens-status-in-victorian-times-and-the-push-for-educational-reform-by-xiang-fu/) gives context for the Square's claims about women. The revised preface itself responds to contemporary objections. The historical notes keep that tension visible. The simulation assigns no gender, intelligence or social privilege on the basis of shape. The full illustrated text stays accessible from the first screen.

![Paired diagrams compare a circle appearing inside a planar enclosure and a sphere appearing inside a sealed box.](redesign/sections.jpg)

Scrub through **The 4D analogy**. A sphere passing through a plane produces a circular section. A hypersphere passing through our space would produce a spherical section. At distance `d` from the centre of a unit sphere or hypersphere, either section has radius `√(1 − d²)` for `|d| ≤ 1`. Beyond that range there is no intersection. The barrier must end in the lower-dimensional space for the bypass to work. The diagram explores a mathematical possibility. It makes no claim about a fourth spatial direction in nature.

## Implementation and evidence

- [Experiment](../src/simulation/experiment.ts) owns the sequence and the geometrical checks. [Placement](../src/simulation/placement.ts) checks clearance and finds a free point inside a chosen building.
- [Atlas](../src/components/atlas.ts) and [citizen marks](../src/components/citizenMarks.ts) draw the map from the town data. The original editable art sources remain untouched. A lost WebGL context gives the visitor a read-only map and a retry action.
- [Storage](../src/persistence.ts) checks the saved data before loading or writing. A failed or incompatible read disables autosaving over that town. The Gazette used to stop updating at the event buffer limit of 160. The worker now watches the latest event identity.
- Run `pnpm verify` for the repository checks, unit and component tests, type checking and production build. After installing Playwright Chromium, use `pnpm test:browser` for the [browser journeys](../tests/browser). The browser tests inspect worker coordinates during the lift and north exit, compare stored towns across interrupted and completed visits, and exercise graphics recovery and touch rotation.
- These checks use disposable browser profiles and emulated touch screens. Physical phones, assistive technology and a first-time visitor study remain untested. The most useful question for a new visitor after playing is “What changed between Soren's two escapes?”

## Frontispiece provenance

The [opening illustration](../public/assets/frontispiece.webp) was made with the built-in ImageGen tool and encoded as WebP. It appears on the title page only. The maps and comparison diagrams are drawn by the application. The screenshots in this document are captures of the local production build.

<details>
<summary>Final illustration prompt</summary>

Use case: illustration-story. Create a gorgeous original frontispiece, one isolated antique astronomical and mathematical engraving for the web edition of a Victorian dimensional thought experiment from 1884. This is just the standalone illustrated plate, not a web page. Square format. On a completely white plain clean featureless background. A vast precisely drawn perfectly round vermilion/russet orange sphere suspended directly above a finite, thin, obliquely tilted, floating square plane shown in perspective as a wide diamond. The sphere has very rich spherical modelling, graduated from light orange to dark crimson and midnight navy, made of extremely fine etched contour lines and intricate crosshatching with a pale golden highlight on upper left. It should be the dazzling graphic focus, at least one third total image width. The hovering plane fills nearly the whole image width below it, is literally flat with no thickness, and bears an exquisitely intricate small plan of a town drawn in Prussian blue ink: repeating orderly tiny fine-lined street blocks and two-dimensional little squares, polygons, triangles, a few burnt orange ones, a central outlined dark square enclosure, NO raised buildings. Fine vertical dotted guide lines radiate from sphere to the circle of its projection directly below. Several elegantly arcing fine dotted orbital ellipses, thin line celestial orbit circles and small four-pointed north stars, tiny flecks, compass and measurement marks delicately describe the space around and behind this surreal construction. A few beautifully engraved billowing wisps of blue-grey old-style cumulus clouds on the far left and right framing the plane, engraving hatch lines fading out to pure white outer edges. Enchanting, striking, graphic and sophisticated. Carefully balanced negative spaces and paper white between the etched marks. Highly detailed copperplate, two-ink intaglio in dark Prussian blue/navy and hand-colored burnt orange / vermilion on white. Very crisp ink, beautifully analogue. Centered compact composition, all elements contained within the frame. No lettering, no text or numbers whatsoever, no borders or frames, no page edges, no book mockup, no paper background texture, no people, no faces, no photorealism, no chunky 3D geometry, no digital gradients.

</details>
