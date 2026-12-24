/**
 * BraillePadModal.js
 * Interactive 6-Dot Tactile Braille Input Pad & Offline Sample Verifier
 * Lets users enter 6-dot cells directly or test real English, Hindi, and Marathi Braille samples offline.
 */

import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  dotsToMask,
  maskToUnicode,
  MASK_SPACE,
  encodeEnglishToBraille,
  encodeBharatiToBraille,
} from '../services/brailleTables';

const QUICK_SAMPLES = [
  { label: 'EN: Good morning', masks: encodeEnglishToBraille('Good morning') },
  { label: 'EN: Take after meal', masks: encodeEnglishToBraille('Take after meal') },
  { label: 'HI: नमस्ते भारत', masks: encodeBharatiToBraille('नमस्ते भारत') },
  { label: 'HI: पीने का पानी', masks: encodeBharatiToBraille('पीने का पानी') },
  { label: 'MR: शुभ सकाळ', masks: encodeBharatiToBraille('शुभ सकाळ') },
  { label: 'MR: कृपया मला मदत करा', masks: encodeBharatiToBraille('कृपया मला मदत करा') },
];

export default function BraillePadModal({ visible, onClose, onSubmitMasks }) {
  const [activeDots, setActiveDots] = useState([]);
  const [masks, setMasks] = useState([]);

  // Ensure state is reset when modal closes
  React.useEffect(() => {
    if (!visible) {
      setActiveDots([]);
      setMasks([]);
    }
  }, [visible]);

  const toggleDot = (dotNum) => {
    Haptics.selectionAsync();
    setActiveDots((prev) =>
      prev.includes(dotNum) ? prev.filter((d) => d !== dotNum) : [...prev, dotNum].sort()
    );
  };

  const addCell = () => {
    if (activeDots.length === 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setMasks((prev) => [...prev, dotsToMask(activeDots)]);
    setActiveDots([]);
  };

  const addSpace = () => {
    Haptics.selectionAsync();
    setMasks((prev) => [...prev, MASK_SPACE]);
  };

  const backspace = () => {
    setMasks((prev) => prev.slice(0, -1));
  };

  const handleDecode = () => {
    if (masks.length === 0) return;
    onSubmitMasks(masks);
    onClose();
  };

  const previewUnicode = masks
    .map((m) => (m === MASK_SPACE ? ' ' : maskToUnicode(m)))
    .join('');

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>6-Dot Braille Pad & Test Samples</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.sectionLabel}>Tap dots (1–6) to build a Braille cell</Text>

            <View style={styles.cellGrid}>
              <View style={styles.col}>
                {[1, 2, 3].map((d) => (
                  <TouchableOpacity
                    key={d}
                    onPress={() => toggleDot(d)}
                    style={[styles.dotBtn, activeDots.includes(d) && styles.dotBtnActive]}
                    accessibilityLabel={`Dot ${d}`}
                  >
                    <Text style={[styles.dotLabel, activeDots.includes(d) && styles.dotLabelActive]}>
                      {d}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.col}>
                {[4, 5, 6].map((d) => (
                  <TouchableOpacity
                    key={d}
                    onPress={() => toggleDot(d)}
                    style={[styles.dotBtn, activeDots.includes(d) && styles.dotBtnActive]}
                    accessibilityLabel={`Dot ${d}`}
                  >
                    <Text style={[styles.dotLabel, activeDots.includes(d) && styles.dotLabelActive]}>
                      {d}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View style={styles.padActions}>
              <TouchableOpacity style={styles.actionBtn} onPress={addCell}>
                <Text style={styles.actionBtnText}>+ Add Cell</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtnSecondary} onPress={addSpace}>
                <Text style={styles.actionBtnText}>Space</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtnSecondary} onPress={backspace}>
                <Text style={styles.actionBtnText}>⌫</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionBtnSecondary} onPress={() => setMasks([])}>
                <Text style={styles.actionBtnText}>Clear</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.previewBox}>
              <Text style={styles.previewText}>
                {previewUnicode || 'Braille cells appear here...'}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.decodeBtn, masks.length === 0 && styles.decodeBtnDisabled]}
              disabled={masks.length === 0}
              onPress={handleDecode}
            >
              <Text style={styles.decodeBtnText}>Verify Language & Translate Offline</Text>
            </TouchableOpacity>

            <Text style={[styles.sectionLabel, { marginTop: 18 }]}>
              Quick Offline Test Samples (English · Hindi · Marathi)
            </Text>
            <View style={styles.sampleWrap}>
              {QUICK_SAMPLES.map((s, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={styles.sampleChip}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    onSubmitMasks(s.masks);
                    onClose();
                  }}
                >
                  <Text style={styles.sampleChipText}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.82)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: '#1E293B',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#1E293B',
    borderRadius: 8,
  },
  closeText: {
    color: '#CBD5E1',
    fontWeight: '600',
  },
  sectionLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  cellGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    marginBottom: 14,
  },
  col: {
    gap: 12,
  },
  dotBtn: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#1E293B',
    borderWidth: 2,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotBtnActive: {
    backgroundColor: '#38BDF8',
    borderColor: '#BAE6FD',
  },
  dotLabel: {
    color: '#94A3B8',
    fontSize: 18,
    fontWeight: '700',
  },
  dotLabelActive: {
    color: '#082F49',
  },
  padActions: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  actionBtn: {
    flex: 2,
    backgroundColor: '#0284C7',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionBtnSecondary: {
    flex: 1,
    backgroundColor: '#1E293B',
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
  },
  actionBtnText: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 13,
  },
  previewBox: {
    backgroundColor: '#020617',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    minHeight: 48,
    justifyContent: 'center',
    marginBottom: 12,
  },
  previewText: {
    color: '#38BDF8',
    fontSize: 22,
    letterSpacing: 2,
  },
  decodeBtn: {
    backgroundColor: '#10B981',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  decodeBtnDisabled: {
    opacity: 0.4,
  },
  decodeBtnText: {
    color: '#022C22',
    fontWeight: '800',
    fontSize: 15,
  },
  sampleWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 16,
  },
  sampleChip: {
    backgroundColor: '#1E293B',
    borderColor: '#334155',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  sampleChipText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
});
