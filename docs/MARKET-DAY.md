# Market Day

[Play Flatland](https://flatland.codefactory.synology.me/) · [Return to the project](../README.md)

When the town is moving, it is easy to forget how little of it one citizen can see. Follow a courier in the atlas, then look along the plane through their eyes. A building you can see from above may be completely hidden behind a wall from the street.

## Try the expansion

Soren Abbott leaves the Printworks with five sheets for the Clinic. You can see both ends of the trip from above. Soren can only get there through a connected sequence of streets and doorways. **Seal the Clinic before he arrives. Where do the sheets go?**

1. In a fresh town, choose **Explore freely → Market → Follow Soren Abbott**. The dashed line shows the route left to walk. Switch to **Native vision** to see what Soren can see.
2. Open **Buildings → Clinic → Seal south**. The Clinic’s stock stays put. Soren keeps the sheets and earns his delivery fee only when he reaches the destination. Undo the edit to let him finish.
3. Ring the **market bell** between 07:00 and 18:00. A grocer heads for Abbott Square. Neighbours with room in their pantries arrive at different times for penny groceries. The first customer may have to wait for the grocer.

[![Soren passes the School with printed sheets. His panel shows his purse, packed food, route progress and actions.](images/v2.1-follow.jpg)](images/v2.1-follow.jpg)

People now work staggered shifts, visit other institutions, stop for lunch and talk when they meet. Stock affects prices. A citizen may buy a meal, take food to the garden, or spend a break looking for company. The wages and prices in pence are invented for this experiment. The [historical context](../README.md#the-book-and-its-society) explains how the town relates to Abbott’s satire.

**Find citizen** filters by movement, deliveries and waiting. **Menu** groups town actions and saves, **View & pace** holds the camera and clock, and **Library** brings together the book, guided visit and dimensional experiments. Press **P** to pause and **L** for the ledger. On desktop, **Choose exact spot** restores the original named-location preview and extends it to points you mark yourself. Press **Enter** to confirm. You can land just inside a doorway, in a free interior space, or in a public place.

## What changed after playing both versions

The comparison used a local dev copy of [v0.2.0](https://github.com/mabijaoude/flatland-above-the-plane/releases/tag/v0.2.0) beside the deployed [v2.0.0](https://github.com/mabijaoude/flatland-above-the-plane/releases/tag/v2.0.0) in separate browser profiles. The same tasks included finding Soren, following him into Native vision, lifting him, choosing a landing, walking as Opal and editing boundaries.

| Task | What the comparison exposed | v2.1 |
| --- | --- | --- |
| Place someone precisely | The original let you review a named point. That option disappeared in v2.0. | Choose exact spot, then mark a point or select a name. Change it or press Enter. Touch keeps one-tap placement. |
| Choose a doorway | Interior landings had displaced named entrances. | Choose an entrance just inside the door, a free interior spot or a public place from the same list. |
| Find a first action | The earlier introduction offered a suggestion. Free exploration lost that cue. | A dismissible prompt opens a live delivery. Market is always in the main toolbar. |
| Find a save or a lesson | Everyday actions and experiments shared a long menu. | Town includes save status and restore. View & pace includes the clock. Library gathers the tour, experiments and book. |
| Choose how to observe | It took several steps to watch a citizen from inside the plane. | Select a citizen and choose Native vision, or press V. Follow and Control are separate choices. |
| Get to work | Housemates could obstruct a doorway. Two members of the Tea Room staff missed their shifts in the reference run. | Home positions leave the door clear. People yield to the side and slide around corners. |

## On a phone

| Town menu | Follow a delivery |
| --- | --- |
| ![The phone menu with Town, View and pace, and Library sections](images/v2.1-menu.jpg) | ![The full town above the touch ledger, with buttons to ring the bell or follow a carrier](images/v2.1-touch.jpg) |

Tap **Find citizen → Deliveries** to pick a carrier. Tap the name while following to see more actions. **View** opens Native vision. **Stop** takes you back to town. The ledger shares the screen with the map, even after rotating the phone.

## On a keyboard

| Key | Action |
| --- | --- |
| Ctrl or ⌘ + K | Find a citizen by name, occupation, destination or intent |
| F / V / C | Follow, enter Native vision or take control |
| W A S D / Shift | Move and walk faster |
| E | Lift the selected citizen |
| Q / E while carrying | Change height |
| Space / Enter | Place below while carrying, or confirm a marked point during precise placement |
| P / L | Pause or resume the clock, or toggle the ledger |
| T / Ctrl or ⌘ + Z | Edit walls or undo the latest boundary change |
| Escape | Step back from the current action |

## Where the pennies go

A citizen earns 1d for 45 minutes of work and 2d for finishing a delivery. Grocers restock provisions. Kitchen staff collect them and cook two meals per portion. The Printworks supplies the Archive, School, Clinic, Civic Hall and Institute. Both supply chains require a pickup and a handoff. A parcel stays with its carrier when you take control, lift them or interrupt their route. A closed counter can leave an order for the next day.

The bell opens one 150-minute market each day. The stall charges 1d per portion, draws from the Grocery and needs a grocer on the square. Regular shops charge more when stock runs low. The ledger counts transactions, so a purchase of two portions counts as one sale. Wages come from the town, and sales go into the day's takings. This is a small model of incentives with a daily breakfast at home. It does not model an entire Victorian economy.

## Checking the result

A repeatable comparison starts a fresh town with seed 1884 at 08:20, leaves the bell alone and advances 18,000 simulation ticks. Sample every 75 ticks (six town minutes). Count a stop whenever a citizen has arrived at a different destination from their previous recorded stop, including their first stop and returns home. A pair counts a citizen and a destination only once.

| One simulated day | v2.0.0 | v2.1.0 |
| --- | ---: | ---: |
| Recorded stops | 90 | 121 |
| Distinct citizen and destination pairs | 64 | 89 |
| Average citizens moving during daylight sampling (08:20–20:00) | 8.2 | 9.8 |

These are observations for the default town. Intervening, restoring a town or opening the market changes the result. The [simulation tests](../src/simulation/economy.test.ts) check physical deliveries, queues, acceleration, savings and encounters. The [browser tests](../tests/browser/market.spec.ts) exercise the menus, mobile views and landing controls.
