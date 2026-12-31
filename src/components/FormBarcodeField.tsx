import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, TextInput, Pressable, Platform, Modal, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { pickMediaFiles } from '../utils/mediaPicker';

interface FormBarcodeFieldProps {
  label: string;
  formats?: string[];
  allowManualEntry?: boolean;
  maxLength?: number;
  value: string;
  onChange: (val: string) => void;
  error?: string;
}

export const FormBarcodeField: React.FC<FormBarcodeFieldProps> = ({
  label,
  formats = ['QR_CODE', 'CODE_128'],
  allowManualEntry = true,
  maxLength = 50,
  value,
  onChange,
  error,
}) => {
  const { colors, typography } = useTheme();
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [liveScannerOpen, setLiveScannerOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!liveScannerOpen || Platform.OS !== 'web') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);

    const startLiveScanner = async () => {
      try {
        const nav = globalThis.navigator as any;
        if (!nav?.mediaDevices?.getUserMedia) {
          setCameraError('Camera access is not available in this browser. Use Upload QR Image or type the code.');
          return;
        }

        const stream: MediaStream = await nav.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const win = globalThis as any;
        if (!win.BarcodeDetector) {
          setCameraError(
            'Live auto-decode is not supported in this browser. Use "Upload QR Image" or enter the code manually.'
          );
          return;
        }

        const detector = new win.BarcodeDetector({
          formats: formats.map((f) => f.toLowerCase()),
        });

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0].rawValue) {
                onChange(String(codes[0].rawValue).slice(0, maxLength));
                setScanMsg(`✓ Scanned: ${codes[0].rawValue}`);
                setLiveScannerOpen(false);
                return;
              }
            }
          } catch {
            // Continue scanning next frame
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err: any) {
        setCameraError(
          err?.message || 'Unable to access webcam. Please allow camera permission or use Upload QR Image.'
        );
      }
    };

    startLiveScanner();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [liveScannerOpen, formats, maxLength, onChange, stopCamera]);

  const decodeImageUri = async (uri: string): Promise<string | null> => {
    const win = globalThis as any;
    if (Platform.OS === 'web' && win.BarcodeDetector) {
      try {
        const detector = new win.BarcodeDetector({
          formats: formats.map((f) => f.toLowerCase()),
        });
        const img = new win.Image();
        img.src = uri;
        await img.decode();
        const codes = await detector.detect(img);
        if (codes.length > 0 && codes[0].rawValue) {
          return String(codes[0].rawValue).slice(0, maxLength);
        }
      } catch {
        return null;
      }
    }
    return null;
  };

  const handleLiveScanPress = async () => {
    setScanMsg(null);
    if (Platform.OS === 'web') {
      setLiveScannerOpen(true);
      return;
    }

    const assets = await pickMediaFiles({
      accept: ['image/jpeg', 'image/png'],
      multiple: false,
      cameraOnly: true,
    });
    if (assets.length === 0) return;

    const decoded = await decodeImageUri(assets[0].uri);
    if (decoded) {
      onChange(decoded);
      setScanMsg(`✓ Scanned: ${decoded}`);
    } else {
      setScanMsg('Photo captured. Confirm or type the code below.');
    }
  };

  const handleUploadQrImage = async () => {
    setScanMsg(null);
    const assets = await pickMediaFiles({
      accept: ['image/jpeg', 'image/png', 'image/webp'],
      multiple: false,
      cameraOnly: false,
    });
    if (assets.length === 0) return;

    const decoded = await decodeImageUri(assets[0].uri);
    if (decoded) {
      onChange(decoded);
      setScanMsg(`✓ Decoded from "${assets[0].name}": ${decoded}`);
    } else {
      setScanMsg(
        `Uploaded "${assets[0].name}". Enter or confirm the code manually if auto-decode is unsupported.`
      );
    }
  };

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={styles.label}>
        {label}
      </ThemedText>

      <View
        style={[
          styles.card,
          { backgroundColor: colors.inputBg, borderColor: error ? colors.error : colors.border },
        ]}
      >
        <View style={styles.actionRow}>
          <Pressable
            onPress={handleLiveScanPress}
            style={[styles.scanBtn, { backgroundColor: colors.primary }]}
          >
            <ThemedText style={{ color: '#FFF', fontWeight: '700', fontSize: 13 }}>
              📷 Scan QR / Barcode
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={handleUploadQrImage}
            style={[
              styles.uploadBtn,
              { borderColor: colors.primary, backgroundColor: colors.primarySoft },
            ]}
          >
            <ThemedText style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
              📁 Upload QR Image
            </ThemedText>
          </Pressable>
        </View>

        {allowManualEntry && (
          <TextInput
            value={value || ''}
            onChangeText={onChange}
            maxLength={maxLength}
            placeholder={`Or type code manually (${formats.join(', ')})`}
            placeholderTextColor={colors.textSecondary}
            style={[
              styles.input,
              { color: colors.text, borderColor: colors.border, fontFamily: typography.bodyFont },
            ]}
          />
        )}

        {scanMsg && (
          <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '600' }}>
            {scanMsg}
          </ThemedText>
        )}
      </View>

      {error && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 5 }}>
          {error}
        </ThemedText>
      )}

      {/* LIVE WEBCAM QR / BARCODE SCANNER MODAL */}
      {Platform.OS === 'web' && (
        <Modal
          visible={liveScannerOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setLiveScannerOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.modalHeader}>
                <ThemedText variant="subheading">Scan QR Code or Barcode</ThemedText>
                <Pressable onPress={() => setLiveScannerOpen(false)} style={{ padding: 4 }}>
                  <ThemedText style={{ fontWeight: '700', color: colors.textSecondary }}>✕</ThemedText>
                </Pressable>
              </View>

              <ThemedText variant="caption" style={{ marginBottom: 10 }}>
                Point your camera at the QR code or barcode to scan automatically.
              </ThemedText>

              <View style={[styles.videoFrame, { borderColor: colors.primary }]}>
                {/* @ts-ignore: web video element */}
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  style={{ width: '100%', height: 260, objectFit: 'cover', borderRadius: 8 }}
                />
              </View>

              {cameraError && (
                <ThemedText variant="caption" style={{ color: colors.error, marginTop: 8 }}>
                  {cameraError}
                </ThemedText>
              )}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
                <Pressable
                  onPress={() => {
                    setLiveScannerOpen(false);
                    handleUploadQrImage();
                  }}
                  style={[
                    styles.uploadBtn,
                    { borderColor: colors.primary, backgroundColor: colors.primarySoft },
                  ]}
                >
                  <ThemedText style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                    📁 Upload QR Image Instead
                  </ThemedText>
                </Pressable>

                <Pressable
                  onPress={() => setLiveScannerOpen(false)}
                  style={[
                    styles.closeBtn,
                    { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                  ]}
                >
                  <ThemedText style={{ fontWeight: '600', fontSize: 13 }}>Cancel</ThemedText>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontWeight: '600', marginBottom: 6 },
  card: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 10 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scanBtn: {
    flex: 1,
    minWidth: 170,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  uploadBtn: {
    flex: 1,
    minWidth: 170,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  videoFrame: {
    borderWidth: 2,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  closeBtn: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
});