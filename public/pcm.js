class WindowPCM extends AudioWorkletProcessor {
  samples = new Int16Array(40000);
  n = 0;
  seq = 0;
  process(inputs) {
    const mono = inputs[0]?.[0];
    if (!mono) return true;
    for (let i = 0; i < mono.length; i++) {
      this.samples[this.n++] = Math.max(
        -32768,
        Math.min(32767, Math.round(mono[i] * 32768)),
      );
      if (this.n === 40000) {
        const pcm = this.samples.slice();
        this.port.postMessage(
          {
            pcm,
            seq: this.seq++,
            end: (currentTime + (i + 1) / sampleRate) * 1000,
          },
          [pcm.buffer],
        );
        this.samples.copyWithin(0, 20000);
        this.n = 20000;
      }
    }
    return true;
  }
}
registerProcessor("oratio-pcm", WindowPCM);
