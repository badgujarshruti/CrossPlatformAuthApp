export interface PickedMediaAsset {
  name: string;
  sizeBytes: number;
  mimeType: string;
  uri: string;
  durationSeconds?: number;
  geoTag?: { latitude: number; longitude: number };
}

export async function pickMediaFiles(options: {
  accept: string[];
  multiple: boolean;
  cameraOnly?: boolean;
  requireGeoTag?: boolean;
}): Promise<PickedMediaAsset[]> {
  const doc = (globalThis as any).document;
  const nav = (globalThis as any).navigator;
  if (!doc) return [];

  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = options.accept.join(',');
    input.multiple = options.multiple;
    if (options.cameraOnly) {
      input.setAttribute('capture', 'environment');
    }

    input.onchange = async () => {
      const fileList: any[] = Array.from(input.files || []);
      if (fileList.length === 0) {
        resolve([]);
        return;
      }

      let currentGeo: { latitude: number; longitude: number } | undefined;
      if (options.requireGeoTag && nav?.geolocation) {
        currentGeo = await new Promise((resGeo) => {
          nav.geolocation.getCurrentPosition(
            (pos: any) =>
              resGeo({
                latitude: Number(pos.coords.latitude.toFixed(6)),
                longitude: Number(pos.coords.longitude.toFixed(6)),
              }),
            () => resGeo(undefined),
            { enableHighAccuracy: true, timeout: 8000 }
          );
        });
      }

      const results: PickedMediaAsset[] = [];
      for (const file of fileList) {
        const objectUrl = (globalThis as any).URL.createObjectURL(file);
        let durationSeconds: number | undefined;

        if (file.type?.startsWith('video/') || file.type?.startsWith('audio/')) {
          durationSeconds = await getWebMediaDuration(objectUrl, file.type);
        }

        results.push({
          name: file.name,
          sizeBytes: file.size,
          mimeType: file.type || 'application/octet-stream',
          uri: objectUrl,
          durationSeconds,
          geoTag: currentGeo,
        });
      }
      resolve(results);
    };

    input.click();
  });
}

function getWebMediaDuration(url: string, mimeType: string): Promise<number | undefined> {
  const doc = (globalThis as any).document;
  if (!doc) return Promise.resolve(undefined);

  return new Promise((resolve) => {
    const el = doc.createElement(mimeType.startsWith('video/') ? 'video' : 'audio');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Math.round(el.duration) : undefined;
      resolve(dur);
    };
    el.onerror = () => resolve(undefined);
    el.src = url;
  });
}