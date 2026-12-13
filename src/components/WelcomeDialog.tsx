import { AnalyticsButton } from "./AnalyticsChoices";
import { ArrowRight, BookOpen, Box, CirclePlay, Feather, Layers, MoveUpRight } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { Seal } from "./Seal";
import "./frontispiece.css";

type WelcomeDialogProps = {
  hasSavedTown: boolean;
  revisiting?: boolean;
  onContinue: () => void;
  onStartNewTown: () => void;
  onStartGuidedTour: () => void;
  onReadBook: () => void;
  onOpenAnalogy: () => void;
  onExperiment: () => void;
  onStudy: () => void;
};

export function WelcomeDialog({
  hasSavedTown, revisiting, onContinue, onStartNewTown, onStartGuidedTour, onReadBook, onOpenAnalogy, onExperiment, onStudy
}: WelcomeDialogProps) {
  const dialog = useRef<HTMLElement>(null);
  const trapFocus = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab") return;
    const items = dialog.current?.querySelectorAll<HTMLElement>("button, a");
    if (!items?.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  return (
    <section className="frontispiece" ref={dialog} role="dialog" aria-modal="true" onKeyDown={trapFocus}
      aria-labelledby="flatworld-welcome-title" aria-describedby="flatworld-welcome-description">
      <div className="edition-page">
        <header className="edition-head">
          <div className="edition-brand"><Seal /> Flatland</div>
          <nav aria-label="Reading and mathematics">
            <button title="Read the book" onClick={onReadBook}><BookOpen />Read the book</button>
            <button title="Historical notes" onClick={onOpenAnalogy}><Feather />Historical notes</button>
            <button title="The 4D analogy" onClick={onStudy}><Box />The 4D analogy</button>
            <AnalyticsButton />
          </nav>
        </header>

        <div className="edition-main">
          <div className="edition-title">
            <p className="edition-kicker"><i />An interactive thought experiment</p>
            <h1 id="flatworld-welcome-title">Flatland<em>Above the Plane</em></h1>
          </div>
          <figure className="sphere-plate">
            <img src="/assets/frontispiece.webp" width="1254" height="1254" fetchPriority="high"
              alt="A vermilion sphere suspended above the intricate street plan of a flat town." />
            <figcaption><b>Fig. I</b> &nbsp; The Sphere visits Flatland</figcaption>
          </figure>
          <div className="edition-invitation">
            <p id="flatworld-welcome-description">A town in two dimensions. A room with no door. Can you lift a citizen out without breaking a single wall?</p>
            <div className="edition-choices">
              <button id="flatworld-intro-primary" className="ink-button" onClick={onContinue} autoFocus>
                {revisiting ? "Return to my town" : hasSavedTown ? "Continue saved town" : "Explore freely"} <ArrowRight />
              </button>
              <button className="line-button" onClick={onExperiment}><Layers />Try the Closed Room</button>
            </div>
            <div className="edition-subactions">
              <button onClick={onStartGuidedTour}><CirclePlay />Take the 90-second tour</button>
              {hasSavedTown && <button onClick={onStartNewTown}>Start a new town</button>}
            </div>
          </div>
        </div>
        <footer className="edition-foot">
          <span>Inspired by Edwin A. Abbott’s <cite>Flatland</cite> <b>·</b> 1884</span>
          <svg viewBox="0 0 138 24" width="138" height="24" fill="none" stroke="currentColor" aria-hidden="true">
            <path d="M2 20 11 4l9 16z M33 5h15v15H33z M69 3l9 7-3.5 10h-11L60 10z M97 3l8 5v9l-8 5-8-5V8Z" />
            <circle cx="126" cy="12.5" r="9" />
          </svg>
          <a href="https://github.com/mabijaoude/flatland-above-the-plane" target="_blank" rel="noreferrer">View source <MoveUpRight /></a>
        </footer>
      </div>
    </section>
  );
}
