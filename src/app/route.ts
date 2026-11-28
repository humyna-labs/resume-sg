import { useEffect, useState } from "react";

export type Route = "home" | "app" | "how" | "faq" | "contact" | "privacy" | "disclaimer" | "templates" | "sections" | "example";

const MAP: Record<string, Route> = {
  "#/": "home",
  "#/app": "app",
  "#/how-it-works": "how",
  "#/faq": "faq",
  "#/contact": "contact",
  "#/privacy": "privacy",
  "#/disclaimer": "disclaimer",
  "#/templates": "templates",
  "#/sections": "sections",
  "#/example": "example",
};

export function parseRoute(hash: string): Route {
  if (hash.startsWith("#/faq/")) return "faq";
  const q = hash.indexOf("?");
  return MAP[q === -1 ? hash : hash.slice(0, q)] ?? "home";
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseRoute(window.location.hash));
    window.addEventListener("hashchange", on);
    on();
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
