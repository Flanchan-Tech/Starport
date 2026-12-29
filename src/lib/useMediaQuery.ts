import { useEffect, useState } from "react";

/** Subscribe to a CSS media query (used for the desktop / mobile shell switch). */
export function useMediaQuery(query: string): boolean {
  const read = () => (typeof window === "undefined" ? false : window.matchMedia(query).matches);
  const [matches, setMatches] = useState(read);

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}
