/**
 * Self-contained, zero-dependency ISO/IEC 18004 QR Code encoder (Byte mode UTF-8, Versions 1..20).
 * Generates deterministic matrix modules and crisp SVG markup 100% client-side (no external requests).
 */

export type QrEccLevel = 'L' | 'M';

export interface QrMatrixResult {
  readonly version: number;
  readonly size: number;
  readonly modules: ReadonlyArray<ReadonlyArray<boolean>>;
}

export interface QrSvgOptions {
  readonly ecc?: QrEccLevel;
  readonly margin?: number;
  readonly darkColor?: string;
  readonly lightColor?: string;
  readonly ariaLabel?: string;
}

const ECC_FORMAT_BITS: Record<QrEccLevel, number> = {
  L: 1, // 01
  M: 0, // 00
};

// ISO/IEC 18004 Table 9 — ECC codewords per block for Versions 1..20
const ECC_CODEWORDS_PER_BLOCK: Record<QrEccLevel, readonly number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26],
};

// ISO/IEC 18004 Table 9 — Total number of error correction blocks for Versions 1..20
const NUM_ERROR_CORRECTION_BLOCKS: Record<QrEccLevel, readonly number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16],
};

export function getNumRawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) {
      result -= 36;
    }
  }
  return result;
}

export function getNumDataCodewords(version: number, ecc: QrEccLevel): number {
  return (
    Math.floor(getNumRawDataModules(version) / 8) -
    (ECC_CODEWORDS_PER_BLOCK[ecc][version] ?? 0) *
      (NUM_ERROR_CORRECTION_BLOCKS[ecc][version] ?? 0)
  );
}

export function computeFormatInfoBits(ecc: QrEccLevel, mask: number): number {
  const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function computeVersionInfoBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  }
  return (version << 12) | rem;
}

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonComputeDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j] ?? 0, root);
      if (j + 1 < degree) {
        result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
      }
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function reedSolomonComputeRemainder(
  data: Uint8Array,
  divisor: Uint8Array,
): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ (result[0] ?? 0);
    result.copyWithin(0, 1);
    result[divisor.length - 1] = 0;
    for (let i = 0; i < divisor.length; i += 1) {
      result[i] = (result[i] ?? 0) ^ gfMultiply(divisor[i] ?? 0, factor);
    }
  }
  return result;
}

export function getAlignmentPatternPositions(version: number): number[] {
  if (version === 1) return [];
  const numAlign = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = Math.ceil((size - 13) / (numAlign - 1) / 2) * 2;
  const result = [6];
  for (let pos = size - 7; result.length < numAlign; pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

function getBit(x: number, i: number): boolean {
  return ((x >>> i) & 1) !== 0;
}

function appendBits(val: number, len: number, bb: number[]): void {
  for (let i = len - 1; i >= 0; i -= 1) {
    bb.push((val >>> i) & 1);
  }
}

function evaluateMaskPenalty(
  modules: boolean[][],
  size: number,
): number {
  let penalty = 0;

  const hasFinderLike = (history: number[]): boolean => {
    const n = history[0] ?? 0;
    if (n <= 0) return false;
    const matchCore =
      history[1] === n &&
      history[2] === 3 * n &&
      history[3] === n &&
      history[4] === n;
    if (!matchCore) return false;
    return (history[5] ?? 0) >= 4 * n || (history[6] ?? 0) >= 4 * n;
  };

  const pushHistory = (run: number, history: number[]) => {
    history.pop();
    history.unshift(run);
  };

  // Horizontal runs + finder-like patterns
  for (let r = 0; r < size; r += 1) {
    let runColor = false;
    let runX = 0;
    const history = [0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < size; c += 1) {
      const cell = modules[r]?.[c] ?? false;
      if (cell === runColor) {
        runX += 1;
        if (runX === 5) penalty += 3;
        else if (runX > 5) penalty += 1;
      } else {
        pushHistory(runX, history);
        if (!runColor && hasFinderLike(history)) penalty += 40;
        runColor = cell;
        runX = 1;
      }
    }
    pushHistory(runX, history);
    if (runColor) {
      pushHistory(0, history);
    }
    if (hasFinderLike(history)) penalty += 40;
  }

  // Vertical runs + finder-like patterns
  for (let c = 0; c < size; c += 1) {
    let runColor = false;
    let runY = 0;
    const history = [0, 0, 0, 0, 0, 0, 0];
    for (let r = 0; r < size; r += 1) {
      const cell = modules[r]?.[c] ?? false;
      if (cell === runColor) {
        runY += 1;
        if (runY === 5) penalty += 3;
        else if (runY > 5) penalty += 1;
      } else {
        pushHistory(runY, history);
        if (!runColor && hasFinderLike(history)) penalty += 40;
        runColor = cell;
        runY = 1;
      }
    }
    pushHistory(runY, history);
    if (runColor) {
      pushHistory(0, history);
    }
    if (hasFinderLike(history)) penalty += 40;
  }

  // 2x2 same-color blocks
  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const color = modules[r]?.[c] ?? false;
      if (
        color === (modules[r]?.[c + 1] ?? false) &&
        color === (modules[r + 1]?.[c] ?? false) &&
        color === (modules[r + 1]?.[c + 1] ?? false)
      ) {
        penalty += 3;
      }
    }
  }

  // Dark/light balance
  let dark = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r]?.[c]) dark += 1;
    }
  }
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  if (k > 0) penalty += k * 10;

  return penalty;
}

