// عامل التعرّف على التلاوة: يشغّل نموذج ترتيل (whisper-base-ar-quran) على الجهاز نفسه.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.0/dist/transformers.min.js";

env.allowLocalModels = false;
env.useBrowserCache = true;

const MODEL = "iqbalaesthetic/Basira"; // ONNX من tarteel-ai/whisper-base-ar-quran (Apache-2.0)
let asr = null;
let withLang = true;

async function load(device, dtype) {
  asr = await pipeline("automatic-speech-recognition", MODEL, {
    device, dtype,
    progress_callback: p => self.postMessage({ type: "progress", p })
  });
}

self.onmessage = async e => {
  const m = e.data;
  if (m.type === "load") {
    try {
      await load(m.device, m.device === "webgpu" ? "q4" : "q8");
      self.postMessage({ type: "ready", device: m.device });
    } catch (err) {
      self.postMessage({ type: "error", stage: "load", device: m.device, msg: String(err && err.message || err) });
    }
  }
  if (m.type === "run") {
    try {
      let out;
      if (withLang) {
        try { out = await asr(m.audio, { language: "arabic", task: "transcribe" }); }
        catch (err) { withLang = false; }
      }
      if (!out) out = await asr(m.audio);
      self.postMessage({ type: "result", id: m.id, text: (out && out.text) || "" });
    } catch (err) {
      self.postMessage({ type: "error", stage: "run", id: m.id, msg: String(err && err.message || err) });
    }
  }
};
