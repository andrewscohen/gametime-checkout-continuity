export const DEMO_FAN_ID = "demo-fan-1";
export const DEMO_FAN_LOGGED_IN_KEY = "gt-demo-fan-logged-in";
const DEMO_FAN_LOGGED_IN_CHANGE_EVENT = "gt-demo-fan-logged-in-change";

export function readDemoFanLoggedIn() {
  if (typeof window === "undefined") {
    return false;
  }

  const storedValue = window.localStorage.getItem(DEMO_FAN_LOGGED_IN_KEY);

  if (storedValue === null) {
    return false;
  }

  try {
    return JSON.parse(storedValue) === true;
  } catch {
    return storedValue === "true";
  }
}

export function writeDemoFanLoggedIn(loggedIn: boolean) {
  window.localStorage.setItem(DEMO_FAN_LOGGED_IN_KEY, JSON.stringify(loggedIn));
  window.dispatchEvent(new Event(DEMO_FAN_LOGGED_IN_CHANGE_EVENT));
}

export function subscribeDemoFanLoggedIn(callback: () => void) {
  function handleStorage(event: StorageEvent) {
    if (event.key === DEMO_FAN_LOGGED_IN_KEY) {
      callback();
    }
  }

  // storage fires in other tabs only; the custom event updates the tab that changed the demo login flag.
  window.addEventListener("storage", handleStorage);
  window.addEventListener(DEMO_FAN_LOGGED_IN_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(DEMO_FAN_LOGGED_IN_CHANGE_EVENT, callback);
  };
}
