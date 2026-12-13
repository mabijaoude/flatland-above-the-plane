type Choice = "accept" | "decline";
type Runtime = {
  enabled: boolean;
  provider: string;
  measurementId: string;
  consentMode: string;
  consentVersion: number;
  regionPolicy: { policyVersion: number; endpoint: string; unknownRegion: string; outsideProtectedRegions: string };
};

declare global {
  interface Window {
    dataLayer: IArguments[];
    gtag: (...values: unknown[]) => void;
    [key: `ga-disable-${string}`]: boolean;
  }
}

export function installQueue(target: Window) {
  target.dataLayer ||= [];
  target.gtag = function gtag() {
    target.dataLayer.push(arguments);
  };
}

export function validRuntime(config?: Runtime): config is Runtime {
  return config?.enabled === true && config.provider === "ga4" && /^G-[A-Z0-9]+$/.test(config.measurementId)
    && config.consentMode === "regional-basic" && config.consentVersion === 2
    && config.regionPolicy?.policyVersion === 1 && config.regionPolicy.endpoint === "/privacy/region"
    && config.regionPolicy.unknownRegion === "require-consent" && config.regionPolicy.outsideProtectedRegions === "auto-grant";
}

export function automatic(region: Record<string, unknown> | undefined) {
  return region?.region === "general" && region.consentMode === "regional-basic" && region.policyVersion === 1
    && region.analyticsDefault === "granted" && region.requiresConsent === false;
}

const key = "flatland-analytics";
function readChoice(): Choice | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    if ((value?.version === 1 || value?.version === 2) && ["accept", "decline"].includes(value.choice)) {
      if (value.version === 1) storeChoice(value.choice);
      return value.choice;
    }
  } catch { /* Choices can still be made in memory. */ }
}

function storeChoice(choice: Choice) {
  try {
    localStorage.setItem(key, JSON.stringify({ version: 2, choice }));
    return true;
  } catch { return false; }
}

async function readJson(path: string) {
  try {
    const response = await fetch(path, {
      cache: "no-store", credentials: "omit", redirect: "error", signal: AbortSignal.timeout(5500)
    });
    if (response.ok && response.headers.get("content-type")?.includes("application/json")) return await response.json();
  } catch { /* A missing service cannot grant consent. */ }
}

const restrictions = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
function activate(id: string) {
  window[`ga-disable-${id}`] = false;
  if (document.getElementById("flatland-ga")) {
    window.gtag("consent", "update", { ...restrictions, analytics_storage: "granted" });
    return;
  }
  installQueue(window);
  window.gtag("consent", "default", { ...restrictions, analytics_storage: "granted" });
  window.gtag("set", "url_passthrough", false);
  window.gtag("set", "ads_data_redaction", true);
  window.gtag("js", new Date());
  window.gtag("config", id, {
    send_page_view: true,
    page_title: document.title,
    page_location: location.origin + location.pathname,
    page_referrer: "",
    cookie_domain: "none",
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });
  const script = document.createElement("script");
  script.id = "flatland-ga";
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.appendChild(script);
}

function disable(id: string) {
  window[`ga-disable-${id}`] = true;
  window.gtag?.("consent", "update", { ...restrictions, analytics_storage: "denied" });
  for (const name of ["_ga", "_ga_" + id.slice(2)]) {
    document.cookie = name + "=; Path=/; Max-Age=0; SameSite=Lax";
  }
}

export type AnalyticsState = "checking" | "disabled" | "automatic" | "ask" | Choice;
export function createAnalytics(update: (state: AnalyticsState) => void) {
  let config: Runtime | undefined;
  let choice = readChoice();

  function apply() {
    if (!validRuntime(config)) return update("disabled");
    if (choice === "accept") activate(config.measurementId);
    if (choice === "decline") disable(config.measurementId);
    update(choice || "ask");
  }

  async function start() {
    config = (await readJson("/runtime-config.json"))?.analytics;
    if (!validRuntime(config) || choice) return apply();
    const region = await readJson(config.regionPolicy.endpoint);
    // A decision made while the request was in flight takes precedence.
    if (choice || !automatic(region)) return apply();
    activate(config.measurementId);
    update("automatic");
  }

  function choose(value: Choice) {
    choice = value;
    const saved = storeChoice(value);
    apply();
    return saved;
  }

  function sync(event: StorageEvent) {
    if (event.key !== key) return;
    choice = readChoice();
    if (choice) apply();
  }

  return { start, choose, sync };
}
