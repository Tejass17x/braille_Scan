/**
 * App.js — Braille Lipi Pro (Python OpenCV + Expo Go Offline Scanner)
 *
 * Flow:
 *  1. Capture photo with Camera (or pick from Gallery)
 *  2. Interactive Crop & Rotate screen (CropModal) to isolate Braille lines
 *  3. Scan via local Python OpenCV FastAPI server (best for real-world embossed paper)
 *     or automatically fall back to 100% On-Device Pure-JS engine
 *  4. Verify Braille geometry & auto-detect language (English / Hindi / Marathi)
 *  5. Translate offline to chosen language (English / हिंदी / मराठी) + Offline TTS
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  SafeAreaView,
  Platform,
  TextInput,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import * as Speech from 'expo-speech';
import * as Haptics from 'expo-haptics';
import * as Clipboard from 'expo-clipboard';

import {
  scanCroppedImageSmart,
  reprocessOffline,
  getServerConfig,
  saveServerConfig,
  checkPythonServerHealth,
} from './src/services/apiClient';
import { LANGUAGES } from './src/services/offlineTranslator';
import { loadScanHistory, saveScanToHistory, clearScanHistory } from './src/services/historyStorage';
import DotOverlayPreview from './src/components/DotOverlayPreview';
import BraillePadModal from './src/components/BraillePadModal';
import CropModal from './src/components/CropModal';

const TARGET_LANG_LIST = [LANGUAGES.english, LANGUAGES.hindi, LANGUAGES.marathi];
const SOURCE_HINTS = [
  { id: 'auto', label: 'Auto-Verify' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'हिंदी' },
  { id: 'marathi', label: 'मराठी' },
];

export default function App() {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef(null);

  const [activeTab, setActiveTab] = useState('scan'); // 'scan' | 'history' | 'settings'
  const [targetLang, setTargetLang] = useState('english');
  const [sourceHint, setSourceHint] = useState('auto');
  const [torchOn, setTorchOn] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  // Crop workflow state
  const [pendingCropUri, setPendingCropUri] = useState(null);
  const [cropVisible, setCropVisible] = useState(false);

  const [scannedUri, setScannedUri] = useState(null);
  const [scanResult, setScanResult] = useState(null);
  const [padVisible, setPadVisible] = useState(false);
  const [history, setHistory] = useState([]);

  // Python OpenCV LAN server settings
  const [serverUrl, setServerUrl] = useState('http://192.168.1.10:8000');
  const [engineMode, setEngineMode] = useState('auto');
  const [serverOnline, setServerOnline] = useState(null);
  const [focusPoint, setFocusPoint] = useState({ x: 0.5, y: 0.5 });

  useEffect(() => {
    loadScanHistory().then(setHistory);
    getServerConfig().then(async (cfg) => {
      setServerUrl(cfg.url);
      setEngineMode(cfg.mode);
      if (cfg.mode !== 'device-only') {
        const ok = await checkPythonServerHealth(cfg.url);
        setServerOnline(ok);
      }
    });
  }, []);

  const handleSwitchTargetLang = (newLang) => {
    Haptics.selectionAsync();
    setTargetLang(newLang);
    if (scanResult && scanResult.grid?.masks?.length) {
      const updated = reprocessOffline(scanResult.grid.masks, newLang, sourceHint);
      setScanResult((prev) => ({
        ...prev,
        ...updated,
        targetLanguage: newLang,
      }));
    }
  };

  const handleSwitchSourceHint = (newHint) => {
    Haptics.selectionAsync();
    setSourceHint(newHint);
    if (scanResult && scanResult.grid?.masks?.length) {
      const updated = reprocessOffline(scanResult.grid.masks, targetLang, newHint);
      setScanResult((prev) => ({
        ...prev,
        ...updated,
      }));
    }
  };

  const speakText = (text, langKey) => {
    if (!text) return;
    Speech.stop();
    const locale = LANGUAGES[langKey]?.speechLocale || 'en-IN';
    Speech.speak(text, { language: locale, rate: 0.92 });
  };

  const copyText = async (text) => {
    if (!text) return;
    await Clipboard.setStringAsync(text);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert('Copied', 'Translated text copied to clipboard.');
  };

  const handleCapture = async () => {
    if (!cameraRef.current || isScanning) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.92,
        skipProcessing: false,
      });
      if (photo?.uri) {
        setPendingCropUri(photo.uri);
        setCropVisible(true);
      }
    } catch (err) {
      Alert.alert('Camera Error', err.message || 'Failed to capture photo.');
    }
  };

  const handlePickGallery = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      quality: 1,
    });
    if (!res.canceled && res.assets?.[0]?.uri) {
      setPendingCropUri(res.assets[0].uri);
      setCropVisible(true);
    }
  };

  const handleCropComplete = async (croppedUri) => {
    setCropVisible(false);
    setPendingCropUri(null);
    setIsScanning(true);
    setScanResult(null);
    setScannedUri(croppedUri);

    try {
      const result = await scanCroppedImageSmart(croppedUri, {
        targetLanguage: targetLang,
        sourceLanguageHint: sourceHint,
      });
      setScanResult(result);

      if (result.success) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        const updatedHistory = await saveScanToHistory({
          detectedScript: result.verification.detectedScript,
          detectedLanguage: result.verification.detectedLanguage,
          confidence: result.verification.confidence,
          brailleUnicode: result.grid.brailleUnicode,
          decodedSourceText: result.verification.decodedSourceText,
          translatedText: result.translation.translatedText,
          targetLanguage: targetLang,
          engine: result.engine,
        });
        setHistory(updatedHistory);
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } catch (err) {
      Alert.alert('Scan Error', err.message || 'Could not scan cropped image.');
    } finally {
      setIsScanning(false);
    }
  };

  // Reset crop state when crop modal closes without completing
  const handleCropCancel = () => {
    setCropVisible(false);
    setPendingCropUri(null);
  };

  const handlePadSubmit = async (masks) => {
    const res = reprocessOffline(masks, targetLang, sourceHint);
    setScannedUri(null);
    setScanResult({
      ...res,
      engine: 'on-device-js',
      grid: {
        masks,
        brailleUnicode: res.brailleUnicode,
        nonSpaceCellCount: masks.filter((m) => m !== 0).length,
      },
      vision: null,
    });
    if (res.success) {
      const updatedHistory = await saveScanToHistory({
        detectedScript: res.verification.detectedScript,
        detectedLanguage: res.verification.detectedLanguage,
        confidence: res.verification.confidence,
        brailleUnicode: res.brailleUnicode,
        decodedSourceText: res.verification.decodedSourceText,
        translatedText: res.translation.translatedText,
        targetLanguage: targetLang,
        engine: 'on-device-js',
      });
      setHistory(updatedHistory);
    }
  };

  const renderScannerTab = () => {
    if (isScanning) {
      return (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#38BDF8" />
          <Text style={[styles.permTitle, { marginTop: 14 }]}>Scanning Braille Dots...</Text>
          <Text style={styles.permSub}>
            Running OpenCV / On-Device dot detection, language verification & translation
          </Text>
        </View>
      );
    }

    if (scanResult) {
      const v = scanResult.verification;
      return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
          <View
            style={[
              styles.verifyCard,
              v.isValidBraille ? styles.verifyCardOk : styles.verifyCardErr,
            ]}
          >
            <View style={styles.verifyHeader}>
              <Text style={styles.verifyBadge}>
                {v.isValidBraille ? '✓ BRAILLE VERIFIED' : '✕ BRAILLE NOT VERIFIED'}
              </Text>
              <Text style={styles.confidencePill}>
                {scanResult.engine === 'python-opencv' ? '🐍 Python OpenCV' : '📱 On-Device'}
                {v.isValidBraille ? ` · ${v.confidence}%` : ''}
              </Text>
            </View>
            <Text style={styles.verifyScript}>{v.detectedScript}</Text>
            {(v.verificationReasons || []).map((r, idx) => (
              <Text key={idx} style={styles.verifyReason}>
                • {r}
              </Text>
            ))}
            {v.suggestion && <Text style={styles.verifySuggestion}>{v.suggestion}</Text>}
          </View>

          {scannedUri && scanResult.vision && (
            <DotOverlayPreview
              imageUri={scannedUri}
              vision={scanResult.vision}
              grid={scanResult.grid}
            />
          )}

          {v.isValidBraille && (
            <View style={styles.overrideSection}>
              <Text style={styles.smallLabel}>Source Braille Language:</Text>
              <View style={styles.pillRow}>
                {SOURCE_HINTS.map((h) => (
                  <TouchableOpacity
                    key={h.id}
                    onPress={() => handleSwitchSourceHint(h.id)}
                    style={[styles.miniPill, sourceHint === h.id && styles.miniPillActive]}
                  >
                    <Text
                      style={[
                        styles.miniPillText,
                        sourceHint === h.id && styles.miniPillTextActive,
                      ]}
                    >
                      {h.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {v.isValidBraille && (
            <>
              <View style={styles.resultCard}>
                <Text style={styles.cardLabel}>SCANNED BRAILLE DOTS (UNICODE)</Text>
                <Text style={styles.brailleUnicode}>{scanResult.grid?.brailleUnicode}</Text>
              </View>

              <View style={styles.resultCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.cardLabel}>
                    VERIFIED SOURCE ({LANGUAGES[v.detectedLanguage]?.nativeLabel})
                  </Text>
                  <TouchableOpacity
                    onPress={() => speakText(v.decodedSourceText, v.detectedLanguage)}
                  >
                    <Text style={styles.linkAction}>🔊 Speak</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.sourceText}>{v.decodedSourceText}</Text>
              </View>

              <View style={[styles.resultCard, styles.translatedCard]}>
                <View style={styles.cardHeaderRow}>
                  <Text style={[styles.cardLabel, { color: '#38BDF8' }]}>
                    TRANSLATED ({LANGUAGES[targetLang]?.nativeLabel}) · OFFLINE
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 14 }}>
                    <TouchableOpacity
                      onPress={() => speakText(scanResult.translation?.translatedText, targetLang)}
                    >
                      <Text style={styles.linkAction}>🔊 Listen</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => copyText(scanResult.translation?.translatedText)}
                    >
                      <Text style={styles.linkAction}>📋 Copy</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.translatedText}>
                  {scanResult.translation?.translatedText}
                </Text>
              </View>
            </>
          )}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            {scannedUri && (
              <TouchableOpacity
                style={[styles.scanAgainBtn, { flex: 1, backgroundColor: '#1E293B' }]}
                onPress={() => {
                  setPendingCropUri(scannedUri);
                  setCropVisible(true);
                }}
              >
                <Text style={[styles.scanAgainText, { color: '#E2E8F0' }]}>✂ Re-Crop</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.scanAgainBtn, { flex: 2 }]}
              onPress={() => {
                Speech.stop();
                setScanResult(null);
                setScannedUri(null);
              }}
            >
              <Text style={styles.scanAgainText}>📷 Scan Another</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      );
    }

    return (
      <View style={styles.cameraContainer}>
        {!permission ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color="#38BDF8" />
          </View>
        ) : !permission.granted ? (
          <View style={styles.centerBox}>
            <Text style={styles.permTitle}>Camera Permission Needed</Text>
            <Text style={styles.permSub}>
              Needed to click Braille photos, crop lines, and scan offline.
            </Text>
            <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
              <Text style={styles.primaryBtnText}>Allow Camera Access</Text>
            </TouchableOpacity>
          </View>
        ) : (
<CameraView
            ref={cameraRef}
            style={styles.camera}
            facing="back"
            enableTorch={torchOn}
            onTouch={({ x, y }) => setFocusPoint({ x, y })}
          >
            {focusPoint && (
              <View
                style={[
                  styles.focusRing,
                  {
                    left: `${focusPoint.x * 100}%`,
                    top: `${focusPoint.y * 100}%`,
                    marginLeft: -30,
                    marginTop: -30,
                  },
                ]}
              >
                <View style={styles.focusCenter} />
              </View>
            )}
            <View style={styles.overlayTop}>
              <Text style={styles.guideHint}>
                Click photo → Crop Braille lines → Instant Verify & Translate
              </Text>
            </View>
            <View style={styles.scanFrame}>
              <View style={[styles.corner, styles.tl]} />
              <View style={[styles.corner, styles.tr]} />
              <View style={[styles.corner, styles.bl]} />
              <View style={[styles.corner, styles.br]} />
            </View>
            <View style={styles.overlayBottom}>
              <View style={styles.controlsRow}>
                <TouchableOpacity
                  style={[styles.sideBtn, torchOn && styles.sideBtnActive]}
                  onPress={() => setTorchOn((v) => !v)}
                >
                  <Text style={styles.sideBtnText}>{torchOn ? '🔦 On' : '🔦 Torch'}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.captureBtn} onPress={handleCapture}>
                  <View style={styles.captureInner} />
                </TouchableOpacity>

                <TouchableOpacity style={styles.sideBtn} onPress={handlePickGallery}>
                  <Text style={styles.sideBtnText}>🖼 Gallery</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.padTriggerBtn} onPress={() => setPadVisible(true)}>
                <Text style={styles.padTriggerText}>⠿ 6-Dot Braille Pad / Test Samples</Text>
              </TouchableOpacity>
            </View>
          </CameraView>
        )}
      </View>
    );
  };

  const renderHistoryTab = () => (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <View style={styles.historyHeader}>
        <Text style={styles.tabHeading}>Offline Scan History ({history.length})</Text>
        {history.length > 0 && (
          <TouchableOpacity
            onPress={async () => {
              await clearScanHistory();
              setHistory([]);
            }}
          >
            <Text style={styles.clearLink}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>
      {history.length === 0 ? (
        <Text style={styles.emptyText}>No scans saved yet. All history stays on your phone.</Text>
      ) : (
        history.map((item) => (
          <View key={item.id} style={styles.historyCard}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.historyScript}>
                {item.detectedScript} ({item.confidence}%)
              </Text>
              <TouchableOpacity
                onPress={() => speakText(item.translatedText, item.targetLanguage)}
              >
                <Text style={styles.linkAction}>🔊 Speak</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.historyBraille}>{item.brailleUnicode}</Text>
            <Text style={styles.historySource}>Source: {item.decodedSourceText}</Text>
            <Text style={styles.historyTranslated}>
              {LANGUAGES[item.targetLanguage]?.nativeLabel}: {item.translatedText}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );

  const renderSettingsTab = () => (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
      <Text style={styles.tabHeading}>Python OpenCV + Offline Engine</Text>
      <Text style={styles.chartSub}>
        Use your laptop Python OpenCV server over local Wi-Fi for best real-world embossed paper accuracy, or run 100% on-device anywhere.
      </Text>

      <View style={styles.resultCard}>
        <Text style={styles.cardLabel}>ENGINE MODE</Text>
        <View style={[styles.pillRow, { marginTop: 8 }]}>
          {[
            { id: 'auto', label: '🐍 Python OpenCV + Fallback' },
            { id: 'device-only', label: '📱 On-Device 100% Offline' },
          ].map((m) => (
            <TouchableOpacity
              key={m.id}
              style={[styles.miniPill, engineMode === m.id && styles.miniPillActive]}
              onPress={async () => {
                setEngineMode(m.id);
                await saveServerConfig(serverUrl, m.id);
              }}
            >
              <Text
                style={[styles.miniPillText, engineMode === m.id && styles.miniPillTextActive]}
              >
                {m.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.resultCard}>
        <Text style={styles.cardLabel}>LOCAL PYTHON SERVER URL (SAME WI-FI)</Text>
        <TextInput
          style={styles.input}
          value={serverUrl}
          onChangeText={setServerUrl}
          placeholder="http://192.168.1.10:8000"
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TouchableOpacity
            style={[styles.primaryBtn, { flex: 1, alignItems: 'center' }]}
            onPress={async () => {
              await saveServerConfig(serverUrl, engineMode);
              const ok = await checkPythonServerHealth(serverUrl);
              setServerOnline(ok);
              Alert.alert(
                ok ? 'Connected!' : 'Server Not Reachable',
                ok
                  ? 'Python OpenCV server is online on your LAN.'
                  : 'Could not reach Python server. App will use On-Device Offline engine automatically.'
              );
            }}
          >
            <Text style={styles.primaryBtnText}>Save & Test Connection</Text>
          </TouchableOpacity>
        </View>
        {serverOnline !== null && (
          <Text style={{ color: serverOnline ? '#6EE7B7' : '#FCA5A5', marginTop: 8, fontSize: 12 }}>
            Status: {serverOnline ? '● Python OpenCV Connected' : '○ Offline (On-Device Fallback Active)'}
          </Text>
        )}
      </View>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />

      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <Text style={styles.brandTitle}>⠿ Braille Lipi Pro</Text>
          <View style={styles.offlineBadge}>
            <Text style={styles.offlineBadgeText}>
              {engineMode !== 'device-only' && serverOnline ? 'PYTHON OPENCV' : '100% OFFLINE'}
            </Text>
          </View>
        </View>

        <View style={styles.langBar}>
          <Text style={styles.langBarLabel}>Translate to:</Text>
          <View style={styles.langPills}>
            {TARGET_LANG_LIST.map((lang) => (
              <TouchableOpacity
                key={lang.id}
                onPress={() => handleSwitchTargetLang(lang.id)}
                style={[styles.langPill, targetLang === lang.id && styles.langPillActive]}
              >
                <Text
                  style={[
                    styles.langPillText,
                    targetLang === lang.id && styles.langPillTextActive,
                  ]}
                >
                  {lang.nativeLabel}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.body}>
        {activeTab === 'scan' && renderScannerTab()}
        {activeTab === 'history' && renderHistoryTab()}
        {activeTab === 'settings' && renderSettingsTab()}
      </View>

      <View style={styles.navBar}>
        {[
          { id: 'scan', label: '📷 Scanner' },
          { id: 'history', label: '🕒 History' },
          { id: 'settings', label: '⚙ Engine' },
        ].map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[styles.navItem, activeTab === t.id && styles.navItemActive]}
            onPress={() => setActiveTab(t.id)}
          >
            <Text style={[styles.navText, activeTab === t.id && styles.navTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <CropModal
        visible={cropVisible}
        imageUri={pendingCropUri}
        onCancel={handleCropCancel}
        onCropComplete={handleCropComplete}
      />

      <BraillePadModal
        visible={padVisible}
        onClose={() => setPadVisible(false)}
        onSubmitMasks={handlePadSubmit}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Focus overlay for tap-to-focus/experience
  focusOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    pointerEvents: 'none',
  },
  focusRing: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: '#38BDF8',
    borderStyle: 'dashed',
    borderRadius: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    minWidth: 60,
    minHeight: 60,
  },
  focusCenter: {
    position: 'absolute',
    width: 20,
    height: 20,
    backgroundColor: '#38BDF8',
    borderRadius: 10,
    marginLeft: -10,
    marginTop: -10,
  },
  root: { flex: 1, backgroundColor: '#0B132B', paddingTop: Platform.OS === 'android' ? 28 : 0 },
  topBar: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#0F172A', borderBottomWidth: 1, borderColor: '#1E293B' },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  brandTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  offlineBadge: { backgroundColor: '#064E3B', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, borderWidth: 1, borderColor: '#10B981' },
  offlineBadgeText: { color: '#6EE7B7', fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  langBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  langBarLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  langPills: { flexDirection: 'row', gap: 6 },
  langPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, backgroundColor: '#1E293B' },
  langPillActive: { backgroundColor: '#38BDF8' },
  langPillText: { color: '#CBD5E1', fontSize: 13, fontWeight: '700' },
  langPillTextActive: { color: '#082F49' },
  body: { flex: 1 },
  cameraContainer: { flex: 1 },
  camera: { flex: 1, justifyContent: 'space-between' },
  overlayTop: { backgroundColor: 'rgba(2, 6, 23, 0.65)', paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' },
  guideHint: { color: '#E2E8F0', fontSize: 12, textAlign: 'center', fontWeight: '600' },
  scanFrame: { marginHorizontal: 22, height: 210, borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.45)', borderRadius: 14, position: 'relative' },
  corner: { position: 'absolute', width: 24, height: 24, borderColor: '#38BDF8' },
  tl: { top: -2, left: -2, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  tr: { top: -2, right: -2, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  bl: { bottom: -2, left: -2, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  br: { bottom: -2, right: -2, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
  overlayBottom: { backgroundColor: 'rgba(2, 6, 23, 0.78)', paddingVertical: 16, paddingHorizontal: 18, alignItems: 'center', gap: 12 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' },
  sideBtn: { backgroundColor: '#1E293B', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12, minWidth: 92, alignItems: 'center' },
  sideBtnActive: { backgroundColor: '#CA8A04' },
  sideBtnText: { color: '#F8FAFC', fontWeight: '700', fontSize: 13 },
  captureBtn: { width: 72, height: 72, borderRadius: 36, borderWidth: 4, borderColor: '#38BDF8', alignItems: 'center', justifyContent: 'center' },
  captureInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#F8FAFC' },
  padTriggerBtn: { backgroundColor: '#1E293B', borderWidth: 1, borderColor: '#334155', paddingVertical: 9, paddingHorizontal: 16, borderRadius: 99 },
  padTriggerText: { color: '#93C5FD', fontSize: 13, fontWeight: '700' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 28 },
  verifyCard: { borderRadius: 14, padding: 14, marginBottom: 14, borderWidth: 1 },
  verifyCardOk: { backgroundColor: '#064E3B', borderColor: '#10B981' },
  verifyCardErr: { backgroundColor: '#450A0A', borderColor: '#EF4444' },
  verifyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  verifyBadge: { color: '#A7F3D0', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  confidencePill: { backgroundColor: 'rgba(0,0,0,0.35)', color: '#F8FAFC', fontSize: 11, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  verifyScript: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginBottom: 6 },
  verifyReason: { color: '#D1FAE5', fontSize: 12, lineHeight: 18 },
  verifySuggestion: { color: '#FECACA', fontSize: 12, marginTop: 6, fontWeight: '600' },
  overrideSection: { marginBottom: 14 },
  smallLabel: { color: '#94A3B8', fontSize: 12, marginBottom: 6, fontWeight: '600' },
  pillRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  miniPill: { backgroundColor: '#1E293B', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
  miniPillActive: { backgroundColor: '#0284C7' },
  miniPillText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600' },
  miniPillTextActive: { color: '#FFFFFF' },
  resultCard: { backgroundColor: '#131C31', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#243354', marginBottom: 12 },
  translatedCard: { borderColor: '#0284C7', backgroundColor: '#0C1F38' },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardLabel: { color: '#94A3B8', fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  linkAction: { color: '#38BDF8', fontSize: 13, fontWeight: '700' },
  brailleUnicode: { color: '#FDE68A', fontSize: 22, letterSpacing: 2, marginTop: 4 },
  sourceText: { color: '#F1F5F9', fontSize: 18, lineHeight: 26, fontWeight: '600' },
  translatedText: { color: '#FFFFFF', fontSize: 22, lineHeight: 32, fontWeight: '800' },
  scanAgainBtn: { backgroundColor: '#38BDF8', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 6 },
  scanAgainText: { color: '#082F49', fontSize: 15, fontWeight: '800' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  permTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  permSub: { color: '#94A3B8', textAlign: 'center', marginBottom: 18 },
  primaryBtn: { backgroundColor: '#38BDF8', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 },
  primaryBtnText: { color: '#082F49', fontWeight: '800' },
  navBar: { flexDirection: 'row', backgroundColor: '#0F172A', borderTopWidth: 1, borderColor: '#1E293B', paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  navItemActive: { borderTopWidth: 2, borderColor: '#38BDF8' },
  navText: { color: '#94A3B8', fontSize: 13, fontWeight: '600' },
  navTextActive: { color: '#38BDF8', fontWeight: '800' },
  tabHeading: { color: '#F8FAFC', fontSize: 18, fontWeight: '800', marginBottom: 8 },
  historyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  clearLink: { color: '#F87171', fontWeight: '700' },
  emptyText: { color: '#94A3B8', marginTop: 20, textAlign: 'center' },
  historyCard: { backgroundColor: '#131C31', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#243354', marginBottom: 10 },
  historyScript: { color: '#6EE7B7', fontSize: 12, fontWeight: '700' },
  historyBraille: { color: '#FDE68A', fontSize: 16, marginVertical: 4 },
  historySource: { color: '#CBD5E1', fontSize: 14 },
  historyTranslated: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 2 },
  chartSub: { color: '#94A3B8', fontSize: 12, marginBottom: 14 },
  input: { backgroundColor: '#020617', color: '#F8FAFC', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#334155', marginTop: 8, fontSize: 14 },
});
