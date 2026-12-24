/**
 * CropModal.js
 * Interactive Post-Capture Crop & Rotate Screen for Expo Go
 *
 * Allows the user to:
 *  - Drag the crop box or any of the 4 corner handles (TL, TR, BL, BR)
 *  - Rotate 90° clockwise to align Braille lines horizontally
 *  - Reset to full frame or crop tightly around 1–5 Braille lines
 *  - Apply exact pixel crop via expo-image-manipulator
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import * as Haptics from 'expo-haptics';

const MIN_CROP_SIZE = 70;
const SCREEN_W = Dimensions.get('window').width;
const STAGE_W = SCREEN_W - 24;
const STAGE_H = Math.min(460, Dimensions.get('window').height * 0.58);

export default function CropModal({ visible, imageUri, onCancel, onCropComplete }) {
  const [workingUri, setWorkingUri] = useState(imageUri);
  const [imgSize, setImgSize] = useState({ width: 0, height: 0 });
  const [displayBox, setDisplayBox] = useState({ x: 0, y: 0, w: STAGE_W, h: STAGE_H });
  const [crop, setCrop] = useState({ x: 20, y: 40, w: STAGE_W - 40, h: STAGE_H - 80 });
  const [busy, setBusy] = useState(false);

  const cropRef = useRef(crop);
  cropRef.current = crop;
  const displayRef = useRef(displayBox);
  displayRef.current = displayBox;

  useEffect(() => {
    if (!visible || !imageUri) return;
    setWorkingUri(imageUri);
    Image.getSize(
      imageUri,
      (w, h) => {
        setImgSize({ width: w, height: h });
        const scale = Math.min(STAGE_W / w, STAGE_H / h);
        const dw = w * scale;
        const dh = h * scale;
        const dx = (STAGE_W - dw) / 2;
        const dy = (STAGE_H - dh) / 2;
        setDisplayBox({ x: dx, y: dy, w: dw, h: dh });
        setCrop({
          x: dx + dw * 0.08,
          y: dy + dh * 0.15,
          w: dw * 0.84,
          h: dh * 0.70,
        });
      },
      () => {}
    );
    // Cleanup PanResponder subscriptions when component unmounts or image changes
    return () => {
      if (movePan.current) movePan.current.remove();
      if (tlPan.current) tlPan.current.remove();
      if (trPan.current) trPan.current.remove();
      if (blPan.current) blPan.current.remove();
      if (brPan.current) brPan.current.remove();
    };
  }, [visible, imageUri]);

  const clampCrop = (next) => {
    const db = displayRef.current;
    const x = Math.max(db.x, Math.min(next.x, db.x + db.w - MIN_CROP_SIZE));
    const y = Math.max(db.y, Math.min(next.y, db.y + db.h - MIN_CROP_SIZE));
    const w = Math.max(MIN_CROP_SIZE, Math.min(next.w, db.x + db.w - x));
    const h = Math.max(MIN_CROP_SIZE, Math.min(next.h, db.y + db.h - y));
    return { x, y, w, h };
  };

  // Convert display-space crop coordinates to actual image pixel coordinates
  const getImageCropCoords = () => {
    const db = displayBox;
    if (!imgSize.width || !imgSize.height || !db.w || !db.h) return null;
    const scaleX = imgSize.width / db.w;
    const scaleY = imgSize.height / db.h;
    const originX = Math.max(0, Math.round((crop.x - db.x) * scaleX));
    const originY = Math.max(0, Math.round((crop.y - db.y) * scaleY));
    const cropW = Math.min(imgSize.width - originX, Math.max(MIN_CROP_SIZE, Math.round(crop.w * scaleX)));
    const cropH = Math.min(imgSize.height - originY, Math.max(MIN_CROP_SIZE, Math.round(crop.h * scaleY)));
    return { originX, originY, cropW, cropH };
  };

  // Drag entire crop rectangle
  const startCropRef = useRef(crop);
  const movePan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        startCropRef.current = cropRef.current;
      },
      onPanResponderMove: (_, g) => {
        const db = displayRef.current;
        const s = startCropRef.current;
        const nx = Math.max(db.x, Math.min(s.x + g.dx, db.x + db.w - s.w));
        const ny = Math.max(db.y, Math.min(s.y + g.dy, db.y + db.h - s.h));
        setCrop({ x: nx, y: ny, w: s.w, h: s.h });
      },
    })
  ).current;

  const makeCornerResponder = (corner) => {
    let start = cropRef.current;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        start = cropRef.current;
      },
      onPanResponderMove: (_, g) => {
        const db = displayRef.current;
        let { x, y, w, h } = start;
        if (corner.includes('l')) {
          const newX = Math.max(db.x, Math.min(x + g.dx, x + w - MIN_CROP_SIZE));
          w = w + (x - newX);
          x = newX;
        }
        if (corner.includes('r')) {
          w = Math.max(MIN_CROP_SIZE, Math.min(w + g.dx, db.x + db.w - x));
        }
        if (corner.includes('t')) {
          const newY = Math.max(db.y, Math.min(y + g.dy, y + h - MIN_CROP_SIZE));
          h = h + (y - newY);
          y = newY;
        }
        if (corner.includes('b')) {
          h = Math.max(MIN_CROP_SIZE, Math.min(h + g.dy, db.y + db.h - y));
        }
        setCrop(clampCrop({ x, y, w, h }));
      },
    });
  };

  const tlPan = useRef(makeCornerResponder('tl')).current;
  const trPan = useRef(makeCornerResponder('tr')).current;
  const blPan = useRef(makeCornerResponder('bl')).current;
  const brPan = useRef(makeCornerResponder('br')).current;

  const handleRotate90 = async () => {
    if (!workingUri || busy) return;
    Haptics.selectionAsync();
    setBusy(true);
    try {
      const res = await ImageManipulator.manipulateAsync(
        workingUri,
        [{ rotate: 90 }],
        { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG }
      );
      setWorkingUri(res.uri);
      setImgSize({ width: res.width, height: res.height });
      const scale = Math.min(STAGE_W / res.width, STAGE_H / res.height);
      const dw = res.width * scale;
      const dh = res.height * scale;
      const dx = (STAGE_W - dw) / 2;
      const dy = (STAGE_H - dh) / 2;
      setDisplayBox({ x: dx, y: dy, w: dw, h: dh });
      setCrop({ x: dx + dw * 0.08, y: dy + dh * 0.15, w: dw * 0.84, h: dh * 0.70 });
    } finally {
      setBusy(false);
    }
  };

  const handleResetFull = () => {
    Haptics.selectionAsync();
    const db = displayRef.current;
    setCrop({ x: db.x, y: db.y, w: db.w, h: db.h });
  };

  const handleConfirmCrop = async () => {
    if (!workingUri || !imgSize.width || busy) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setBusy(true);
    try {
      const cropCoords = getImageCropCoords();
      if (!cropCoords) return;

      const { originX, originY, cropW, cropH } = cropCoords;

      const actions = [{ crop: { originX, originY, width: cropW, height: cropH } }];
      if (cropW > 1200) {
        actions.push({ resize: { width: 1200 } });
      }

      const finalImg = await ImageManipulator.manipulateAsync(workingUri, actions, {
        compress: 0.94,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      onCropComplete(finalImg.uri);
    } finally {
      setBusy(false);
    }
  };
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <View style={styles.root}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={onCancel} style={styles.topBtn}>
            <Text style={styles.topBtnText}>✕ Cancel</Text>
          </TouchableOpacity>
          <Text style={styles.title}>Crop Braille Lines</Text>
          <TouchableOpacity onPress={handleResetFull} style={styles.topBtn}>
            <Text style={styles.topBtnText}>Full</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.hint}>
          Drag corners tightly around the Braille lines for 100% accuracy
        </Text>

        <View style={styles.stage}>
          {workingUri && (
            <Image
              source={{ uri: workingUri }}
              style={{
                position: 'absolute',
                left: displayBox.x,
                top: displayBox.y,
                width: displayBox.w,
                height: displayBox.h,
              }}
              resizeMode="stretch"
            />
          )}

          {/* Draggable Crop Box */}
          <View
            {...movePan.panHandlers}
            style={[
              styles.cropBox,
              { left: crop.x, top: crop.y, width: crop.w, height: crop.h },
            ]}
          >
            {/* Rule-of-thirds horizontal guide lines for Braille alignment */}
            <View style={[styles.guideLine, { top: '33%' }]} />
            <View style={[styles.guideLine, { top: '66%' }]} />
          </View>

          {/* 4 Corner Drag Handles */}
          <View
            {...tlPan.panHandlers}
            style={[styles.handle, { left: crop.x - 14, top: crop.y - 14 }]}
          />
          <View
            {...trPan.panHandlers}
            style={[styles.handle, { left: crop.x + crop.w - 14, top: crop.y - 14 }]}
          />
          <View
            {...blPan.panHandlers}
            style={[styles.handle, { left: crop.x - 14, top: crop.y + crop.h - 14 }]}
          />
          <View
            {...brPan.panHandlers}
            style={[styles.handle, { left: crop.x + crop.w - 14, top: crop.y + crop.h - 14 }]}
          />
        </View>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.rotateBtn} onPress={handleRotate90} disabled={busy}>
            <Text style={styles.rotateText}>↻ Rotate 90°</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmCrop} disabled={busy}>
            {busy ? (
              <ActivityIndicator color="#082F49" />
            ) : (
              <Text style={styles.confirmText}>✂ Crop & Scan Braille</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#020617',
    paddingTop: 42,
    paddingHorizontal: 12,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topBtn: {
    backgroundColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  topBtnText: {
    color: '#E2E8F0',
    fontWeight: '700',
    fontSize: 13,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 17,
    fontWeight: '800',
  },
  hint: {
    color: '#94A3B8',
    fontSize: 12,
    textAlign: 'center',
    marginVertical: 8,
  },
  stage: {
    width: STAGE_W,
    height: STAGE_H,
    backgroundColor: '#0B132B',
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cropBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  guideLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(56, 189, 248, 0.25)',
  },
  handle: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#38BDF8',
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  rotateBtn: {
    flex: 1,
    backgroundColor: '#1E293B',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  rotateText: {
    color: '#F8FAFC',
    fontWeight: '700',
    fontSize: 14,
  },
  confirmBtn: {
    flex: 2,
    backgroundColor: '#10B981',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  confirmText: {
    color: '#022C22',
    fontWeight: '800',
    fontSize: 15,
  },
});
