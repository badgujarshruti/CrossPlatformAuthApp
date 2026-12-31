import React, { useEffect, useRef, useState } from 'react';
import { View, Pressable, Modal, Platform, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { PickedMediaAsset } from '../utils/mediaPicker';

interface WebLiveCaptureModalProps {
  visible: boolean;
  mode: 'photo' | 'video' | 'audio';
  maxDurationSec?: number;
  requireGeoTag?: boolean;
  onCaptured: (asset: PickedMediaAsset) => void;
  onClose: () => void;
}

export const WebLiveCaptureModal: React.FC<WebLiveCaptureModalProps> = ({
  visible,
  mode,
  maxDurationSec = 60,
  requireGeoTag = false,
  onCaptured,
  onClose,
}) => {
  const { colors } = useTheme();
  const videoRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const recorderRef = useRef<any>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);

  const stopTracks = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t: any) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
    setElapsedSec(0);
  };

  useEffect(() => {
    if (!visible || Platform.OS !== 'web') {
      stopTracks();
      return;
    }

    let cancelled = false;
    setStatusError(null);

    const startDevice = async () => {
      const nav = (globalThis as any).navigator;
      if (!nav?.mediaDevices?.getUserMedia) {
        setStatusError('Camera/Microphone API is not supported in this browser.');
        return;
      }

      try {
        const constraints =
          mode === 'audio'
            ? { audio: true, video: false }
            : mode === 'video'
            ? { video: { facingMode: 'environment' }, audio: true }
            : { video: { facingMode: 'environment' }, audio: false };

        const stream = await nav.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t: any) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current && mode !== 'audio') {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.();
        }
      } catch (err: any) {
        setStatusError(
          err?.message || 'Permission denied or no camera/microphone detected on this device.'
        );
      }
    };

    startDevice();
    return () => {
      cancelled = true;
      stopTracks();
    };
  }, [visible, mode]);

  const fetchGeoIfNeeded = async (): Promise<{ latitude: number; longitude: number } | undefined> => {
    const nav = (globalThis as any).navigator;
    if (!requireGeoTag || !nav?.geolocation) return undefined;

    return new Promise((resolve) => {
      nav.geolocation.getCurrentPosition(
        (pos: any) =>
          resolve({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
          }),
        () => resolve(undefined),
        { enableHighAccuracy: true, timeout: 6000 }
      );
    });
  };

  const handleTakePhoto = async () => {
    const doc = (globalThis as any).document;
    const videoEl = videoRef.current;
    if (!doc || !videoEl) return;

    const canvas = doc.createElement('canvas');
    canvas.width = videoEl.videoWidth || 640;
    canvas.height = videoEl.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

    const geoTag = await fetchGeoIfNeeded();

    canvas.toBlob(
      (blob: Blob | null) => {
        if (!blob) return;
        const url = (globalThis as any).URL.createObjectURL(blob);
        stopTracks();
        onCaptured({
          name: `photo_${Date.now()}.jpg`,
          sizeBytes: blob.size,
          mimeType: 'image/jpeg',
          uri: url,
          geoTag,
        });
        onClose();
      },
      'image/jpeg',
      0.88
    );
  };

  const handleStartRecording = () => {
    if (!streamRef.current) return;
    const MediaRec = (globalThis as any).MediaRecorder;
    if (!MediaRec) {
      setStatusError('Live recording is not supported in this browser.');
      return;
    }

    chunksRef.current = [];
    const mimeType =
      mode === 'audio'
        ? MediaRec.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : 'audio/webm'
        : MediaRec.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : 'video/webm';

    const recorder = new MediaRec(streamRef.current, { mimeType });
    recorderRef.current = recorder;

    const startedAt = Date.now();
    recorder.ondataavailable = (e: any) => {
      if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
    };

    recorder.onstop = () => {
      const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const url = (globalThis as any).URL.createObjectURL(blob);
      const ext = mode === 'audio' ? 'm4a' : 'mp4';
      stopTracks();
      onCaptured({
        name: `${mode}_${Date.now()}.${ext}`,
        sizeBytes: blob.size,
        mimeType: mode === 'audio' ? 'audio/mp4' : 'video/mp4',
        uri: url,
        durationSeconds: durationSec,
      });
      onClose();
    };

    recorder.start();
    setIsRecording(true);
    setElapsedSec(0);

    timerRef.current = setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= maxDurationSec) {
          recorderRef.current?.stop();
          return maxDurationSec;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  if (!visible || Platform.OS !== 'web') return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ThemedText variant="subheading" style={{ marginBottom: 10 }}>
            {mode === 'photo'
              ? '📷 Live Camera Capture'
              : mode === 'video'
              ? '🎥 Live Video Recorder'
              : '🎙️ Live Voice Recorder'}
          </ThemedText>

          {statusError ? (
            <ThemedText style={{ color: colors.error, marginBottom: 12 }}>{statusError}</ThemedText>
          ) : mode === 'audio' ? (
            <View
              style={[
                styles.audioBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <ThemedText style={{ fontSize: 28 }}>{isRecording ? '🔴' : '🎙️'}</ThemedText>
              <ThemedText style={{ fontWeight: '700', marginTop: 6 }}>
                {isRecording
                  ? `Recording Audio... ${elapsedSec}s / ${maxDurationSec}s`
                  : 'Microphone Ready'}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.videoWrap}>
              <video
                ref={videoRef}
                muted
                playsInline
                style={{
                  width: '100%',
                  height: 260,
                  objectFit: 'cover',
                  borderRadius: 10,
                  backgroundColor: '#000',
                }}
              />
              {isRecording && (
                <View style={styles.recBadge}>
                  <ThemedText style={{ color: '#FFF', fontWeight: '700', fontSize: 12 }}>
                    ● REC {elapsedSec}s / {maxDurationSec}s
                  </ThemedText>
                </View>
              )}
            </View>
          )}

          <View style={styles.btnRow}>
            <Pressable
              onPress={() => {
                stopTracks();
                onClose();
              }}
              style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
            >
              <ThemedText style={{ fontWeight: '700' }}>Cancel</ThemedText>
            </Pressable>

            {!statusError && mode === 'photo' && (
              <Pressable
                onPress={handleTakePhoto}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <ThemedText style={{ color: '#FFF', fontWeight: '700' }}>📸 Snap Photo</ThemedText>
              </Pressable>
            )}

            {!statusError && (mode === 'video' || mode === 'audio') && !isRecording && (
              <Pressable
                onPress={handleStartRecording}
                style={[styles.primaryBtn, { backgroundColor: '#DC2626' }]}
              >
                <ThemedText style={{ color: '#FFF', fontWeight: '700' }}>
                  ● Start Recording
                </ThemedText>
              </Pressable>
            )}

            {!statusError && (mode === 'video' || mode === 'audio') && isRecording && (
              <Pressable
                onPress={handleStopRecording}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <ThemedText style={{ color: '#FFF', fontWeight: '700' }}>
                  ⏹ Stop & Save ({elapsedSec}s)
                </ThemedText>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: { width: '100%', maxWidth: 480, borderRadius: 14, borderWidth: 1, padding: 18 },
  videoWrap: { position: 'relative', marginBottom: 14 },
  recBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(220, 38, 38, 0.9)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  audioBox: {
    height: 150,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  btnRow: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end' },
  cancelBtn: { paddingVertical: 11, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1 },
  primaryBtn: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 8 },
});