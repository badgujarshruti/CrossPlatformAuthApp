import React, { useRef, useState } from 'react';
import { View, Pressable, Image, PanResponder, Platform, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { pickMediaFiles } from '../utils/mediaPicker';

export interface SignatureDataValue {
  mode: 'drawn' | 'thumb_photo';
  dataUrl: string;
  strokeCount: number;
  signedAt: string;
}

interface StrokePoint {
  x: number;
  y: number;
}

interface FormSignatureFieldProps {
  label: string;
  helpText?: string;
  value: SignatureDataValue | null;
  onChange: (val: SignatureDataValue | null) => void;
  error?: string;
}

export const FormSignatureField: React.FC<FormSignatureFieldProps> = ({
  label,
  helpText,
  value,
  onChange,
  error,
}) => {
  const { colors } = useTheme();
  const [strokes, setStrokes] = useState<StrokePoint[][]>([]);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const canvasRef = useRef<any>(null);
  const drawingRef = useRef(false);
  const webPointCountRef = useRef(0);

  const commitNativeSignature = (allStrokes: StrokePoint[][]) => {
    const totalPoints = allStrokes.reduce((sum, s) => sum + s.length, 0);
    if (totalPoints >= 6) {
      onChangeRef.current({
        mode: 'drawn',
        dataUrl: `native_strokes:${totalPoints}_pts`,
        strokeCount: totalPoints,
        signedAt: new Date().toISOString(),
      });
    }
  };

  // Android / iOS continuous stroke recorder with ScrollView touch lock
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = [...strokesRef.current, [{ x: locationX, y: locationY }]];
        strokesRef.current = next;
        setStrokes(next);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const current = strokesRef.current;
        if (current.length === 0) return;

        const lastStroke = current[current.length - 1];
        const lastPt = lastStroke[lastStroke.length - 1];
        if (lastPt && Math.hypot(locationX - lastPt.x, locationY - lastPt.y) < 1.5) {
          return;
        }

        const updatedLast = [...lastStroke, { x: locationX, y: locationY }];
        const next = [...current.slice(0, -1), updatedLast];
        strokesRef.current = next;
        setStrokes(next);
      },
      onPanResponderRelease: () => {
        commitNativeSignature(strokesRef.current);
      },
      onPanResponderTerminate: () => {
        commitNativeSignature(strokesRef.current);
      },
    })
  ).current;

  const clearSignature = () => {
    strokesRef.current = [];
    webPointCountRef.current = 0;
    setStrokes([]);
    onChange(null);
    if (Platform.OS === 'web' && canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
  };

  const handleThumbPhoto = async (useCamera: boolean) => {
    const picked = await pickMediaFiles({
      accept: ['image/jpeg', 'image/png'],
      mediaType: 'photo',
      multiple: false,
      cameraOnly: useCamera,
    } as any);
    if (picked.length > 0) {
      onChange({
        mode: 'thumb_photo',
        dataUrl: picked[0].uri,
        strokeCount: 20,
        signedAt: new Date().toISOString(),
      });
    }
  };

  const hasDrawnPoints = strokes.some((s) => s.length > 0);

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={styles.label}>
        {label}
      </ThemedText>
      {helpText && (
        <ThemedText variant="caption" style={{ color: colors.textSecondary, marginBottom: 6 }}>
          {helpText}
        </ThemedText>
      )}

      <View
        style={[
          styles.card,
          { backgroundColor: colors.inputBg, borderColor: error ? colors.error : colors.border },
        ]}
      >
        {value?.mode === 'thumb_photo' ? (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Image source={{ uri: value.dataUrl }} style={styles.thumbPreview} />
            <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
              ✓ Thumb Impression Photo Attached
            </ThemedText>
          </View>
        ) : Platform.OS === 'web' ? (
          <canvas
            ref={canvasRef}
            width={420}
            height={150}
            onMouseDown={(e: any) => {
              drawingRef.current = true;
              const rect = e.currentTarget.getBoundingClientRect();
              const ctx = e.currentTarget.getContext('2d');
              if (ctx) {
                ctx.lineWidth = 2.5;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.strokeStyle = colors.text;
                ctx.beginPath();
                ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
              }
            }}
            onMouseMove={(e: any) => {
              if (!drawingRef.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const ctx = e.currentTarget.getContext('2d');
              if (ctx) {
                ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                ctx.stroke();
                webPointCountRef.current += 1;
              }
            }}
            onMouseUp={() => {
              drawingRef.current = false;
              if (canvasRef.current && webPointCountRef.current >= 6) {
                onChange({
                  mode: 'drawn',
                  dataUrl: canvasRef.current.toDataURL('image/png'),
                  strokeCount: webPointCountRef.current,
                  signedAt: new Date().toISOString(),
                });
              }
            }}
            style={{
              width: '100%',
              height: 150,
              borderRadius: 8,
              border: `1px dashed ${colors.border}`,
              backgroundColor: colors.surface,
              cursor: 'crosshair',
              touchAction: 'none',
            }}
          />
        ) : (
          <View
            {...panResponder.panHandlers}
            style={[styles.nativePad, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            {strokes.map((stroke, sIdx) =>
              stroke.map((pt, pIdx) => {
                if (pIdx === 0) {
                  return (
                    <View
                      key={`${sIdx}_dot_${pIdx}`}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        left: pt.x - 1.5,
                        top: pt.y - 1.5,
                        width: 3,
                        height: 3,
                        borderRadius: 1.5,
                        backgroundColor: colors.text,
                      }}
                    />
                  );
                }
                const prev = stroke[pIdx - 1];
                const dx = pt.x - prev.x;
                const dy = pt.y - prev.y;
                const length = Math.hypot(dx, dy);
                const angle = Math.atan2(dy, dx);
                const midX = (prev.x + pt.x) / 2;
                const midY = (prev.y + pt.y) / 2;

                return (
                  <View
                    key={`${sIdx}_seg_${pIdx}`}
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: midX - length / 2,
                      top: midY - 1.5,
                      width: length + 1.5,
                      height: 3,
                      borderRadius: 1.5,
                      backgroundColor: colors.text,
                      transform: [{ rotate: `${angle}rad` }],
                    }}
                  />
                );
              })
            )}

            {!hasDrawnPoints && (
              <ThemedText pointerEvents="none" variant="caption" style={{ color: colors.textSecondary }}>
                Sign inside this box with your finger
              </ThemedText>
            )}
          </View>
        )}

        <View style={styles.btnRow}>
          <Pressable
            onPress={clearSignature}
            style={[styles.actionBtn, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
          >
            <ThemedText variant="caption" style={{ fontWeight: '700' }}>
              Clear
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => handleThumbPhoto(true)}
            style={[styles.actionBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
          >
            <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
              📷 Capture Thumb
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => handleThumbPhoto(false)}
            style={[styles.actionBtn, { borderColor: colors.primary, backgroundColor: colors.surfaceAlt }]}
          >
            <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
              📁 Upload Thumb Impression
            </ThemedText>
          </Pressable>

          {value && (
            <ThemedText variant="caption" style={{ color: '#15803D', fontWeight: '700', marginLeft: 'auto' }}>
              ✓ Signed
            </ThemedText>
          )}
        </View>
      </View>

      {error && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 5 }}>
          {error}
        </ThemedText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontWeight: '600', marginBottom: 6 },
  card: { padding: 12, borderRadius: 10, borderWidth: 1, gap: 10 },
  nativePad: {
    height: 150,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  thumbPreview: { width: 140, height: 100, borderRadius: 8 },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  actionBtn: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 7, borderWidth: 1 },
});