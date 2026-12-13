# Screenshots

The [README](../../README.md) pairs three views of each release. The welcome screen, town immediately after **Explore freely**, and Soren Abbott after pickup were captured at 1440 × 900 in separate, disposable Chromium profiles. Each image is a browser screenshot without retouching or browser chrome.

| View | v0.2.0 | v2.0.0 |
| --- | --- | --- |
| Opening | [Original dialog](v0.2.0-title.jpg) | [Illustrated title page](v2-title.jpg) |
| Town | [Original map](v0.2.0-town.jpg) | [Atlas](v2-town.jpg) |
| Lift | [Original pickup](v0.2.0-lift.jpg) | [Projection and named landing](v2-lift.jpg) |

The v0.2.0 images were taken from the public deployment of `db925ae` on December 13, 2026 before promotion. The v2 images come from the local production build. The new [sharing preview](../../public/social-preview.jpg) captures the opening at 1200 × 630. The [illustration notes](../REDESIGN.md#frontispiece-provenance) explain how the artwork on that screen was made.

## September 2026 archive

These are actual application captures, not rendered concepts or AI-generated product images. They were captured for the September 2026 release preparation, using fresh disposable Chromium contexts, a default town, normal UI controls, and the existing development deployment. No personal browser profile or saved town was used. Images contain only the application viewport, not browser chrome or local/deployment addresses.

| File | What it shows |
| --- | --- |
| `town-overview.jpg` | The town framed from above, paused for the capture |
| `dimensional-lift.jpg` | Soren Abbott lifted out of the plane, with placement controls |
| `native-vision.jpg` | The guided visit's restricted in-plane view |
| `illustrated-book.jpg` | The complete book reader at section 17 |
| `source-and-context.jpg` | The optional explanation of the dimensional argument |

The interface and original artwork are covered by the project license. Screenshots that include the book reproduce material from the bundled Project Gutenberg edition; that edition is not relicensed under MIT. See the [rights map](../RIGHTS.md) and the retained notices in the reader.

## Refreshing the v2 captures

With dependencies and Playwright Chromium installed, set `SCREENSHOT_BASE_URL` to an already running development application, then run:

```powershell
node scripts/capture-readme.mjs
```

The script leaves the v0.2.0 reference images and September archive untouched. It needs a running development server with Analytics disabled. It creates isolated browser contexts, drives the real UI, writes JPEGs directly (without retouching), and closes its browser in a `finally` block. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` optionally selects an installed Chromium browser. Review every image before committing, especially after changing the interface or the book edition. JPEGs are stored in ordinary Git so README rendering does not depend on Git LFS image delivery.
