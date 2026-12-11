const key = "ai-hr-report";
const listeners = new Set<() => void>();
let saved: string | null | undefined;

export function subscribeToReport(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function readReport() {
  if (saved !== undefined) return saved;
  try { return sessionStorage.getItem(key); }
  catch { return null; }
}

export function saveReport(report: unknown) {
  saved = JSON.stringify(report);
  try { sessionStorage.setItem(key, saved); }
  catch { /* The report remains available until the page is reloaded. */ }
  listeners.forEach((listener) => listener());
}

export function clearReport() {
  saved = null;
  try { sessionStorage.removeItem(key); }
  catch { /* Storage may be disabled. */ }
  listeners.forEach((listener) => listener());
}
