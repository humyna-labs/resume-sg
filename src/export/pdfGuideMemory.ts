import { createContext, useContext, useState } from "react";

/** "Don't show this again on this visit": held by the App in memory only, so it survives the export buttons remounting. */
export type PdfGuideMemory = { skip: boolean; setSkip: (v: boolean) => void };

export const PdfGuideMemoryContext = createContext<PdfGuideMemory | null>(null);

/** The App's memory when a provider exists; otherwise a local one (the buttons used on their own). */
export function usePdfGuideMemory(): PdfGuideMemory {
  const shared = useContext(PdfGuideMemoryContext);
  const [skip, setSkip] = useState(false);
  return shared ?? { skip, setSkip };
}
