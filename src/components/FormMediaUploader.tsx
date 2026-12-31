import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Pressable,
  Image, 
  Platform,
  NativeModules,
  Alert,
  StyleSheet,
} from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { pickMediaFiles, PickedMediaAsset } from '../utils/mediaPicker';
import { WebLiveCaptureModal } from './WebLiveCaptureModal';

interface FormMediaUploaderProps {
  label: string;
  mediaType: 'photo' | 'video' | 'audio' | 'file';
  accept?: string[];
  maxCount?: number;
  maxSizeMB?: number;
  maxDurationSec?: number;
  cameraOnly?: boolean;
  requireGeoTag?: boolean;
  value: PickedMediaAsset[];
  onChange: (files: PickedMediaAsset[]) => void;
  error?: string;
}

async function ensurePersistentDataUri(asset: PickedMediaAsset): Promise<PickedMediaAsset> {
  if (Platform.OS !== 'web' || !asset.uri || asset.uri.startsWith('data:')) {
    return asset;
  }
  try {
    const res = await fetch(asset.uri);
    const blob = await res.blob();
    const dataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    return { ...asset, uri: dataUrl };
  } catch {
    return asset;
  }
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = Math.floor(sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export const FormMediaUploader: React.FC<FormMediaUploaderProps> = ({
  label,
  mediaType,
  accept = ['*/*'],
  maxCount = 1,
  maxSizeMB = 10,
  maxDurationSec,
  value = [],
  onChange,
  error,
}) => {
  const { colors } = useTheme();
  const [localError, setLocalError] = useState<string | null>(null);
  const [liveModalOpen, setLiveModalOpen] = useState(false);

  // Native in-app voice recording state
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const timerRef = useRef<any>(null);
  const recordStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      NativeModules.NativeAudioRecorder?.cancelRecording?.().catch?.(() => {});
    };
  }, []);

  const effectiveAccept =
    mediaType === 'file'
      ? Array.from(
          new Set([
            ...accept,
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'image/jpeg',
            'image/png',
            '.pdf',
            '.doc',
            '.docx',
          ])
        )
      : mediaType === 'audio'
      ? ['audio/*', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/wav', '.m4a', '.mp3', '.aac', '.wav']
      : accept;

  const validateAndAppend = async (
    picked: PickedMediaAsset[],
    replaceExisting: boolean = false
  ): Promise<PickedMediaAsset[] | null> => {
    if (picked.length === 0) return null;

    const maxBytes = maxSizeMB * 1024 * 1024;
    const persistedAssets: PickedMediaAsset[] = [];

    for (const item of picked) {
      const mime = (item.mimeType || '').toLowerCase();
      const fileName = (item.name || '').toLowerCase();

      if (mediaType === 'audio') {
        const isAudioExt = /\.(mp3|m4a|aac|wav|ogg|opus|3gp|amr|flac)$/i.test(fileName);
        if (!mime.startsWith('audio/') && !isAudioExt) {
          setLocalError(
            'Please select or record an audio file (MP3, M4A, AAC, WAV). Photos and videos are not allowed here.'
          );
          return null;
        }
      }

      if (mediaType === 'photo' && !mime.startsWith('image/')) {
        setLocalError(`"${item.name}" is not a valid photo file.`);
        return null;
      }

      if (mediaType === 'video' && !mime.startsWith('video/')) {
        setLocalError(`"${item.name}" is not a valid video file.`);
        return null;
      }

      if (item.sizeBytes > maxBytes) {
        setLocalError(`"${item.name}" exceeds the ${maxSizeMB} MB limit.`);
        return null;
      }

      if (maxDurationSec && item.durationSeconds && item.durationSeconds > maxDurationSec) {
        setLocalError(
          `"${item.name}" (${item.durationSeconds}s) exceeds max duration of ${maxDurationSec}s.`
        );
        return null;
      }

      persistedAssets.push(await ensurePersistentDataUri(item));
    }

    setLocalError(null);
    const baseList = replaceExisting ? [] : value;
    const combined = [...baseList, ...persistedAssets].slice(0, maxCount);
    onChange(combined);
    return combined;
  };

  const stopAndSaveAudioRecording = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
    setIsRecordingAudio(false);
    setRecordSeconds(0);

    try {
      const uri: string = await NativeModules.NativeAudioRecorder.stopRecording();
      if (!uri) {
        setLocalError('Recording stopped without saving audio.');
        return;
      }

      await validateAndAppend(
        [
          {
            name: `voice_note_${Date.now()}.m4a`,
            sizeBytes: Math.max(16 * 1024, elapsedSec * 16 * 1024),
            mimeType: 'audio/mp4',
            uri,
            durationSeconds: elapsedSec,
          },
        ],
        maxCount === 1
      );
    } catch (err: any) {
      setLocalError(err?.message || 'Unable to save recorded voice note.');
    }
  };

  const cancelAudioRecording = async () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsRecordingAudio(false);
    setRecordSeconds(0);
    await NativeModules.NativeAudioRecorder?.cancelRecording?.().catch?.(() => {});
  };

  const startNativeAudioRecording = async () => {
    try {
      if (Platform.OS === 'android') {
        const { PermissionsAndroid } = require('react-native');
        const granted = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO
        );
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
          setLocalError('Microphone permission is required to record a voice note.');
          return;
        }
      }

      if (!NativeModules.NativeAudioRecorder?.startRecording) {
        setLocalError(
          'NativeAudioRecorder is not linked in this APK yet. Rebuild Android once to enable live recording.'
        );
        return;
      }

      await NativeModules.NativeAudioRecorder.startRecording();
      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecordingAudio(true);

      const limit = maxDurationSec || 120;
      timerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSeconds(sec);
        if (sec >= limit) {
          stopAndSaveAudioRecording();
        }
      }, 500);
    } catch (err: any) {
      setIsRecordingAudio(false);
      setLocalError(err?.message || 'Could not start microphone recording.');
    }
  };

  const runDocumentScanLoop = async (currentItems: PickedMediaAsset[]) => {
    const picked = await pickMediaFiles({
      accept: ['image/jpeg', 'image/png'],
      mediaType: 'photo',
      multiple: false,
      cameraOnly: true,
      requireGeoTag: false,
    } as any);

    if (picked.length === 0) return;

    const renamed = picked.map((p, idx) => ({
      ...p,
      name: `scanned_page_${currentItems.length + idx + 1}_${Date.now()}.jpg`,
    }));

    const maxBytes = maxSizeMB * 1024 * 1024;
    if (renamed[0].sizeBytes > maxBytes) {
      setLocalError(`"${renamed[0].name}" exceeds the ${maxSizeMB} MB limit.`);
      return;
    }

    const updated = [...currentItems, ...renamed].slice(0, maxCount);
    setLocalError(null);
    onChange(updated);

    if (updated.length < maxCount && Platform.OS !== 'web') {
      Alert.alert(
        `Page ${updated.length} Scanned`,
        `You have scanned ${updated.length} of ${maxCount} pages. Do you want to scan the next page now?`,
        [
          { text: 'Done', style: 'cancel' },
          {
            text: '+ Scan Next Page',
            onPress: () => runDocumentScanLoop(updated),
          },
        ]
      );
    }
  };

  const isAtMax = value.length >= maxCount;
  const shouldReplace = isAtMax && maxCount === 1;

  const handleLiveCapture = async () => {
    setLocalError(null);
    if (isAtMax && maxCount > 1) {
      setLocalError(`Maximum ${maxCount} files reached. Remove one (✕) to add another.`);
      return;
    }

    if (Platform.OS === 'web') {
      setLiveModalOpen(true);
      return;
    }

    if (mediaType === 'audio') {
      await startNativeAudioRecording();
      return;
    }

    if (mediaType === 'file') {
      await runDocumentScanLoop(shouldReplace ? [] : value);
      return;
    }

    const picked = await pickMediaFiles({
      accept: effectiveAccept,
      mediaType,
      multiple: false,
      cameraOnly: true,
      requireGeoTag: false,
    } as any);
    await validateAndAppend(picked, shouldReplace);
  };

  const handleFileUpload = async () => {
    setLocalError(null);
    if (isAtMax && maxCount > 1) {
      setLocalError(`Maximum ${maxCount} files reached. Remove one (✕) to add another.`);
      return;
    }

    const picked = await pickMediaFiles({
      accept: effectiveAccept,
      mediaType,
      multiple: maxCount > 1,
      cameraOnly: false,
      requireGeoTag: false,
    } as any);
    await validateAndAppend(picked, shouldReplace);
  };

  const removeAt = (idx: number) => {
    setLocalError(null);
    onChange(value.filter((_, i) => i !== idx));
  };

  const liveButtonText = shouldReplace
    ? mediaType === 'photo'
      ? '🔄 Retake Photo'
      : mediaType === 'video'
      ? '🔄 Retake Video'
      : mediaType === 'audio'
      ? '🔄 Re-record Audio'
      : '🔄 Re-scan Document'
    : mediaType === 'photo'
    ? value.length > 0
      ? `📷 Capture Another Photo (${value.length}/${maxCount})`
      : '📷 Capture Live Photo'
    : mediaType === 'video'
    ? `🎥 Record Live Video (Max ${maxDurationSec || 60}s)`
    : mediaType === 'audio'
    ? `🎙️ Record Live Audio (Max ${maxDurationSec || 120}s)`
    : value.length > 0
    ? `📷 Scan Next Page (${value.length}/${maxCount})`
    : '📷 Scan Document Pages';

  const uploadButtonText = shouldReplace
    ? '📁 Replace File'
    : mediaType === 'file'
    ? '📄 Upload PDF / Word / Images'
    : mediaType === 'audio'
    ? '🎵 Upload Audio File'
    : value.length > 0
    ? '📁 Upload More Files'
    : '📁 Upload File';

  const displayError = error || localError;

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={styles.label}>
        {label} ({value.length}/{maxCount})
      </ThemedText>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.inputBg, borderColor: displayError ? colors.error : colors.border },
        ]}
      >
        {isRecordingAudio ? (
          <View
            style={[
              styles.recordingBox,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.error },
            ]}
          >
            <ThemedText style={{ color: colors.error, fontWeight: '700', fontSize: 13.5 }}>
              ● Recording Voice Note... {formatTimer(recordSeconds)} / {formatTimer(maxDurationSec || 120)}
            </ThemedText>

            <View style={styles.actionButtonsRow}>
              <Pressable
                onPress={stopAndSaveAudioRecording}
                style={[styles.liveBtn, { backgroundColor: '#16A34A' }]}
              >
                <ThemedText style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>
                  ⏹ Stop & Save Audio
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={cancelAudioRecording}
                style={[
                  styles.uploadBtn,
                  { borderColor: colors.border, backgroundColor: colors.surface },
                ]}
              >
                <ThemedText style={{ color: colors.textSecondary, fontWeight: '700', fontSize: 13 }}>
                  Cancel
                </ThemedText>
              </Pressable>
            </View>
          </View>
        ) : (
          !(isAtMax && maxCount > 1) && (
            <View style={styles.actionButtonsRow}>
              <Pressable
                onPress={handleLiveCapture}
                style={[styles.liveBtn, { backgroundColor: colors.primary }]}
              >
                <ThemedText style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>
                  {liveButtonText}
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={handleFileUpload}
                style={[
                  styles.uploadBtn,
                  { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                ]}
              >
                <ThemedText style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                  {uploadButtonText}
                </ThemedText>
              </Pressable>
            </View>
          )
        )}

        <ThemedText variant="caption" style={{ color: colors.textSecondary }}>
          Max {maxSizeMB} MB • {effectiveAccept.join(', ')}
        </ThemedText>

        {value.map((file, idx) => {
          const sizeKB = Math.max(1, Math.round(file.sizeBytes / 1024));
          const isImg = file.mimeType.startsWith('image/');
          const extBadge =
            mediaType === 'audio'
              ? 'AUDIO'
              : file.name.split('.').pop()?.toUpperCase() || mediaType.toUpperCase();
          return (
            <View
              key={`${file.name}_${idx}`}
              style={[
                styles.fileRow,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              {isImg && file.uri ? (
                <Image source={{ uri: file.uri }} style={styles.thumb} />
              ) : (
                <View style={[styles.fileIcon, { backgroundColor: colors.primarySoft }]}>
                  <ThemedText style={{ fontWeight: '700', color: colors.primary, fontSize: 11 }}>
                    {extBadge}
                  </ThemedText>
                </View>
              )}

              <View style={{ flex: 1 }}>
                <ThemedText style={{ fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
                  {file.name}
                </ThemedText>
                <ThemedText variant="caption">
                  {sizeKB} KB
                  {file.durationSeconds ? ` • ${file.durationSeconds}s` : ''}
                  {file.uri?.startsWith('data:') ? ' • Saved to DB' : ''}
                </ThemedText>
              </View>

              <Pressable onPress={() => removeAt(idx)} style={{ padding: 6 }}>
                <ThemedText style={{ color: colors.error, fontWeight: '700' }}>✕</ThemedText>
              </Pressable>
            </View>
          );
        })}
      </View>

      {displayError && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 5 }}>
          {displayError}
        </ThemedText>
      )}

      <WebLiveCaptureModal
        visible={liveModalOpen}
        mode={mediaType === 'file' ? 'photo' : mediaType}
        maxDurationSec={maxDurationSec}
        requireGeoTag={false}
        onCaptured={(asset) => validateAndAppend([asset], shouldReplace)}
        onClose={() => setLiveModalOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontWeight: '600', marginBottom: 6 },
  card: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 10 },
  recordingBox: { padding: 12, borderRadius: 8, borderWidth: 1, gap: 10 },
  actionButtonsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  liveBtn: {
    flex: 1,
    minWidth: 180,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  uploadBtn: {
    flex: 1,
    minWidth: 170,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
  },
  thumb: { width: 46, height: 46, borderRadius: 6 },
  fileIcon: {
    width: 46,
    height: 46,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
});



















