/**
 * brailleDecoder.js
 * Precision 2x3 Braille Cell Grid Reconstruction from Detected Dot Centroids
 *
 * Uses scale-invariant nearest-neighbor dot pitch estimation (ISO 17049 / Marburg Medium ratios):
 *   - Intra-cell horizontal & vertical dot pitch = d (pitchX ≈ pitchY ≈ d)
 *   - Inter-cell horizontal gap ≈ 1.4 * d (cell-to-cell pitch ≈ 2.4 * d)
 *   - Word space gap ≥ 2.75 * d from previous cell right edge
 *   - Line-to-line vertical pitch ≈ 4.0 * d
 */

const { maskToUnicode, maskToDots, MASK_SPACE } = require('./brailleTables');

function median(arr) {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Estimate fundamental intra-cell dot pitch (d) from nearest-neighbor distances.
 * Strictly separates intra-cell pitch (1.0 * d) from inter-cell horizontal gap (~1.4 * d).
 */
function estimateDotPitch(dots) {
  if (dots.length < 2) {
    const r = dots[0] ? dots[0].radius : 5;
    const p = Math.max(8, r * 3.5);
    return { pitch: p, pitchX: p, pitchY: p };
  }

  const nnHoriz = [];
  const nnVert = [];
  const nnAll = [];

  for (let i = 0; i < dots.length; i++) {
    let bestD = Infinity;
    let bestDx = 0;
    let bestDy = 0;
    for (let j = 0; j < dots.length; j++) {
      if (i === j) continue;
      const dx = Math.abs(dots[j].x - dots[i].x);
      const dy = Math.abs(dots[j].y - dots[i].y);
      const dist = Math.hypot(dx, dy);
      if (dist < bestD && dist > 2) {
        bestD = dist;
        bestDx = dx;
        bestDy = dy;
      }
    }
    if (bestD < Infinity) {
      nnAll.push(bestD);
      if (bestDy < bestD * 0.3) nnHoriz.push(bestDx);
      if (bestDx < bestD * 0.3) nnVert.push(bestDy);
    }
  }

  // Lower cluster of nearest-neighbor distances corresponds strictly to 1*d intra-cell pitch
  const sortedAll = [...nnAll].sort((a, b) => a - b);
  const q20 = sortedAll[Math.floor(sortedAll.length * 0.20)] || sortedAll[0];
  const baseCluster = sortedAll.filter((v) => v <= q20 * 1.22);
  const pitch = Math.max(6, median(baseCluster.length >= 2 ? baseCluster : sortedAll));

  // Strictly exclude inter-cell gaps (~1.35..1.5 * pitch) when refining pitchX and pitchY
  const intraHoriz = nnHoriz.filter((v) => v >= pitch * 0.78 && v <= pitch * 1.20);
  const intraVert = nnVert.filter((v) => v >= pitch * 0.78 && v <= pitch * 1.20);

  const pitchX = intraHoriz.length >= 2 ? median(intraHoriz) : pitch;
  const pitchY = intraVert.length >= 2 ? median(intraVert) : pitch;

  return {
    pitch,
    pitchX: Math.max(pitch * 0.85, Math.min(pitch * 1.15, pitchX)),
    pitchY: Math.max(pitch * 0.85, Math.min(pitch * 1.15, pitchY)),
  };
}

/**
 * Group dot centroids into horizontal Braille text lines.
 */
function segmentIntoLines(dots, pitchY) {
  if (!dots.length) return [];
  const sorted = [...dots].sort((a, b) => a.y - b.y);
  const lines = [];
  let currentLine = [sorted[0]];
  let lineTopY = sorted[0].y;

  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i];
    const prevY = sorted[i - 1].y;
    const gapFromPrev = d.y - prevY;
    const spanFromTop = d.y - lineTopY;

    if (gapFromPrev > pitchY * 1.45 || spanFromTop > pitchY * 2.65) {
      lines.push(currentLine);
      currentLine = [d];
      lineTopY = d.y;
    } else {
      currentLine.push(d);
    }
  }
  if (currentLine.length) lines.push(currentLine);
  return lines;
}

/**
 * Calibrate the 3 row Y-coordinates (row 0 = dots 1/4, row 1 = dots 2/5, row 2 = dots 3/6).
 */
