// Continuous PCM for Whisper. SER's overlapping windows would repeat words.
class AnswerPCM extends AudioWorkletProcessor {
  buffer = new Int16Array(1024);
  n = 0;
  process(inputs) {
    const mono = inputs[0]?.[0];
    if (mono)
      for (const sample of mono) {
        this.buffer[this.n++] = Math.max(
          -32768,
          Math.min(32767, Math.round(sample * 32768)),
        );
        if (this.n === this.buffer.length) {
          this.port.postMessage(this.buffer);
          this.n = 0;
        }
      }
    return true;
  }
}
registerProcessor("oratio-answer", AnswerPCM);