function maskPredicate(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return false;
  }
}

export function encodeQrMatrix(
  text: string,
  preferredEcc: QrEccLevel = 'M',
): QrMatrixResult {
  const utf8 = new TextEncoder().encode(text);

  // Pick smallest version 1..20 that fits at preferredEcc, falling back to 'L' if needed
  let ecc: QrEccLevel = preferredEcc;
  let version = 0;

  for (const candidateEcc of preferredEcc === 'M' ? (['M', 'L'] as const) : (['L'] as const)) {
    for (let v = 1; v <= 20; v += 1) {
      const charCountBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + charCountBits + utf8.length * 8;
      const capacityBits = getNumDataCodewords(v, candidateEcc) * 8;
      if (neededBits <= capacityBits) {
        version = v;
        ecc = candidateEcc;
        break;
      }
    }
    if (version > 0) break;
  }

  if (version === 0) {
    throw new Error('QR_DATA_TOO_LONG');
  }

  const dataCapacityBytes = getNumDataCodewords(version, ecc);
  const charCountBits = version <= 9 ? 8 : 16;

  // Build bit stream: Byte mode (0100) + length + payload + terminator + pad bytes
  const bb: number[] = [];
  appendBits(0b0100, 4, bb);
  appendBits(utf8.length, charCountBits, bb);
  for (const b of utf8) {
    appendBits(b, 8, bb);
  }
  appendBits(0, Math.min(4, dataCapacityBytes * 8 - bb.length), bb);
  appendBits(0, (8 - (bb.length % 8)) % 8, bb);

  for (let padByte = 0xec; bb.length < dataCapacityBytes * 8; padByte ^= 0xec ^ 0x11) {
    appendBits(padByte, 8, bb);
  }

  const dataCodewords = new Uint8Array(dataCapacityBytes);
  for (let i = 0; i < bb.length; i += 1) {
    const idx = i >>> 3;
    dataCodewords[idx] = ((dataCodewords[idx] ?? 0) << 1) | (bb[i] ?? 0);
  }

  // Split into blocks, compute Reed-Solomon ECC, and interleave
  const numBlocks = NUM_ERROR_CORRECTION_BLOCKS[ecc][version] ?? 1;
  const blockEccLen = ECC_CODEWORDS_PER_BLOCK[ecc][version] ?? 10;
  const rawCodewords = Math.floor(getNumRawDataModules(version) / 8);
  const numShortBlocks = numBlocks - (rawCodewords % numBlocks);
  const shortBlockLen = Math.floor(rawCodewords / numBlocks);
  const rsDivisor = reedSolomonComputeDivisor(blockEccLen);

  const blocks: Uint8Array[] = [];
  let k = 0;
  for (let i = 0; i < numBlocks; i += 1) {
    const datLen = shortBlockLen - blockEccLen + (i < numShortBlocks ? 0 : 1);
    const dat = dataCodewords.subarray(k, k + datLen);
    k += datLen;
    const eccBytes = reedSolomonComputeRemainder(dat, rsDivisor);
    const fullBlock = new Uint8Array(shortBlockLen + 1);
    fullBlock.set(dat, 0);
    // Store ECC right after shortBlockDataLen slot (or datLen) cleanly:
    // Better: keep data and ecc separate for crystal-clear interleaving
    blocks.push(new Uint8Array([...dat, ...eccBytes]));
  }

  const allCodewords = new Uint8Array(rawCodewords);
  let outIdx = 0;
  const shortDataLen = shortBlockLen - blockEccLen;
  const maxDataLen = numShortBlocks === numBlocks ? shortDataLen : shortDataLen + 1;

  for (let col = 0; col < maxDataLen; col += 1) {
    for (let blk = 0; blk < numBlocks; blk += 1) {
      const blkDataLen = shortDataLen + (blk < numShortBlocks ? 0 : 1);
      if (col < blkDataLen) {
        allCodewords[outIdx] = blocks[blk]?.[col] ?? 0;
        outIdx += 1;
      }
    }
  }
  for (let col = 0; col < blockEccLen; col += 1) {
    for (let blk = 0; blk < numBlocks; blk += 1) {
      const blkDataLen = shortDataLen + (blk < numShortBlocks ? 0 : 1);
      allCodewords[outIdx] = blocks[blk]?.[blkDataLen + col] ?? 0;
      outIdx += 1;
    }
  }

  // Construct grid and draw function patterns
  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setFunctionModule = (r: number, c: number, isDark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r]![c] = isDark;
    isFunction[r]![c] = true;
  };

  // Timing patterns
  for (let i = 0; i < size; i += 1) {
    setFunctionModule(6, i, i % 2 === 0);
    setFunctionModule(i, 6, i % 2 === 0);
  }

  // 3 Finder patterns + separators (top-left, top-right, bottom-left)
  const drawFinder = (centerR: number, centerC: number) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const rr = centerR + dy;
        const cc = centerC + dx;
        if (rr >= 0 && rr < size && cc >= 0 && cc < size) {
          setFunctionModule(rr, cc, dist !== 2 && dist !== 4);
        }
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // Alignment patterns
  const alignPos = getAlignmentPatternPositions(version);
  for (let i = 0; i < alignPos.length; i += 1) {
    for (let j = 0; j < alignPos.length; j += 1) {
      const isCorner =
        (i === 0 && j === 0) ||
        (i === 0 && j === alignPos.length - 1) ||
        (i === alignPos.length - 1 && j === 0);
      if (isCorner) continue;
      const cr = alignPos[i]!;
      const cc = alignPos[j]!;
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFunctionModule(
            cr + dy,
            cc + dx,
            Math.max(Math.abs(dx), Math.abs(dy)) !== 1,
          );
        }
      }
    }
  }

  const drawFormatBits = (mask: number) => {
    const bits = computeFormatInfoBits(ecc, mask);
    // Copy 1 around top-left finder
    for (let i = 0; i <= 5; i += 1) setFunctionModule(i, 8, getBit(bits, i));
    setFunctionModule(7, 8, getBit(bits, 6));
    setFunctionModule(8, 8, getBit(bits, 7));
    setFunctionModule(8, 7, getBit(bits, 8));
    for (let i = 9; i < 15; i += 1) {
      setFunctionModule(8, 14 - i, getBit(bits, i));
    }
    // Copy 2 along top-right & bottom-left
    for (let i = 0; i < 8; i += 1) {
      setFunctionModule(8, size - 1 - i, getBit(bits, i));
    }
    for (let i = 8; i < 15; i += 1) {
      setFunctionModule(size - 15 + i, 8, getBit(bits, i));
    }
    // Fixed dark module
    setFunctionModule(size - 8, 8, true);
  };

  // Reserve format module positions before placing data bits
  drawFormatBits(0);

  // Version info blocks (Version >= 7)
  if (version >= 7) {
    const vBits = computeVersionInfoBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = getBit(vBits, i);
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunctionModule(a, b, bit);
      setFunctionModule(b, a, bit);
    }
  }

  // Zigzag data codeword placement
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunction[r]?.[c] && bitIdx < allCodewords.length * 8) {
          const byteVal = allCodewords[bitIdx >>> 3] ?? 0;
          modules[r]![c] = getBit(byteVal, 7 - (bitIdx & 7));
          bitIdx += 1;
        }
      }
    }
  }

  // Choose optimal mask 0..7
  let bestMask = 0;
  let minPenalty = Number.POSITIVE_INFINITY;

  for (let m = 0; m < 8; m += 1) {
    // Apply mask m
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunction[r]?.[c] && maskPredicate(m, r, c)) {
          modules[r]![c] = !modules[r]![c];
        }
      }
    }
    drawFormatBits(m);
    const penalty = evaluateMaskPenalty(modules, size);
    if (penalty < minPenalty) {
      minPenalty = penalty;
      bestMask = m;
    }
    // Revert mask m
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!isFunction[r]?.[c] && maskPredicate(m, r, c)) {
          modules[r]![c] = !modules[r]![c];
        }
      }
    }
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFunction[r]?.[c] && maskPredicate(bestMask, r, c)) {
        modules[r]![c] = !modules[r]![c];
      }
    }
  }
  drawFormatBits(bestMask);

  return {
    version,
    size,
    modules,
  };
}

function escapeXmlAttr(val: string): string {
  return val
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function generateQrCodeSvg(
  text: string,
  options: QrSvgOptions = {},
): string {
  const margin = Math.max(2, options.margin ?? 4);
  const darkColor = options.darkColor ?? '#111827';
  const lightColor = options.lightColor ?? '#ffffff';
  const qr = encodeQrMatrix(text, options.ecc ?? 'M');
  const viewSize = qr.size + margin * 2;

  const parts: string[] = [];
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r]?.[c]) {
        parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }

  const ariaAttrs = options.ariaLabel
    ? ` role="img" aria-label="${escapeXmlAttr(options.ariaLabel)}"`
    : ' aria-hidden="true"';

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"${ariaAttrs}>`,
    `<rect width="100%" height="100%" fill="${escapeXmlAttr(lightColor)}"/>`,
    `<path d="${parts.join('')}" fill="${escapeXmlAttr(darkColor)}"/>`,
    '</svg>',
  ].join('');
}
