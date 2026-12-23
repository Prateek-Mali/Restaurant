import { useState } from 'react';

// Copy button: [copied, copy]. copied is true for a moment after it worked.
// Where the browser does not allow copying, a box shows the text to copy by hand.
export function useCopy(text, ms = 1500) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), ms);
    } catch {
      window.prompt('Could not copy by itself. Copy this:', text);
    }
  }
  return [copied, copy];
}
