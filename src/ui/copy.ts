/** Copies a text. false when the browser refuses: the page must then let people select it. */
export const copyText = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** Copies a table together with its plain-text version. */
export const copyRich = async (html: string, text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch {
    return copyByHand(html);
  }
};

/** The old way, still the only one in some browsers: select the table in the page and copy it. */
const copyByHand = (html: string): boolean => {
  const holder = document.createElement('div');
  holder.contentEditable = 'true';
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;background:#fff';
  holder.innerHTML = html;
  document.body.append(holder);
  const selection = window.getSelection();
  selection?.selectAllChildren(holder);
  let done = false;
  try {
    done = document.execCommand('copy');
  } catch {
    done = false;
  }
  selection?.removeAllRanges();
  holder.remove();
  return done;
};
