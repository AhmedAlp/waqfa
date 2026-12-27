'use strict';
// The two parts of Node's zlib that src/core/palette.js uses, for a browser. Packing only wraps the bytes: the font goes straight to the screen, so its size does not matter.
const unpack = require('brotli/decompress'), { unzlibSync } = require('fflate');
function brotliCompressSync(data) {
  const out = [], BIG = 65536;
  for (let i = 0; i < data.length; i += BIG) {
    const part = data.subarray(i, i + BIG), first = i === 0 ? 1 : 0; // the very first bit says how large the window is
    const bits = ((((part.length - 1) << 3) | (1 << 19)) << first) >>> 0; out.push(Buffer.from([bits & 255, (bits >> 8) & 255, (bits >> 16) & 255]), part);
  }
  out.push(Buffer.from(data.length ? [3] : [6])); return Buffer.concat(out);
}
module.exports = { brotliDecompressSync: (b) => Buffer.from(unpack(b)), inflateSync: (b) => Buffer.from(unzlibSync(b)), brotliCompressSync, constants: {} };
