import { Platform, Alert, Linking } from 'react-native';

export interface PickedMediaAsset {
  name: string;
  sizeBytes: number;
  mimeType: string;
  uri: string;
  durationSeconds?: number;
  geoTag?: { latitude: number; longitude: number };
}

function getPermissionsAndroid(): any {
  if (Platform.OS !== 'android') return null;
  try {
    return require('react-native').PermissionsAndroid;
  } catch {
    return null;
  }
}

function getDocumentPicker(): any {
  try {
    return require('@react-native-documents/picker');
  } catch {
    try {
      return require('react-native-document-picker');
    } catch {
      return null;
    }
  }
}

async function resolveOptionalGeoTag(): Promise<{ latitude: number; longitude: number } | undefined> {
  try {
    let geo: any = (globalThis as any).navigator?.geolocation;
    if (Platform.OS !== 'web') {
      try {
        const RNGeolocation = require('@react-native-community/geolocation');
        geo = RNGeolocation?.default || RNGeolocation;
      } catch {
        // Fallback to global navigator.geolocation
      }
    }
    if (!geo || typeof geo.getCurrentPosition !== 'function') return undefined;

    const PermissionsAndroid = getPermissionsAndroid();
    if (PermissionsAndroid) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
    }

    return await new Promise((resolve) => {
      geo.getCurrentPosition(
        (pos: any) =>
          resolve({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
          }),
        () => resolve(undefined),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 30000 }
      );
    });
  } catch {
    return undefined;
  }
}

export async function pickMediaFiles(options: {
  accept: string[];
  mediaType?: 'photo' | 'video' | 'audio' | 'file';
  multiple: boolean;
  cameraOnly?: boolean;
  requireGeoTag?: boolean;
}): Promise<PickedMediaAsset[]> {
  const PermissionsAndroid = getPermissionsAndroid();

  const resolvedType =
    options.mediaType ||
    (options.accept.some((m) => m.startsWith('audio/') || /\.(mp3|m4a|aac|wav)$/i.test(m))
      ? 'audio'
      : options.accept.some((m) => m.startsWith('video/'))
      ? 'video'
      : options.accept.some((m) => m.includes('pdf') || m.includes('word'))
      ? 'file'
      : 'photo');

  // 1. AUDIO: Never route to react-native-image-picker (which only picks photos/videos)
  if (resolvedType === 'audio') {
    if (PermissionsAndroid) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    }

    const docPicker = getDocumentPicker();
    if (!docPicker) {
      if (options.cameraOnly && Platform.OS === 'android') {
        await Linking.sendIntent('android.provider.MediaStore.RECORD_SOUND').catch(() => {
          Alert.alert(
            'Audio Picker Setup',
            'Install @react-native-documents/picker and rebuild on Android to select or record audio.'
          );
        });
      } else {
        Alert.alert(
          'Audio Picker Setup',
          'Install @react-native-documents/picker and rebuild on Android to upload audio files.'
        );
      }
      return [];
    }

    try {
      const types = docPicker.types || docPicker.default?.types;
      const pickFn = docPicker.pick || docPicker.default?.pick;
      const results = await pickFn({
        type: types ? [types.audio] : ['audio/*'],
        allowMultiSelection: options.multiple,
      });

      return (results || [])
        .filter((f: any) => {
          const mime = String(f.type || '').toLowerCase();
          const name = String(f.name || '').toLowerCase();
          return (
            mime.startsWith('audio/') ||
            /\.(mp3|m4a|aac|wav|ogg|opus|3gp|amr|flac)$/i.test(name)
          );
        })
        .map((f: any, idx: number) => ({
          name: f.name || `voice_note_${Date.now()}_${idx}.m4a`,
          sizeBytes: Number(f.size || 0),
          mimeType: f.type || 'audio/mp4',
          uri: f.uri || '',
        }));
    } catch {
      return [];
    }
  }

  // 2. DOCUMENTS (PDF / Word / Mixed): Use Document Picker when uploading files
  if (resolvedType === 'file' && !options.cameraOnly) {
    const docPicker = getDocumentPicker();
    if (docPicker) {
      try {
        const types = docPicker.types || docPicker.default?.types;
        const pickFn = docPicker.pick || docPicker.default?.pick;
        const results = await pickFn({
          type: types ? [types.pdf, types.doc, types.docx, types.images] : ['*/*'],
          allowMultiSelection: options.multiple,
        });

        return (results || []).map((f: any, idx: number) => ({
          name: f.name || `document_${Date.now()}_${idx}.pdf`,
          sizeBytes: Number(f.size || 0),
          mimeType: f.type || 'application/pdf',
          uri: f.uri || '',
        }));
      } catch {
        return [];
      }
    }
  }

  // 3. PHOTO / VIDEO / DOCUMENT SCAN: Use react-native-image-picker
  try {
    if (options.cameraOnly && PermissionsAndroid) {
      const camGranted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA
      );
      if (camGranted !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Permission Required', 'Camera permission is required to capture media.');
        return [];
      }
    }

    const currentGeo = options.requireGeoTag ? await resolveOptionalGeoTag() : undefined;

    const imagePicker = require('react-native-image-picker');
    const isVideo = resolvedType === 'video';
    const mediaType = isVideo ? 'video' : 'photo';

    const response = options.cameraOnly
      ? await imagePicker.launchCamera({ mediaType, quality: 0.8 })
      : await imagePicker.launchImageLibrary({
          mediaType,
          selectionLimit: options.multiple ? 5 : 1,
          quality: 0.8,
        });

    if (response.didCancel || !response.assets) return [];

    return response.assets.map((asset: any, idx: number) => ({
      name: asset.fileName || `capture_${Date.now()}_${idx}.${isVideo ? 'mp4' : 'jpg'}`,
      sizeBytes: asset.fileSize || 0,
      mimeType: asset.type || (isVideo ? 'video/mp4' : 'image/jpeg'),
      uri: asset.uri || '',
      durationSeconds: asset.duration ? Math.round(asset.duration) : undefined,
      geoTag: currentGeo,
    }));
  } catch {
    Alert.alert(
      'Media Picker Setup',
      'Ensure react-native-image-picker is installed and rebuilt on Android.'
    );
    return [];
  }
}