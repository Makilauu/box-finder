/** Hands a file made in the page to the browser, as a download. */
export const saveFile = (file: Blob, name: string): void => {
  const address = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers start reading a little later.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
};
