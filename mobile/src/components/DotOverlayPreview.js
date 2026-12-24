/**
 * DotOverlayPreview.js
 * Displays the scanned Braille image with visual dot & 2x3 cell bounding-box overlays
 * so the user can visually confirm that every dot was detected properly.
 */

import React, { useState } from 'react';
import { View, Image, Text, StyleSheet } from 'react-native';

export default function DotOverlayPreview({ imageUri, vision, grid }) {
  const [boxSize, setBoxSize] = useState({ width: 0, height: 0 });

  if (!imageUri || !vision) return null;

  const scaleX = boxSize.width && vision.width ? boxSize.width / vision.width : 0;
  const scaleY = boxSize.height && vision.height ? boxSize.height / vision.height : 0;
  const aspectRatio = vision.width && vision.height ? vision.width / vision.height : 1.6;

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Detected Dots & Cell Grid</Text>
        <Text style={styles.meta}>
          {vision.dotCount} dots · {grid?.nonSpaceCellCount || 0} cells · {vision.polarity}
        </Text>
      </View>

      <View
        style={[styles.canvas, { aspectRatio: Math.max(1.1, Math.min(2.6, aspectRatio)) }]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          setBoxSize({ width, height });
        }}
      >
        <Image source={{ uri: imageUri }} style={styles.image} resizeMode="stretch" />

        {/* Cell bounding boxes */}
        {scaleX > 0 &&
          (grid?.cells || [])
            .filter((c) => !c.isSpace && c.bbox)
            .map((cell, idx) => (
              <View
                key={`cell-${idx}`}
                style={[
                  styles.cellBox,
                  {
                    left: cell.bbox.x * scaleX,
                    top: cell.bbox.y * scaleY,
                    width: Math.max(8, cell.bbox.width * scaleX),
                    height: Math.max(12, cell.bbox.height * scaleY),
                  },
                ]}
              />
            ))}

        {/* Detected dot markers */}
        {scaleX > 0 &&
          (vision.dots || []).slice(0, 400).map((dot, idx) => {
            const x = (dot.rawX !== undefined ? dot.rawX : dot.x) * scaleX;
            const y = (dot.rawY !== undefined ? dot.rawY : dot.y) * scaleY;
            const d = Math.max(5, Math.min(12, (dot.radius || 3) * 2 * scaleX));
            return (
              <View
                key={`dot-${idx}`}
                style={[
                  styles.dotCircle,
                  {
                    left: x - d / 2,
                    top: y - d / 2,
                    width: d,
                    height: d,
                    borderRadius: d / 2,
                  },
                ]}
              />
            );
          })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#131C31',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#243354',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '700',
  },
  meta: {
    color: '#94A3B8',
    fontSize: 11,
  },
  canvas: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#000',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  cellBox: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.7)',
    borderRadius: 2,
  },
  dotCircle: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: '#22C55E',
    backgroundColor: 'rgba(34, 197, 94, 0.35)',
  },
});