function calibrateLineRows(lineDots, pitchY) {
  const ys = lineDots.map((d) => d.y).sort((a, b) => a - b);
  const clusters = [];
  let cur = [ys[0]];

  for (let i = 1; i < ys.length; i++) {
    if (ys[i] - ys[i - 1] <= pitchY * 0.45) {
      cur.push(ys[i]);
    } else {
      clusters.push(median(cur));
      cur = [ys[i]];
    }
  }
  clusters.push(median(cur));

  if (clusters.length === 3) {
    return clusters;
  }
  if (clusters.length === 2) {
    const diff = clusters[1] - clusters[0];
    if (diff > pitchY * 1.55) {
      return [clusters[0], (clusters[0] + clusters[1]) / 2, clusters[1]];
    }
    return [clusters[0], clusters[1], clusters[1] + pitchY];
  }
  return [clusters[0], clusters[0] + pitchY, clusters[0] + 2 * pitchY];
}

/**
 * Reconstruct 2x3 Braille cells for a single horizontal line using calibrated X-column lattice fitting.
 */
function reconstructLineCells(lineDots, pitchX, pitchY) {
  const rowYs = calibrateLineRows(lineDots, pitchY);

  // 1. Cluster dots into vertical dot-columns along X
  const sortedX = [...lineDots].sort((a, b) => a.x - b.x);
  const cols = [];
  let curCol = [sortedX[0]];

  for (let i = 1; i < sortedX.length; i++) {
    const colMeanX = curCol.reduce((s, d) => s + d.x, 0) / curCol.length;
    if (sortedX[i].x - colMeanX <= pitchX * 0.45) {
      curCol.push(sortedX[i]);
    } else {
      cols.push({
        x: curCol.reduce((s, d) => s + d.x, 0) / curCol.length,
        dots: curCol,
      });
      curCol = [sortedX[i]];
    }
  }
  cols.push({
    x: curCol.reduce((s, d) => s + d.x, 0) / curCol.length,
    dots: curCol,
  });

  // 2. Pair columns into 2x3 cells with lattice alignment
  const expectedCellPitch = pitchX * 2.4;
  const intraMax = pitchX * 1.24; // strictly below inter-cell gap (~1.4 * pitchX)

  const cells = [];
  let i = 0;
  let prevCellRightX = null;
  let cellPitchEstimate = expectedCellPitch;

  while (i < cols.length) {
    const colA = cols[i];
    const colB = i + 1 < cols.length ? cols[i + 1] : null;
    const gapAB = colB ? colB.x - colA.x : Infinity;

    // Determine whether colA+colB form a 2-column cell, or colA is a single-column cell
    let leftCol = null;
    let rightCol = null;
    let stepCols = 1;

    if (colB && gapAB <= intraMax) {
      leftCol = colA;
      rightCol = colB;
      stepCols = 2;
    } else {
      let isRightOnly = false;
      const lastNonSpace = [...cells].reverse().find((c) => !c.isSpace);
      if (lastNonSpace && lastNonSpace.leftX !== undefined) {
        // Compute residual phase relative to the cell lattice
        const delta = colA.x - lastNonSpace.leftX;
        const nearestCells = Math.max(1, Math.round((delta - pitchX * 0.5) / cellPitchEstimate));
        const expectedLeftX = lastNonSpace.leftX + nearestCells * cellPitchEstimate;
        const expectedRightX = expectedLeftX + pitchX;
        if (Math.abs(colA.x - expectedRightX) < Math.abs(colA.x - expectedLeftX)) {
          isRightOnly = true;
        }
      } else if (colB && gapAB > intraMax && gapAB < pitchX * 1.85) {
        // Lookahead for leading right-only cell (e.g. English capital sign ⠠ or Bharati halant ⠈)
        const colC = i + 2 < cols.length ? cols[i + 2] : null;
        if (colC && colC.x - colB.x <= intraMax) {
          isRightOnly = true;
        }
      }

      if (isRightOnly) {
        rightCol = colA;
      } else {
        leftCol = colA;
      }
      stepCols = 1;
    }

    const leftX = leftCol ? leftCol.x : rightCol.x - pitchX;
    const rightX = rightCol ? rightCol.x : leftCol.x + pitchX;

    // Insert space cell if horizontal gap from previous cell indicates a word space
    if (prevCellRightX !== null) {
      const gapFromPrev = leftX - prevCellRightX;
      // Normal inter-cell gap is ~1.4 * pitchX; word space adds one full cellPitch (~3.8 * pitchX)
      if (gapFromPrev > pitchX * 2.55) {
        const numSpaces = Math.max(1, Math.round((gapFromPrev - pitchX * 1.4) / cellPitchEstimate));
        for (let s = 0; s < Math.min(numSpaces, 2); s++) {
          cells.push({
            mask: MASK_SPACE,
            unicode: maskToUnicode(MASK_SPACE),
            dots: [],
            isSpace: true,
            bbox: null,
            confidence: 1.0,
          });
        }
      }
    }

    let mask = 0;
    const cellDots = [];
    let residualSum = 0;

    const assignColumnDots = (colObj, isRight) => {
      if (!colObj) return;
      for (const d of colObj.dots) {
        let bestRow = 0;
        let bestDist = Infinity;
        for (let r = 0; r < 3; r++) {
          const dist = Math.abs(d.y - rowYs[r]);
          if (dist < bestDist) {
            bestDist = dist;
            bestRow = r;
          }
        }
        const dotNumber = isRight ? bestRow + 4 : bestRow + 1;
        mask |= 1 << (dotNumber - 1);
        residualSum += bestDist / pitchY;
        cellDots.push({ ...d, dotNumber });
      }
    };

    assignColumnDots(leftCol, false);
    assignColumnDots(rightCol, true);

    prevCellRightX = rightX;

    // Refine cellPitchEstimate from consecutive adjacent non-space cells
    const prevNonSpace = [...cells].reverse().find((c) => !c.isSpace);
    if (prevNonSpace && !cells[cells.length - 1]?.isSpace) {
      const observedStep = leftX - prevNonSpace.leftX;
      if (observedStep >= pitchX * 2.0 && observedStep <= pitchX * 2.9) {
        cellPitchEstimate = cellPitchEstimate * 0.65 + observedStep * 0.35;
      }
    }

    const avgResidual = cellDots.length ? residualSum / cellDots.length : 0;
    const confidence = Math.max(0.5, Math.min(1.0, 1.0 - avgResidual * 0.8));

    cells.push({
      mask,
      unicode: maskToUnicode(mask),
      dotNumbers: maskToDots(mask),
      dots: cellDots,
      isSpace: false,
      leftX,
      rightX,
      bbox: {
        x: leftX - pitchX * 0.45,
        y: rowYs[0] - pitchY * 0.45,
        width: pitchX * 1.9,
        height: pitchY * 2.9,
      },
      confidence: Number(confidence.toFixed(3)),
    });

    i += stepCols;
  }

  return { rowYs, cells };
}

