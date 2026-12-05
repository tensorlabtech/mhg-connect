/**
 * Âm thanh trang kích hoạt, tổng hợp ngay trên máy bằng Web Audio (không tải tệp, không bản quyền):
 * tiếng "vút" (nhiễu lọc dải quét lên rồi xuống, lia trái sang phải) và tiếng chuông nhẹ khi xong.
 * Trình duyệt chỉ cho phát sau một lần chạm, nên mọi lời gọi đều đến từ nút bấm.
 */
let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function playWhoosh(strength = 1) {
  try {
    const a = audio();
    if (!a) return;
    const dur = 1.15;
    const t = a.currentTime + 0.01;
    const buffer = a.createBuffer(
      1,
      Math.ceil(a.sampleRate * dur),
      a.sampleRate,
    );
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = a.createBufferSource();
    noise.buffer = buffer;
    const band = a.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 1.1;
    band.frequency.setValueAtTime(220, t);
    band.frequency.exponentialRampToValueAtTime(2800, t + 0.42);
    band.frequency.exponentialRampToValueAtTime(420, t + dur);
    const gain = a.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.55 * strength, t + 0.32);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let tail: AudioNode = gain;
    if (typeof a.createStereoPanner === "function") {
      const pan = a.createStereoPanner();
      pan.pan.setValueAtTime(-0.7, t);
      pan.pan.linearRampToValueAtTime(0.7, t + dur);
      gain.connect(pan);
      tail = pan;
    }
    noise.connect(band).connect(gain);
    tail.connect(a.destination);
    noise.start(t);
    noise.stop(t + dur);
  } catch {
    // Không có âm thanh thì trang vẫn chạy bình thường.
  }
}

export function playChime(strength = 1) {
  try {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + 0.02;
    [880, 1318.5, 1760].forEach((freq, i) => {
      const osc = a.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = a.createGain();
      const s = t + i * 0.09;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.18 * strength, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 1.1);
      osc.connect(g).connect(a.destination);
      osc.start(s);
      osc.stop(s + 1.2);
    });
  } catch {
    // bỏ qua
  }
}
