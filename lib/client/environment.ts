// workItems.ts's schema comment: "browser, os, viewport, page url, app
// version — captured automatically." Raw userAgent is stored rather than
// parsed into separate browser/os fields — parsing reliably needs a UA
// database this project doesn't depend on, and the raw string is still
// useful for triage as-is. "App version" is omitted: this project has no
// release/version scheme yet (package.json's 0.1.0 is a placeholder, not
// meaningful to whoever triages a report) — add it once P7's deployment
// docs establish one.
export type EnvironmentSnapshot = {
  userAgent: string;
  viewport: { width: number; height: number };
  pageUrl: string;
};

export function captureEnvironmentSnapshot(): EnvironmentSnapshot | undefined {
  if (typeof window === "undefined") return undefined;
  return {
    userAgent: navigator.userAgent,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    pageUrl: window.location.href,
  };
}