/**
 * Full grid reconstruction from detected dots.
 */
function reconstructBrailleGrid(dots) {
  if (!dots || dots.length === 0) {
    return {
      lines: [],
      cells: [],
      nonSpaceCellCount: 0,
      masks: [],
      brailleUnicode: '',
      gridQuality: 0,
      pitch: { pitch: 0, pitchX: 0, pitchY: 0 },
    };
  }

  const pitch = estimateDotPitch(dots);
  const rawLines = segmentIntoLines(dots, pitch.pitchY);

  const lines = [];
  const allCells = [];
  const masks = [];
  const unicodeLines = [];

  for (let lIdx = 0; lIdx < rawLines.length; lIdx++) {
    const { rowYs, cells } = reconstructLineCells(rawLines[lIdx], pitch.pitchX, pitch.pitchY);
    lines.push({ lineIndex: lIdx, rowYs, cells });

    let lineStr = '';
    for (const c of cells) {
      allCells.push(c);
      masks.push(c.mask);
      lineStr += c.isSpace ? ' ' : c.unicode;
    }
    unicodeLines.push(lineStr.trim());

    if (lIdx < rawLines.length - 1) {
      masks.push(MASK_SPACE);
    }
  }

  const nonSpaceCells = allCells.filter((c) => !c.isSpace);
  const avgConfidence = nonSpaceCells.length
    ? nonSpaceCells.reduce((s, c) => s + c.confidence, 0) / nonSpaceCells.length
    : 0;

  return {
    lines,
    cells: allCells,
    nonSpaceCellCount: nonSpaceCells.length,
    masks,
    brailleUnicode: unicodeLines.join('\n'),
    gridQuality: Number(avgConfidence.toFixed(3)),
    pitch,
  };
}

module.exports = {
  estimateDotPitch,
  segmentIntoLines,
  reconstructBrailleGrid,
};
