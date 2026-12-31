import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Pressable,
  TextInput,
  Image,
  Platform,
  Linking,
  StyleSheet,
} from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';

export interface GeoPointValue {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  capturedAt: string;
  addressLabel?: string;
}

interface FormGpsFieldProps {
  label: string;
  helpText?: string;
  isMapPin?: boolean;
  minAccuracyM?: number;
  allowManualEntry?: boolean;
  referencePoint?: GeoPointValue | null;
  maxDistanceMeters?: number;
  value: GeoPointValue | null;
  onChange: (val: GeoPointValue | null) => void;
  error?: string;
}

/** Haversine formula returning distance in meters between two lat/lng points */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/** Converts lat/lng + zoom into OpenStreetMap XYZ tile coordinates and pixel offset */
function latLngToTileInfo(lat: number, lng: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const xExact = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const yExact =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;

  const tileX = Math.floor(xExact);
  const tileY = Math.floor(yExact);
  const offsetX = (xExact - tileX) * 256;
  const offsetY = (yExact - tileY) * 256;

  return { tileX, tileY, offsetX, offsetY };
}

/** Parses coordinates from pasted Google Maps URLs or "lat, lng" strings */
function parsePastedLocation(raw: string): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;

  const urlMatch = text.match(/(?:@|[?&](?:q|ll|query)=)(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/);
  if (urlMatch) {
    const lat = Number(urlMatch[1]);
    const lng = Number(urlMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }

  const pairMatch = text.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (pairMatch) {
    const lat = Number(pairMatch[1]);
    const lng = Number(pairMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }

  return null;
}

const GPS_COPY = {
  acquiring: {
    en: 'Acquiring GPS Signal...',
    mr: 'जीपीएस लोकेशन घेत आहे...',
    hin: 'जीपीएस लोकेशन ली जा रही है...',
  },
  dropPin: {
    en: '📍 Pin Current Location on Map',
    mr: '📍 सध्याचे लोकेशन नकाशावर पिन करा',
    hin: '📍 वर्तमान लोकेशन मानचित्र पर पिन करें',
  },
  captureGps: {
    en: '🛰️ Capture GPS Coordinates',
    mr: '🛰️ जीपीएस (GPS) निर्देशांक घ्या',
    hin: '🛰️ जीपीएस (GPS) निर्देशांक लें',
  },
  pastePlaceholder: {
    en: 'Paste Google Maps link or Lat, Lng (e.g. 18.5477, 73.8204)',
    mr: 'Google Maps लिंक किंवा अक्षांश, रेखांश पेस्ट करा (उदा. 18.5477, 73.8204)',
    hin: 'Google Maps लिंक या अक्षांश, देशांतर पेस्ट करें (जैसे 18.5477, 73.8204)',
  },
  applyBtn: {
    en: 'Pin',
    mr: 'पिन करा',
    hin: 'पिन करें',
  },
  openInMaps: {
    en: 'Open in Google Maps ↗',
    mr: 'Google Maps मध्ये पहा ↗',
    hin: 'Google Maps में खोलें ↗',
  },
  clearPin: {
    en: 'Clear',
    mr: 'काढा',
    hin: 'हटाएँ',
  },
  latLabel: {
    en: 'LATITUDE',
    mr: 'अक्षांश (Latitude)',
    hin: 'अक्षांश (Latitude)',
  },
  lngLabel: {
    en: 'LONGITUDE',
    mr: 'रेखांश (Longitude)',
    hin: 'देशांतर (Longitude)',
  },
};

export const FormGpsField: React.FC<FormGpsFieldProps> = ({
  label,
  helpText,
  isMapPin = false,
  minAccuracyM = 50,
  allowManualEntry = false,
  referencePoint,
  maxDistanceMeters,
  value,
  onChange,
  error,
}) => {
  const { colors, typography, bilingualMode } = useTheme();
  const [loading, setLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [pasteInput, setPasteInput] = useState('');
  const [resolvedAddress, setResolvedAddress] = useState<string>('');
  const lastGeocodedKey = useRef<string>('');

  const t = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    if (bilingualMode === 'en+mr') return `${entry.en} /${entry.mr}`;
    if (bilingualMode === 'en+hin') return `${entry.en} /${entry.hin}`;
    return entry.en;
  };

  const tCompact = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    return entry.en;
  };

  const effectiveLimit = Math.max(minAccuracyM, 100);

  useEffect(() => {
    if (!value) {
      setResolvedAddress('');
      lastGeocodedKey.current = '';
      return;
    }
    if (value.addressLabel) {
      setResolvedAddress(value.addressLabel);
      return;
    }

    const coordKey = `${value.latitude.toFixed(5)},${value.longitude.toFixed(5)}`;
    if (lastGeocodedKey.current === coordKey) return;
    lastGeocodedKey.current = coordKey;

    let cancelled = false;
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${value.latitude}&lon=${value.longitude}`,
      { headers: { Accept: 'application/json' } }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setResolvedAddress(data?.display_name || '');
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [value]);

  const captureGps = async () => {
    setGpsError(null);
    setLoading(true);
    try {
      if (Platform.OS === 'android') {
        const { PermissionsAndroid } = require('react-native');
        const results = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
        ]);
        const fineGranted =
          results[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
          PermissionsAndroid.RESULTS.GRANTED;
        const coarseGranted =
          results[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
          PermissionsAndroid.RESULTS.GRANTED;

        if (!fineGranted && !coarseGranted) {
          setGpsError(
            bilingualMode === 'mr'
              ? 'लोकेशन परवानगी नाकारली आहे.'
              : bilingualMode === 'hin'
              ? 'लोकेशन अनुमति अस्वीकृत की गई।'
              : 'Location permission denied.'
          );
          setLoading(false);
          return;
        }
      }

      let geo: any = (globalThis as any).navigator?.geolocation;
      if (Platform.OS !== 'web') {
        try {
          const RNGeolocation = require('@react-native-community/geolocation');
          geo = RNGeolocation?.default || RNGeolocation;
        } catch {
          // Fall back to global navigator.geolocation if available
        }
      }

      if (!geo || typeof geo.getCurrentPosition !== 'function') {
        setGpsError(
          bilingualMode === 'mr'
            ? 'या डिव्हाइसवर जीपीएस (GPS) उपलब्ध नाही. कृपया डिव्हाइसचे लोकेशन चालू करा.'
            : bilingualMode === 'hin'
            ? 'इस डिवाइस पर जीपीएस (GPS) उपलब्ध नहीं है। कृपया डिवाइस की लोकेशन चालू करें।'
            : 'Geolocation unavailable on this device. Please turn on device Location.'
        );
        setLoading(false);
        return;
      }

      const handleSuccess = (pos: any) => {
        const acc = Math.round(pos.coords.accuracy || 0);
        if (!isMapPin && acc > effectiveLimit) {
          setGpsError(
            bilingualMode === 'mr'
              ? `GPS अचूकता ±${acc}m आहे (आवश्यक ≤ ${effectiveLimit}m). मोकळ्या जागेत जाऊन पुन्हा प्रयत्न करा.`
              : bilingualMode === 'hin'
              ? `GPS सटीकता ±${acc}m है (आवश्यक ≤ ${effectiveLimit}m)। बाहर जाकर पुनः प्रयास करें।`
              : `Accuracy is ±${acc}m (required ≤ ${effectiveLimit}m). Move outdoors and try again.`
          );
          setLoading(false);
          return;
        }

        const point: GeoPointValue = {
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: acc,
          capturedAt: new Date().toISOString(),
        };
        onChange(point);
        setPasteInput(`${point.latitude},${point.longitude}`);
        setLoading(false);
      };

      // Step 1: Attempt high-accuracy satellite GPS first; fall back to Wi-Fi/Network location on timeout
      geo.getCurrentPosition(
        handleSuccess,
        (firstErr: any) => {
          geo.getCurrentPosition(
            handleSuccess,
            (fallbackErr: any) => {
              const msg = fallbackErr?.message || firstErr?.message || '';
              if (bilingualMode === 'mr') {
                setGpsError(
                  `लोकेशन मिळू शकले नाही (${msg}). कृपया फोनचे Location (GPS) चालू असल्याची खात्री करा.` ); } else if (bilingualMode === 'hin') { setGpsError( `लोकेशन प्राप्त नहीं हो सकी (${msg})। कृपया फ़ोन की Location (GPS) चालू करें।`
                );
              } else {
                setGpsError(
                  `Could not acquire location (${msg}). Make sure device Location/GPS is turned ON.`
                );
              }
              setLoading(false);
            },
            { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
          );
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
      );
    } catch (e: any) {
      setGpsError(e?.message || 'GPS error.');
      setLoading(false);
    }
  };

  const applyPastedLocation = () => {
    const parsed = parsePastedLocation(pasteInput);
    if (!parsed) {
      setGpsError(
        bilingualMode === 'mr'
          ? 'वैध Google Maps लिंक किंवा अक्षांश, रेखांश (उदा. 18.5477, 73.8204) टाका.'
          : bilingualMode === 'hin'
          ? 'मान्य Google Maps लिंक या अक्षांश, देशांतर (जैसे 18.5477, 73.8204) दर्ज करें।'
          : 'Enter a valid Google Maps URL or Latitude, Longitude (e.g. 18.5477, 73.8204).'
      );
      return;
    }
    setGpsError(null);
    onChange({
      latitude: Number(parsed.lat.toFixed(6)),
      longitude: Number(parsed.lng.toFixed(6)),
      accuracyMeters: 5,
      capturedAt: new Date().toISOString(),
    });
  };

  const openInExternalMaps = () => {
    if (!value) return;
    const url = `https://www.google.com/maps/search/?api=1&query=${value.latitude},${value.longitude}`;
    if (Platform.OS === 'web') {
      (globalThis as any).open?.(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url);
    }
  };

  const distanceFromRef =
    value && referencePoint
      ? calculateDistanceMeters(
          referencePoint.latitude,
          referencePoint.longitude,
          value.latitude,
          value.longitude
        )
      : null;

  const displayError = gpsError || error;

  // Properly zoomed street-level Google Maps embed centered on exact pin coordinates
  const mapEmbedUrl = value
    ? `https://maps.google.com/maps?q=${value.latitude},${value.longitude}&z=16&output=embed`
    : '';

  const renderMapPinCard = () => {
    if (!value || !isMapPin) return null;
    const zoom = 16;
    const { tileX, tileY, offsetX, offsetY } = latLngToTileInfo(
      value.latitude,
      value.longitude,
      zoom
    );

    return (
      <View style={[styles.mapOnlyCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Pressable onPress={openInExternalMaps} style={styles.mapFrame}>
          {Platform.OS === 'web' ? (
            React.createElement('iframe', {
              src: mapEmbedUrl,
              title: `Map Pin ${value.latitude}, ${value.longitude}`, style: { width: '100\%', height: '200px', border: 'none', display: 'block', }, loading: 'lazy', }) ) : ( <View style={styles.tileViewport}> {/* 3x3 Street Map Tile Grid centered on exact GPS coordinate */} <View style={{ width: 768, height: 768, position: 'absolute', left: '50\%', top: '50\%', marginLeft: -(256 + offsetX), marginTop: -(256 + offsetY), flexDirection: 'row', flexWrap: 'wrap', }} > {[-1, 0, 1].map((dy) => [-1, 0, 1].map((dx) => ( <Image key={`${dx}_${dy}`} source={{ uri: `https://tile.openstreetmap.org/${zoom}/${tileX + dx}/${tileY + dy}.png`,
                        headers: { 'User-Agent': 'TaskFlowSurveyApp/1.0' },
                      }}
                      style={{ width: 256, height: 256 }}
                    />
                  ))
                )}
              </View>

              {/* Center Pin Marker */}
              <View pointerEvents="none" style={styles.centerPinOverlay}>
                <View style={styles.pinBubble}>
                  <ThemedText style={{ fontSize: 22 }}>📍</ThemedText>
                </View>
                <View style={styles.pinShadowDot} />
              </View>
            </View>
          )}
        </Pressable>

        {/* Full Address Strip below the map tiles so nothing is cut off */}
        {resolvedAddress ? (
          <View style={[styles.mapFullAddressBox, { borderTopColor: colors.divider, backgroundColor: colors.surfaceAlt }]}>
            <ThemedText
              variant="caption"
              style={{ color: colors.text, fontSize: 12, lineHeight: 17 }}
            >
              📍 {resolvedAddress}
            </ThemedText>
          </View>
        ) : null}

        <View style={[styles.mapBarFooter, { borderTopColor: colors.divider }]}>
          <ThemedText
            variant="caption"
            numberOfLines={1}
            style={{ color: colors.textSecondary, flexShrink: 1, marginRight: 8 }}
          >
            {distanceFromRef !== null && maxDistanceMeters
              ? `${distanceFromRef}m / ${maxDistanceMeters}m`
              : `${value.latitude.toFixed(6)},${value.longitude.toFixed(6)}`}
          </ThemedText>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <Pressable onPress={openInExternalMaps}>
              <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
                {t(GPS_COPY.openInMaps)}
              </ThemedText>
            </Pressable>

            <Pressable
              onPress={() => {
                onChange(null);
                setPasteInput('');
              }}
              style={[styles.clearChip, { borderColor: colors.border }]}
            >
              <ThemedText variant="caption" style={{ color: colors.textSecondary, fontWeight: '600' }}>
                {t(GPS_COPY.clearPin)}
              </ThemedText>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
        {label}
      </ThemedText>
      {helpText && (
        <ThemedText variant="caption" style={{ color: colors.textSecondary, marginBottom: 8 }}>
          {helpText}
        </ThemedText>
      )}

      <View
        style={[
          styles.card,
          Platform.OS === 'web' && ({ width: '100%', boxSizing: 'border-box' } as any),
          { backgroundColor: colors.inputBg, borderColor: displayError ? colors.error : colors.border },
        ]}
      >
        <Pressable
          disabled={loading}
          onPress={captureGps}
          style={[styles.btn, { backgroundColor: colors.primary }]}
        >
          <ThemedText
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={{ color: '#FFF', fontWeight: '700', fontSize: 13.5, textAlign: 'center' }}
          >
            {loading
              ? t(GPS_COPY.acquiring)
              : isMapPin
              ? t(GPS_COPY.dropPin)
              : `${t(GPS_COPY.captureGps)} (≤${effectiveLimit}m)`}
          </ThemedText>
        </Pressable>

        {/* Paste Google Maps link or coordinates (Map Pin / manual entry only) */}
        {(isMapPin || allowManualEntry) && (
          <View style={styles.pasteRow}>
            <TextInput
              value={pasteInput}
              onChangeText={setPasteInput}
              onSubmitEditing={applyPastedLocation}
              placeholder={t(GPS_COPY.pastePlaceholder)}
              placeholderTextColor={colors.textSecondary}
              style={[
                styles.pasteInput,
                Platform.OS === 'web' && ({ boxSizing: 'border-box', outlineStyle: 'none' } as any),
                {
                  color: colors.text,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  fontFamily: typography.bodyFont,
                },
              ]}
            />
            <Pressable
              onPress={applyPastedLocation}
              style={[styles.pinBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
            >
              <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
                {t(GPS_COPY.applyBtn)}
              </ThemedText>
            </Pressable>
          </View>
        )}

        {/* CASE A: GPS FIELD (!isMapPin) -> STRUCTURED TWO-COLUMN LATITUDE & LONGITUDE TILES + FULL ADDRESS */}
        {value && !isMapPin && (
          <View style={[styles.coordsOnlyBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <View style={styles.coordsTopBar}>
              <View style={[styles.accuracyPill, { backgroundColor: colors.primarySoft }]}>
                <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700', fontSize: 11.5 }}>
                  ✓ GPS ±{value.accuracyMeters}m
                </ThemedText>
              </View>

              <Pressable
                onPress={() => {
                  onChange(null);
                  setPasteInput('');
                }}
                style={[styles.clearChip, { borderColor: colors.border, backgroundColor: colors.surface }]}
              >
                <ThemedText variant="caption" style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  {t(GPS_COPY.clearPin)}
                </ThemedText>
              </Pressable>
            </View>

            <View style={styles.latLngGrid}>
              <View style={[styles.coordCell, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600' }}
                >
                  {tCompact(GPS_COPY.latLabel)}
                </ThemedText>
                <ThemedText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={{
                    fontWeight: '700',
                    fontSize: 14.5,
                    color: colors.text,
                    marginTop: 3,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {value.latitude.toFixed(6)}
                </ThemedText>
              </View>

              <View style={[styles.coordCell, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={{ fontSize: 11, color: colors.textSecondary, fontWeight: '600' }}
                >
                  {tCompact(GPS_COPY.lngLabel)}
                </ThemedText>
                <ThemedText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={{
                    fontWeight: '700',
                    fontSize: 14.5,
                    color: colors.text,
                    marginTop: 3,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {value.longitude.toFixed(6)}
                </ThemedText>
              </View>
            </View>

            {resolvedAddress ? (
              <ThemedText
                variant="caption"
                style={{ color: colors.textSecondary, marginTop: 8, lineHeight: 18 }}
              >
                📍 {resolvedAddress}
              </ThemedText>
            ) : null}
          </View>
        )}

        {/* CASE B: MAP PIN FIELD (isMapPin) -> WHATSAPP-STYLE STREET MAP PREVIEW */}
        {renderMapPinCard()}
      </View>

      {displayError && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 6 }}>
          {displayError}
        </ThemedText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  label: { fontWeight: '600', marginBottom: 6, lineHeight: 20 },
  card: { width: '100%', padding: 14, borderRadius: 12, borderWidth: 1, gap: 12 },
  btn: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 8, alignItems: 'center' },
  pasteRow: { flexDirection: 'row', gap: 8, alignItems: 'center', width: '100%' },
  pasteInput: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  pinBtn: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1 },
  coordsOnlyBox: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  coordsTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  accuracyPill: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 6,
  },
  latLngGrid: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  coordCell: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  mapOnlyCard: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mapFrame: {
    width: '100%',
    height: 200,
    overflow: 'hidden',
  },
  tileViewport: {
    width: '100%',
    height: 200,
    overflow: 'hidden',
    backgroundColor: '#E5E7EB',
    position: 'relative',
  },
  centerPinOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pinBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    padding: 4,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  pinShadowDot: {
    width: 8,
    height: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.35)',
    marginTop: 2,
  },
  mapFullAddressBox: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  mapBarFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderTopWidth: 1,
  },
  clearChip: {
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: 6,
    borderWidth: 1,
  },
}); 