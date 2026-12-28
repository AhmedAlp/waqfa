// The sound of the microphone in small pieces, 25 a second, so that little time is lost.
registerProcessor('mic', class extends AudioWorkletProcessor {
  constructor() { super(); this.box = new Float32Array(sampleRate / 25); this.at = 0; }
  process([[x]]) {
    if (!x) return true; for (let i = 0; i < x.length;) { const n = Math.min(x.length - i, this.box.length - this.at); this.box.set(x.subarray(i, i + n), this.at); i += n; this.at += n; if (this.at === this.box.length) { this.port.postMessage(this.box.slice()); this.at = 0; } }
    return true;
  }
});
