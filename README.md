# Flatland: Above the Plane

**If you can lift a Flatlander out of a sealed room, who could lift you out of yours?**

*Flatland: Above the Plane* is an interactive adaptation of Edwin A. Abbott’s 1884 novella *Flatland: A Romance of Many Dimensions*. Its narrator, A Square, lives in two dimensions. When a Sphere pulls him out of his plane, the Square can see inside the houses below. Then he asks his teacher a question. What makes the Sphere so sure that three dimensions are all there are?

In the browser, you get to play the Sphere. Then you get to take the Square’s question seriously.

[Play the thought experiment](https://flatland.codefactory.synology.me/) · [The 4D analogy](#the-4d-analogy) · [Victorian satire](#the-book-and-its-society) · [Release notes](CHANGELOG.md) · [Run locally](#run-locally)

[![Flatland's illustrated title page. The Sphere hangs above the town, beside the choices to explore freely or try the Closed Room.](docs/images/v2-title.jpg)](https://flatland.codefactory.synology.me/)

## The experience

### A room in two dimensions

[Open Flatland](https://flatland.codefactory.synology.me/) and choose **Try the Closed Room**. Soren lives on a plane. A single unbroken line surrounds him. Ask him to walk to the mark outside. Every route he can take meets the wall.

**Lift Soren** into the third dimension. From above, you can follow his whole journey. To a neighbour in the plane, Soren vanishes from the room and reappears in the street. The wall stays intact. The experiment runs separately from your saved town.

[![Soren is above the Closed Room. The boundary is unchanged and the town still has no planar route out.](docs/redesign/sealed-room.jpg)](docs/redesign/sealed-room.jpg)

### The 4D analogy

**Now imagine you’re the one inside.** Your room has walls, a floor and a ceiling. Every direction you can point to leads to a solid surface. A visitor with a fourth spatial direction could lift you out of our three-dimensional space, carry you past the room and return you outside. That works in the model because the whole room, including its ceiling, lies in our three dimensions.

Choose **Explore the 4D analogy** after the rescue. Move the slider slowly. On the left, a sphere passes through a plane. Its intersection with the plane is a circle that grows, shrinks and disappears. On the right, a hypothetical four-dimensional hypersphere passes through our space. Its intersection with our space is a sphere that does the same.

[![Paired cross-sections compare a sphere passing through Flatland and a hypersphere passing through ordinary space.](docs/redesign/sections.jpg)](docs/redesign/sections.jpg)

The visitor never changes size. Only the slice changes. **What could you infer about a visitor if you could only ever see a slice?** The slider illustrates the geometry. Whether a fourth spatial direction is physically accessible is a separate question.

## Why Flatland?

In [§17](https://www.gutenberg.org/files/97/97-h/97-h.htm#chap17), the Sphere takes an account tablet from a locked cupboard and then lifts the Square into Spaceland. Our Closed Room combines those two moments. In [§19](https://www.gutenberg.org/files/97/97-h/97-h.htm#chap19), the Square asks whether visitors might enter the Sphere’s own rooms without opening a door or window. The Sphere dismisses the very reasoning he just taught his pupil.

Abbott was also writing a satire of Victorian society. The Square takes his society’s rules about gender and inherited rank for granted. He finds it perfectly natural that a triangle should have fewer opportunities than a square. When he discovers how little he could see of his own home, what else might he have been wrong about?

Open **Historical notes** for the passages behind the experiment, or **Read the book** for the complete illustrated novella. The reader remembers your place. No account is required.

### Explore the town

Choose **Explore freely**. Follow a citizen into **Native vision** and notice how much of the street disappears behind the nearest wall. Return to the map and try changing the wall itself.

Pause the clock, then open **Buildings → Tea Room**. Seal the south entrance. Bring a few citizens inside, open the north wall and follow one as you resume time. This time the citizens can leave on their own. The room has changed.

On desktop, select a citizen and press **F** to follow, **E** to pick up or **C** to take control. Press **V** while following or controlling someone to try **Native vision**. On a phone the movement pad stays under your right thumb while you choose a landing spot. There’s also a 90-second tour.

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
| A fourth spatial dimension | The Square argues for a further direction by analogy. | The slider compares a sphere’s circular sections with a hypothetical hypersphere’s spherical sections. |
| Geometric social rank | Sex, occupation, status, and rights are assigned through shape and regularity. | Shape is a visual and geometric property only; it does not determine gender, intelligence, worth, rights, or occupation. |
| Historical source | The narrator presents Flatland's institutions from inside their culture. | The original text remains available unchanged, accompanied by optional context and a clear adaptation boundary. |

Inside the application, **Source and context** opens a dedicated explanation of the locked-room analogy, its 2D-to-3D demonstration, the further 4D argument, the relevant passages in sections 17 and 19, the book's social structure, and the choices made by this adaptation. It also links directly into the corresponding book chapters. The context is available without becoming a gate: readers can always open the complete historical text directly.

## Updates

The [release notes](CHANGELOG.md) trace the project from the [first public edition](https://github.com/mabijaoude/flatland-above-the-plane/releases/tag/v0.2.0) through the visual redesign and the town expansion.

### The Astra 6.3 update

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

### Market Day in v2.1

Market Day expands free exploration. Work, meals, deliveries and conversations give citizens reasons to cross town. The prices and wages are inventions for this experiment.

Follow a courier in **Market**, then switch to **Native vision**. From above you can see the whole route. From within the plane even the next turn may be hidden. The [Market Day guide](docs/MARKET-DAY.md) covers the bell, deliveries, revised controls and phone layouts.

[![The town ledger beside the atlas. A rust route carries printed sheets to the Clinic and a green route carries provisions to the Tea Room.](docs/images/v2.1-ledger.jpg)](docs/images/v2.1-ledger.jpg)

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
