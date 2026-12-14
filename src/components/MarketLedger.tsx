import { useEffect, useRef } from "react";
import { ArrowRight, BellRing, Coffee, Eye, Newspaper, Package, ShoppingBasket, X } from "lucide-react";
import { marketAvailability, marketOpen, parcelSource, prices, type Economy } from "../simulation/economy";
import type { RenderSnapshot, ResidentStatic, SimEvent, WorldStatic } from "../types";

type Props = {
  world: WorldStatic;
  snapshot: RenderSnapshot;
  economy: Economy;
  residents: ResidentStatic[];
  events: SimEvent[];
  paused: boolean;
  canFollow: boolean;
  onBell: () => void;
  onFollow: (id: number) => void;
  onClose: () => void;
  onResume: () => void;
};

function time(minutes: number) {
  return [Math.floor(minutes / 60) % 24, Math.floor(minutes % 60)].map(n => String(n).padStart(2, "0")).join(":");
}

export function MarketLedger({ world, snapshot, economy: e, residents, events, onBell, paused,
  onResume, onClose, onFollow, canFollow }: Props) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    return () => { document.getElementById("market-button")?.focus({ preventScroll: true }); };
  }, []);
  const price = prices(e);
  const active = marketOpen(e, (e.day - 1) * 1440 + snapshot.timeMinutes);
  const unavailable = marketAvailability(e, snapshot.timeMinutes);
  const vendor = residents[e.market.vendor];
  const staff = snapshot.telemetry[vendor.id];
  const selling = staff.goal === "work" && staff.destinationName === "Abbott Square" && staff.routeStatus === "arrived";
  const venue = (id: number) => world.buildings.find(b => b.id === id)?.shortName;
  const orders = e.accounts.flatMap((a, id) => a.parcel ? [{ ...a.parcel, id }] : []);
  const history = events.filter(event => event.type === "trade" && event.day === e.day).slice(-5).reverse();
  return (
    <aside className="market-ledger" id="market-ledger" aria-labelledby="ledger-title">
      <header>
        <div><p className="eyebrow">Day {e.day} · {time(snapshot.timeMinutes)}{paused && " · Paused"}</p>
          <h2 id="ledger-title">The town ledger</h2></div>
        <button ref={close} className="panel-x" aria-label="Close market" onClick={onClose}><X /></button>
      </header>
      <div className="ledger-page">
        <section className="market-bell">
          <div><BellRing /><h3>{active ? "Market in Abbott Square" : "Abbott Square"}</h3></div>
          <p>{active
            ? `${vendor.name} ${selling ? "is at the stall" : staff.blockedReason ? "is blocked" : "is away from the stall"}. Closes at ${time(e.market.until)} · ${e.market.sales} sold at 1d each.`
            : unavailable || "Call neighbours to the square for 2½ hours of penny groceries. Once a day."}</p>
          {!active && !unavailable && <button type="button" onClick={onBell}>Ring the market bell</button>}
          {active && canFollow && <button onClick={() => onFollow(vendor.id)}><Eye />Follow {vendor.name}</button>}
          {paused && <button className="market-resume" onClick={onResume}>Resume the clock</button>}
        </section>
        <section className="ledger-orders">
          <h3>Deliveries <span>{orders.length} active</span></h3>
          {orders.map(order => {
            const t = snapshot.telemetry[order.id];
            const print = order.kind === "print";
            const from = venue(parcelSource(world, order.kind));
            const name = residents[order.id].name;
            return (
              <article key={order.id} className={print ? "print-route" : "food-route"}>
                <strong><i />{from}<ArrowRight />{venue(order.target)}</strong>
                <div>
                  <span>{name}<small>{t.blockedReason || (t.controller === "player" || t.goal === "seek-exit" || t.action === "Stranded" ? t.intent
                    : t.goal !== "delivery" ? "Between rounds · " + t.destinationName
                    : (order.units ? `Carrying ${order.units} ` : "Collecting ") + (print ? "sheets" : "provisions"))}</small></span>
                  <button disabled={!canFollow} onClick={() => onFollow(order.id)} aria-label={"Follow " + name}><Eye />Follow</button>
                </div>
              </article>
            );
          })}
          {!orders.length && <p>Orders open when the kitchen or a reading room needs supplies.</p>}
          {!canFollow && <p>Release or place your citizen to follow a delivery.</p>}
        </section>
        <section>
          <table>
            <caption>Stock &amp; prices</caption>
            <thead><tr><th>Goods</th><th>On hand</th><th>Each</th></tr></thead>
            <tbody>
              <tr><th><ShoppingBasket />Provisions</th><td>{e.provisions}</td><td>{e.provisions ? price.provisions + "d" : "—"}</td></tr>
              <tr><th><Coffee />Hot meals</th><td>{e.meals}</td><td>{e.meals ? price.meals + "d" : "—"}</td></tr>
              <tr><th><Package />Kitchen supplies</th><td>{e.ingredients}</td><td>—</td></tr>
              <tr><th><Newspaper />Printed sheets</th><td>{e.sheets}</td><td>—</td></tr>
            </tbody>
          </table>
          <details>
            <summary>How trade works</summary>
            <p>Prices are in pence (d). A citizen earns 1d per 45 minutes of work and 2d per delivery. When stock runs low, prices rise. At 2d, shoppers with empty shelves can buy two portions. A packed meal or a walk may replace a visit to the Tea Room.</p>
            <p>Grocers replenish provisions. Kitchen staff bring them to the Tea Room, where one portion makes two meals. The Printworks supplies five institutions. Seal a door to interrupt a delivery. Unfinished orders carry over at closing time.</p>
            <p>{e.readers.map(r => venue(r.venueId) + " " + r.sheets).join(" · ")} sheets remaining.</p>
          </details>
        </section>
        <section>
          <h3>Today’s trade</h3>
          <dl className="day-book">
            <div><dt>Sales</dt><dd>{e.purchases}</dd></div><div><dt>Takings</dt><dd>{e.takings}d</dd></div>
            <div><dt>Paid out</dt><dd>{e.wages}d</dd></div><div><dt>Delivered</dt><dd>{e.deliveries}</dd></div>
          </dl>
          {history.map(entry => <p className="ledger-entry" key={entry.id}><time>{time(entry.timeMinutes ?? 0)}</time>{entry.summary}</p>)}
        </section>
      </div>
    </aside>
  );
}
