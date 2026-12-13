import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ShieldCheck, X } from "lucide-react";
import { createAnalytics, type AnalyticsState } from "../analytics";
import "./privacy.css";

const OpenChoices = createContext(() => {});

export function AnalyticsButton() {
  const open = useContext(OpenChoices);
  return <button type="button" className="privacy-trigger" aria-label="Analytics choices"
    title="Analytics choices" aria-haspopup="dialog" onClick={open}><ShieldCheck aria-hidden="true" /></button>;
}

const labels: Record<AnalyticsState, string> = {
  checking: "Checking whether Analytics is available…",
  disabled: "Analytics is off in this edition.",
  automatic: "Analytics is on for this visit based on your region.",
  ask: "Analytics is off until you accept.",
  accept: "You have accepted Analytics.",
  decline: "You have declined Analytics."
};

export function AnalyticsChoices({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, update] = useState<AnalyticsState>("checking");
  const [persistent, setPersistent] = useState(true);
  const [client] = useState(() => createAnalytics(update));
  const show = () => dialog.current?.showModal();

  useEffect(() => {
    void client.start();
    window.addEventListener("storage", client.sync);
    return () => window.removeEventListener("storage", client.sync);
  }, [client]);

  useEffect(() => {
    if (status === "ask") show();
  }, [status]);

  const choose = (value: "accept" | "decline") => {
    const saved = client.choose(value);
    setPersistent(saved);
    if (saved) dialog.current?.close();
  };

  return <OpenChoices.Provider value={show}>
    {children}
    <dialog ref={dialog} className="privacy-dialog" aria-labelledby="privacy-heading"
      onKeyDown={event => event.stopPropagation()} onKeyUp={event => event.stopPropagation()}>
      <button className="privacy-close" aria-label="Close Analytics choices" onClick={() => dialog.current?.close()}><X /></button>
      <h2 id="privacy-heading">Analytics choices</h2>
      <p role="status">{labels[status]}{!persistent && " Your browser could only keep this choice for this visit."}</p>
      <p>Google Analytics uses cookies to count visits. Your town, searches and reading position stay in this browser. You can play and read with Analytics off.</p>
      <p>Change your choice anytime with the shield button. <a href="/privacy.html" target="_blank" rel="noreferrer">Read the privacy notice</a></p>
      {status !== "disabled" && status !== "checking" && <div>
        <button className="line-button" onClick={() => choose("decline")}>Decline</button>
        <button className="line-button" onClick={() => choose("accept")}>Accept</button>
      </div>}
    </dialog>
  </OpenChoices.Provider>;
}
