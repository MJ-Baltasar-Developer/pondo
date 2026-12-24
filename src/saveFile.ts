import { Capacitor } from '@capacitor/core';

/** True inside the Android app, false on the website and in the Windows app. */
export const inPhoneApp = () => Capacitor.isNativePlatform();

/**
 * Saves text to a file the person can find again. In a browser that is a download, and the browser
 * shows what happened to it. The Android app cannot download, so there it is written to Documents,
 * where it survives uninstalling, and the file name is returned. Throws when it was not saved.
 */
export async function saveFile(name: string, day: string, text: string): Promise<string | null> {
  if (!inPhoneApp()) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}-${day}.json`;
    a.click();
    URL.revokeObjectURL(url);
    return null;
  }

  const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
  // The time keeps names apart. After a reinstall, Android refuses to write over the old app's files.
  const time = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  const path = `${name}-${day}-${time}.json`;
  await Filesystem.writeFile({ path, data: text, directory: Directory.Documents, encoding: Encoding.UTF8 });
  // People uninstall the app trusting this file, so look at it before saying it is there.
  const { size } = await Filesystem.stat({ path, directory: Directory.Documents });
  if (size !== new TextEncoder().encode(text).length) throw new Error('The file is not complete');
  return path;
}
