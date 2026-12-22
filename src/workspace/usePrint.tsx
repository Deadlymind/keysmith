"use client";

import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Prints something other than the page. The sheet only exists while the print dialog is open, and
 * the style sheet hides everything else on paper.
 */
export function usePrint(): { sheet: ReactNode; print: (content: ReactNode) => void } {
  const [content, setContent] = useState<ReactNode>(null);
  useEffect(() => {
    if (!content) return;
    const done = () => setContent(null);
    window.addEventListener("afterprint", done);
    window.print();
    return () => window.removeEventListener("afterprint", done);
  }, [content]);
  return { sheet: content ? createPortal(<div className="print-sheet">{content}</div>, document.body) : null, print: setContent };
}
