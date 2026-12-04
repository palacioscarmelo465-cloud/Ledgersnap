import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result ?? '');
      resolve(s.slice(s.indexOf(',') + 1));
    };
    r.onerror = () => reject(new Error('Could not read file data.'));
    r.readAsDataURL(blob);
  });
}

/** Saves a generated file locally, then opens Android’s system share/save sheet. No Google account or Google service is used by LedgerSnap. */
export async function saveFile(
  fileName: string,
  data: Blob | string,
  base64 = false
): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const b64 = data instanceof Blob ? await blobToBase64(data) : base64 ? data : btoa(data);
    const written = await Filesystem.writeFile({
      path: fileName,
      data: b64,
      directory: Directory.Cache,
    });
    await Share.share({ title: fileName, url: written.uri, dialogTitle: `Save or share ${fileName}` });
    return;
  }
  const blob =
    data instanceof Blob
      ? data
      : new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
