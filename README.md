# Flatland: Above the Plane

**Can you get someone out of a room without opening the door?**

[Play Flatland](https://flatland.codefactory.synology.me/) · [Market Day in v2.1](#market-day-in-v21) · [The Astra 6.3 update](#the-astra-63-update) · [Why Flatland?](#why-flatland) · [Run locally](#run-locally) · [Contribute](#contributing-and-security)

[![Flatland's illustrated title page. The Sphere hangs above the town, beside the choices to explore freely or try the Closed Room.](docs/images/v2-title.jpg)](https://flatland.codefactory.synology.me/)

Draw a square on paper. Imagine living inside it, with no way to move off the page. Every route out crosses a line. Now imagine a hand lifting you off the paper and setting you down outside. What would someone watching from inside the square have seen?

*Flatland: Above the Plane* lets you try that experiment in a town of moving geometric citizens. It grew out of Edwin A. Abbott’s 1884 novella *Flatland: A Romance of Many Dimensions*. The question that keeps us coming back is the one the Square asks his teacher. **What if we’re the ones missing a direction?**

## Market Day in v2.1

Soren Abbott leaves the Printworks with five sheets for the Clinic. You can see both ends of the trip from above. Soren can only get there through a connected sequence of streets and doorways. **Seal the Clinic before he arrives. Where do the sheets go?**

[![The town ledger beside the atlas. A rust route carries printed sheets to the Clinic and a green route carries provisions to the Tea Room.](docs/images/v2.1-ledger.jpg)](docs/images/v2.1-ledger.jpg)

1. Choose **Explore freely → Market**. On a fresh morning, follow Soren or Dorian. The dashed line shows the route left to walk. Switch to **Native vision** to see what the citizen can see.
2. Open **Buildings → Clinic → Seal south**. The Clinic’s stock stays put. Soren keeps the sheets and earns his delivery fee only when he reaches the destination. Undo the edit to let him finish.
3. Ring the **market bell** between 07:00 and 18:00. A grocer heads for Abbott Square. Neighbours with room in their pantries arrive at different times for penny groceries. The first customer may have to wait for the grocer.

[![Soren passes the School with printed sheets. His panel shows his purse, packed food, route progress and actions.](docs/images/v2.1-follow.jpg)](docs/images/v2.1-follow.jpg)

People now work staggered shifts, visit other institutions, stop for lunch and talk when they meet. Stock affects prices. A citizen may buy a meal, take food to the garden, or spend a break looking for company. The wages and prices in pence are invented for this experiment. The [historical context](#the-book-and-its-society) explains how the town relates to Abbott’s satire.

**Find citizen** filters by movement, deliveries and waiting. **Menu** groups town actions and saves, **View & pace** holds the camera and clock, and **Library** brings together the book, guided visit and dimensional experiments. Press **P** to pause and **L** for the ledger. On desktop, **Choose exact spot** restores the original named-location preview and extends it to points you mark yourself. Press **Enter** to confirm. You can land just inside a doorway, in a free interior space, or in a public place.

[See the comparison with earlier releases, phone screenshots and controls](docs/MARKET-DAY.md). Existing local towns gain accounts when opened.

## The Astra 6.3 update

The original [v0.2.0 release](https://github.com/mabijaoude/flatland-above-the-plane/releases/tag/v0.2.0) already had a living town, a way to lift its citizens and the complete illustrated book. Its tour taught you how to cut a wall and undo the change. To discover what happens when the wall stays sealed, you had to put several tools together yourself.

**v2.0.0 was a quick visual and UX iteration with Astra 6.3.** The purpose is the same. The biggest change is where the experiment starts. You can now go straight from the title page to the Closed Room, see why walking fails, then watch the same citizen leave through a direction the town doesn’t have. Free exploration is still one click away.

| Original experience · v0.2.0 | Updated experience · v2.0.0 |
| --- | --- |
| [![The original welcome dialog over the town](docs/images/v0.2.0-title.jpg)](docs/images/v0.2.0-title.jpg) | [![The new illustrated opening with a direct route to the experiment](docs/images/v2-title.jpg)](docs/images/v2-title.jpg) |
| The welcome dialog introduced the controls. | The title page poses the question and lets you choose how to explore it. |
| [![Original street map with an introductory panel](docs/images/v0.2.0-town.jpg)](docs/images/v0.2.0-town.jpg) | [![The new atlas shows the whole town with street names, building symbols and gaps for doorways](docs/images/v2-town.jpg)](docs/images/v2-town.jpg) |
| The first view cropped the outer neighbourhoods. | The atlas fits the town on screen. Fine ink lines show where a wall ends and an opening begins. |
| [![The original view of Soren lifted above the ground](docs/images/v0.2.0-lift.jpg)](docs/images/v0.2.0-lift.jpg) | [![The updated lift with a dashed projection to the plane and a named landing destination](docs/images/v2-lift.jpg)](docs/images/v2-lift.jpg) |
| You steered Soren and chose a landing point by eye. | A dashed line connects him to the plane. Choose an exact point or send him to a named building. |

The left column shows the public site just before the update. Both sets are [browser captures at the same size](docs/images/README.md). [Design notes and mobile examples](docs/REDESIGN.md) cover the changes in more detail.

## The experience

### Try two ways out

**Keep the wall sealed.** Choose **Try the Closed Room**. Ask Soren to walk out, lift him, carry him across and lower him to the street. The simulation checks his landing and compares the walls and doorways before and after the trip. The experiment runs in a separate town, so you can leave halfway through without disturbing your save.

[![Soren is above the Closed Room. The boundary is unchanged and the town still has no planar route out.](docs/redesign/sealed-room.jpg)](docs/redesign/sealed-room.jpg)

**Change the wall.** Choose **Explore freely**, pause the clock, then open **Buildings → Tea Room**. Seal the south entrance. Bring a few citizens inside, open the north wall and follow one as you resume time. This time the citizens can leave on their own. The room has changed.

On desktop, select a citizen and press **F** to follow, **E** to pick up or **C** to take control. Press **V** while following or controlling someone to try **Native vision**. On a phone the movement pad stays under your right thumb while you choose a landing spot. There’s also a 90-second tour.

### Turn the question around

Move the slider in **The 4D analogy**. A Flatlander encounters a growing and shrinking circle as a sphere passes through the plane. Beside it, a sphere appears and disappears inside a sealed box. That’s the section we would see if a hypothetical four-dimensional hypersphere passed through our space.

[![Paired cross-sections compare a sphere passing through Flatland and a hypersphere passing through ordinary space.](docs/redesign/sections.jpg)](docs/redesign/sections.jpg)

Open **Historical notes** to jump to sections 17 and 19, or **Read the book** for the complete illustrated text. The reader remembers your passage and text size. There is no account or required reading.

## Why Flatland?

Abbott gives the Square a teacher who knows what it means to see one dimension further. When the Square suggests the same limit might apply to his teacher, the Sphere refuses to follow his own argument. The reader gets to make the same mistake twice, first by looking down on the Square and then by siding with the Sphere.

This project takes both sides of *Flatland* seriously. The book is a mathematical thought experiment about dimensions, but it is also a satire narrated from within a rigid society organized by sex, geometric form, and inherited class. The application makes the dimensional argument playable while keeping the book's social system in its historical and critical context rather than reproducing it as the rules of the simulated town.

## The mathematical roots

### Dimensions as independent directions

The core idea begins with a simple progression in Euclidean geometry:

- a point has no spatial extent;
- a line adds one independent direction;
- a plane adds a second direction perpendicular to the first;
- ordinary space adds a third direction perpendicular to both directions in the plane; and
- a hypothetical four-dimensional space adds another independent coordinate, conventionally called `w`.

A resident of a plane may move along `x` and `y`, but not along `z`. A three-dimensional observer has no new route *within* the plane; they have a route *out of* it. That extra degree of freedom changes which regions are reachable without crossing a lower-dimensional boundary.

### The locked-room argument

Treat Flatland as the plane `z = 0`. A simple closed curve in that plane separates an inside from an outside. A resident who must remain at `z = 0` cannot move between those regions without crossing the curve. A three-dimensional visitor has another option.

1. Lift the resident away from the plane by changing `z`.
2. Move across the boundary while outside the plane.
3. Return the resident to `z = 0` on the other side.

The wall has not been opened or crossed. It was bypassed through a direction unavailable to the resident.

Abbott develops this reasoning through the Sphere's demonstrations to the Square. In section 17, the Sphere enters a locked cupboard from outside the plane, removes a tablet, and lifts the Square into Spaceland. In section 19, the Square extends the pattern and asks whether a being with access to a fourth spatial direction could enter a sealed three-dimensional room without passing through its doors, windows, or walls.

The corresponding idealized model places ordinary space at `w = 0`. A four-dimensional path could leave that space, move around a closed three-dimensional surface, and return on its other side. This conclusion depends on the barrier being confined to the lower-dimensional space. The geometry alone cannot tell us whether such visitors exist in nature.

The application's Closed Room rescue is an interactive synthesis of Abbott's cupboard demonstration and the Square's lift. It is not a scene reproduced word-for-word from the novella. The 2D-to-3D rescue is playable. The 4D comparison models mathematical cross-sections and leaves the existence of a fourth spatial direction an open question.

### Perception from inside and outside the plane

Dimensionality affects observation as well as movement. The survey camera sees the complete planar layout from outside it, including relationships that no resident can view all at once. **Native vision** instead approximates the restricted experience of a citizen in the plane through boundary brightness, neighboring cross-sections, and wall occlusion.

The elevated camera never turns Flatland into an ordinary 3D world. Simulation geometry, collision, pathfinding, doors, wall edits, and citizen state remain two-dimensional; height belongs to the visitor's viewpoint and dimensional interventions.

## The book and its society

Published in Victorian Britain in 1884, *Flatland* uses an impossible geometric world to examine the limits of perception and the habits of a hierarchical society. Its narrator, A Square, initially treats the institutions and prejudices around him as natural facts. That limited viewpoint is part of the book's effect.

The society described in Part I is hereditary and coercive:

- women are represented as straight lines and subjected to rules justified by their assigned geometry;
- male class is encoded by polygonal form and number of sides, with triangles among the lower orders, squares and pentagons in professional ranks, many-sided polygons in the nobility, and near-circles in the priestly class;
- irregularity is treated as a defect and a threat to social order;
- rank, education, occupation, and political authority are tied to inherited shape; and
- controlled breeding, confinement, surgery, censorship, and execution are used to preserve the hierarchy.

The result can be read as commentary on class, aristocracy, gender, education, institutional power, and a society's tendency to mistake its conventions for laws of nature. Abbott's revised preface responded directly to contemporary criticism of the portrayal of women. It distinguished the narrator from the author, said the Square had identified himself too closely with accepted Flatland views, and disavowed the aristocratic tendencies attributed to the work.

Those statements are relevant evidence, but they do not settle every question about Abbott's intentions or every modern response to the book. Modern scholarship commonly discusses *Flatland* as social satire. This project presents the source record, identifies its own adaptation choices, and leaves readers free to judge the text.

For the detailed chapter references, source-versus-project map, and historical scholarship, see [Source and adaptation notes](docs/SOURCE_AND_CONTEXT.md). Useful external starting points include the [complete Project Gutenberg edition](https://www.gutenberg.org/ebooks/97), the Open University's discussion of [women's status, Victorian education, and social satire](https://www.open.ac.uk/blogs/MathEd/index.php/2022/09/12/flatland-as-social-satire-womens-status-in-victorian-times-and-the-push-for-educational-reform-by-xiang-fu/), and Thomas Banchoff's [mathematical and biographical introduction](https://www.math.brown.edu/tbanchof/abbott/Flatland/Publications/intros/banchoff.pdf).

## How this adaptation responds

The town gives each citizen a routine and a destination. Their shape determines how they fit through a gap. It has no bearing on what they may learn or become.

| Element | In Abbott's text | In this project |
| --- | --- | --- |
| A world confined to a plane | Flatlanders cannot rise above or sink below their surface. | The authoritative world, collision, routes, and interventions are planar. |
| Access to a sealed 2D space | The Sphere enters a locked cupboard and lifts the Square from the plane. | The visitor can lift a citizen across the Closed Room boundary without cutting its wall. |
| A fourth spatial dimension | The Square argues for a further direction by analogy. | The sealed-box case is explained as a hypothetical extension, not presented as physics or simulated fact. |
| Geometric social rank | Sex, occupation, status, and rights are assigned through shape and regularity. | Shape is a visual and geometric property only; it does not determine gender, intelligence, worth, rights, or occupation. |
| Historical source | The narrator presents Flatland's institutions from inside their culture. | The original text remains available unchanged, accompanied by optional context and a clear adaptation boundary. |

Inside the application, **Source and context** opens a dedicated explanation of the locked-room analogy, its 2D-to-3D demonstration, the further 4D argument, the relevant passages in sections 17 and 19, the book's social structure, and the choices made by this adaptation. It also links directly into the corresponding book chapters. The context is available without becoming a gate: readers can always open the complete historical text directly.

## Simulation and technology

- React 19, TypeScript, Vite, Three.js, React Three Fiber, and Drei
- Deterministic 30 Hz simulation in a Web Worker
- Local A* navigation over editable region topology
- Neighbour avoidance, doorway queues, shifts, inventories and two-stage deliveries
- Explicit transitions between autonomous movement and player control
- Two-dimensional collision and intervention rules independent of the 3D camera
- Versioned browser-local persistence
- Procedural atlas and citizen markings, with the original Blender material library retained in the repository
- Vitest unit and component coverage for simulation, geometry, topology, controls, persistence, and guided interactions
- Playwright browser coverage of the built application, including first visit, reading, touch-size layouts, and failure recovery

## Run locally

Requirements:

- Node.js 22.12 or later
- pnpm 11 (the repository pins the package-manager version)
- [Git LFS](https://git-lfs.com/) for the artwork and optional Blender sources

```powershell
git lfs install
git clone https://github.com/mabijaoude/flatland-above-the-plane.git
cd flatland-above-the-plane
git lfs pull
pnpm install --frozen-lockfile
pnpm dev
```

Vite serves the application on `http://127.0.0.1:5173` by default. No credentials, database, or `.env` file are needed. Blender is optional: the runtime artwork is already included through Git LFS.

Run the complete release verification suite:

```powershell
pnpm verify
```

That command validates release notices, dependency licenses, Blender metadata, and materialized image assets; runs the tests; and creates a production build. A missing Git LFS download fails with instructions instead of silently shipping broken textures. Use a Git clone with LFS rather than relying on a source ZIP to contain binary assets.

Run the browser smoke tests against the built application:

```powershell
pnpm exec playwright install chromium
pnpm test:browser
```

The default smoke-test runner starts and stops a loopback-only preview on port 4173. To test an existing development deployment, set `PLAYWRIGHT_BASE_URL` to its URL. CI tests the built artifact with a fresh browser profile; it does not deploy the application. See the latest [CI runs](https://github.com/mabijaoude/flatland-above-the-plane/actions/workflows/ci.yml).

### Host your own copy

`pnpm build` produces the static application in `dist/`; no application backend is needed. Serve that directory over HTTP(S) with a static host. A [Dockerfile](Dockerfile), [Compose example](docker-compose.yml), and [nginx configuration](nginx.conf) are included for self-hosting. Materialize Git LFS assets before building. Preserve the book, fonts, and license notices, and update the absolute sharing-preview URLs in `index.html` if you use your own hostname. The project's hosting accounts and deployment infrastructure are not required to run a fork.

## Privacy, accessibility, and limits

Town saves use IndexedDB. Reading position, text size, introductory settings and explicit Analytics choices stay in local storage. Clearing site data removes them.

The public site uses Google Analytics 4 to count visits. In protected or unknown regions, Analytics waits for acceptance. Elsewhere it starts after a regional check unless you previously declined. Use the shield button for **Analytics choices** at any time. The app excludes search text, saved towns, reading positions, query strings and fragments. The [privacy notice](https://flatland.codefactory.synology.me/privacy.html) explains the details. Development builds and self-hosted copies have tracking off by default.

Desktop keyboard shortcuts, labelled controls, modal focus handling, text resizing, reduced-motion chapter navigation, and touch controls are included. If WebGL fails, a read-only map and retry action keep the town visible. Full screen-reader parity remains a limitation. A current WebGL-capable browser is recommended; the complete HTML book also works directly without the simulation. Physical-device and assistive-technology testing remain valuable contributions.

The original public snapshot is [v0.2.0](https://github.com/mabijaoude/flatland-above-the-plane/releases/tag/v0.2.0). Larger follow-up ideas are tracked in [Astra improvements](Astra%20improvements.md); the [publishing checklist](docs/PUBLISHING_CHECKLIST.md) records launch verification and optional follow-up work.

Rebuild the optional planar material library with Blender 4.5 or later:

```powershell
blender --background --python scripts/blender/build_flatworld.py
```

## Repository layout

- `src/simulation/` — deterministic society, topology, geometry, navigation, and worker
- `src/components/` — planar renderer, reader, camera views, dialogs, controls, and source-context experience
- `public/books/flatland/` — complete Project Gutenberg HTML edition and source record
- `public/assets/materials/` — optimized runtime color and normal textures
- `art_source/` — editable Blender material source and historical prototypes
- `scripts/blender/` — reproducible Blender material build
- `docs/` — source context, rights map, and publication checklist
- `flatworld_simulation_technical_spec_v0_2.md` — original product and simulation brief

## Contributing and security

Contributions that strengthen the dimensional simulation, accessibility, historical accuracy, or documentation are welcome. You do not need to add a large feature: a clear bug report, a keyboard or phone usability check, an improved explanation, or a source correction is useful.

- **Bugs and ideas:** search [GitHub Issues](https://github.com/mabijaoude/flatland-above-the-plane/issues) first; include your browser, device, reproduction steps, and expected result. Discuss larger changes before building them.
- **Code and documentation:** start with [CONTRIBUTING.md](CONTRIBUTING.md). Changes about Abbott or Victorian history should cite the primary text or reliable scholarship and distinguish the book from project-created examples.
- **Sensitive reports:** use [SECURITY.md](SECURITY.md) for vulnerabilities and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for confidential conduct concerns. Do not put private reports in public issues.

Forks and adaptations are welcome under the applicable licenses. The `private: true` flag in `package.json` prevents accidental publication to npm; it does not restrict the MIT-licensed source or mean the application needs a private service to run.

## Rights and licenses

Original project code, documentation, and assets are licensed under the [MIT License](LICENSE), unless a file says otherwise. The bundled book is not relicensed under MIT: Project Gutenberg identifies ebook 97 as public domain in the USA, and its retained Project Gutenberg notice and license govern use of that distributed edition. Copyright status can differ outside the United States.

See the [rights map](docs/RIGHTS.md) and [third-party notices](THIRD_PARTY_NOTICES.md) before redistributing the complete repository or a built release.
