# Screenshots

The [README](../../README.md) pairs three views of the original and the v2.0 release. The welcome screen, town immediately after **Explore freely**, and Soren Abbott after pickup were captured at 1440 × 900 in separate, disposable Chromium profiles. Each image is a browser screenshot without retouching or browser chrome.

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

## Capturing Market Day

The v2.1 [ledger](v2.1-ledger.jpg) and [follow view](v2.1-follow.jpg) show the same moment in a new 1440 × 900 town. The [menu](v2.1-menu.jpg) and [touch ledger](v2.1-touch.jpg) use a 390 × 844 emulated touch viewport. The script now updates these four images only. The v2.0 capture script remains available at the [v2.0.0 tag](https://github.com/mabijaoude/flatland-above-the-plane/blob/v2.0.0/scripts/capture-readme.mjs).

With dependencies and Playwright Chromium installed, set `SCREENSHOT_BASE_URL` to an already running development application and run the capture script.

```powershell
node scripts/capture-readme.mjs
```

The script leaves the historical images and sharing preview untouched. It needs a running development server with Analytics disabled. It creates isolated browser contexts, drives the real UI, writes JPEGs directly (without retouching), and closes its browser in a `finally` block. `PLAYWRIGHT_CHROMIUM_EXECUTABLE` optionally selects an installed Chromium browser. Review every image before committing, especially after changing the interface or the book edition. JPEGs are stored in ordinary Git so README rendering does not depend on Git LFS image delivery.
