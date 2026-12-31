import { Platform, PermissionsAndroid, Alert, Linking } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';

export interface PickedMediaAsset {
  name: string;
  sizeBytes: number;
  mimeType: string;
  uri: string;
  durationSeconds?: number;
  geoTag?: { latitude: number; longitude: number };
}

async function ensureCameraAndMicPermissions(needsMic: boolean): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const perms = [PermissionsAndroid.PERMISSIONS.CAMERA];
  if (needsMic) {
    perms.push(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  }
  const results = await PermissionsAndroid.requestMultiple(perms);
  return Object.values(results).every((r) => r === PermissionsAndroid.RESULTS.GRANTED);
}

function getDocumentPicker() {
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

export async function pickMediaFiles(options: {
  accept: string[];
  mediaType?: 'photo' | 'video' | 'audio' | 'file';
  multiple: boolean;
  cameraOnly?: boolean;
  requireGeoTag?: boolean;
}): Promise<PickedMediaAsset[]> {
  const resolvedType =
    options.mediaType ||
    (options.accept.some((a) => a.includes('audio'))
      ? 'audio'
      : options.accept.some((a) => a.includes('video'))
      ? 'video'
      : options.accept.some((a) => a.includes('pdf') || a.includes('word'))
      ? 'file'
      : 'photo');

  // 1. AUDIO: Never fall back to react-native-image-picker (which only picks photos/videos)
  if (resolvedType === 'audio') {
    if (Platform.OS === 'android') {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
    }

    const docPicker = getDocumentPicker();
    if (!docPicker) {
      if (options.cameraOnly && Platform.OS === 'android') {
        // Launch built-in Android Voice Recorder app if installed
        await Linking.sendIntent('android.provider.MediaStore.RECORD_SOUND').catch(() => {
          Alert.alert(
            'Audio Picker Setup',
            'Install @react-native-documents/picker and rebuild Android to record/select audio files.'
          );
        });
      } else {
        Alert.alert(
          'Audio Picker Setup',
          'Install @react-native-documents/picker and rebuild Android to upload audio files.'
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
          return mime.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|opus|3gp|amr|flac)$/i.test(name);
        })
        .map((f: any) => ({
          name: f.name || `voice_note_${Date.now()}.m4a`,
          sizeBytes: Number(f.size || 0),
          mimeType: f.type || 'audio/mp4',
          uri: f.uri,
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

        return (results || []).map((f: any) => ({
          name: f.name || `document_${Date.now()}.pdf`,
          sizeBytes: Number(f.size || 0),
          mimeType: f.type || 'application/pdf',
          uri: f.uri,
        }));
      } catch {
        return [];
      }
    }
  }

  // 3. PHOTO / VIDEO / DOCUMENT SCAN: Use react-native-image-picker
  const mediaKind = resolvedType === 'video' ? 'video' : 'photo';

  if (options.cameraOnly) {
    const ok = await ensureCameraAndMicPermissions(mediaKind === 'video');
    if (!ok) {
      Alert.alert('Permission Required', 'Camera permission is required to capture media.');
      return [];
    }

    const res = await launchCamera({
      mediaType: mediaKind,
      quality: 0.85,
      videoQuality: 'medium',
      saveToPhotos: false,
    });

    if (res.didCancel || res.errorCode || !res.assets) return [];

    return res.assets.map((a) => ({
      name: a.fileName || `${mediaKind}_${Date.now()}.${mediaKind === 'video' ? 'mp4' : 'jpg'}`,
      sizeBytes: Number(a.fileSize || 0),
      mimeType: a.type || (mediaKind === 'video' ? 'video/mp4' : 'image/jpeg'),
      uri: a.uri || '',
      durationSeconds: a.duration ? Math.round(a.duration) : undefined,
    }));
  }

  const res = await launchImageLibrary({
    mediaType: mediaKind,
    selectionLimit: options.multiple ? 0 : 1,
    quality: 0.85,
  });

  if (res.didCancel || res.errorCode || !res.assets) return [];

  return res.assets.map((a) => ({
    name: a.fileName || `${mediaKind}_${Date.now()}.${mediaKind === 'video' ? 'mp4' : 'jpg'}`,
    sizeBytes: Number(a.fileSize || 0),
    mimeType: a.type || (mediaKind === 'video' ? 'video/mp4' : 'image/jpeg'),
    uri: a.uri || '',
    durationSeconds: a.duration ? Math.round(a.duration) : undefined,
  }));
}