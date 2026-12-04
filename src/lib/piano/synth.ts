// Soft "felt piano" voice built from Web Audio oscillators: no audio files. Browser-only.
// Every note routes through a swappable bus, so silence() can cut off notes that are already
// scheduled (restore mid-song, switching pieces) with a short fade instead of a click.

type Ctx = { ctx: AudioContext; master: GainNode; wet: GainNode };

export function createSynth() {
  let a: Ctx | null = null;
  let bus: GainNode | null = null;

  function init(): Ctx {
    if (a) return a;
    const ctx = new AudioContext();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    const master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(comp).connect(ctx.destination);
    // generated room reverb so notes blend into each other
    const len = ctx.sampleRate * 3;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    wet.connect(conv).connect(master);
    a = { ctx, master, wet };
    return a;
  }

  function currentBus(): GainNode {
    const { ctx, master, wet } = init();
    if (!bus) {
      bus = ctx.createGain();
      bus.connect(master);
      bus.connect(wet);
    }
    return bus;
  }

  function tone(midi: number, vel: number, delaySec: number) {
    const { ctx } = init();
    const out = currentBus();
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const t = ctx.currentTime + 0.02 + delaySec;
    const dec = 2.8 - (midi - 40) * 0.025; // low notes ring longer, like a real piano
    const g0 = ctx.createGain();
    g0.gain.value = 0.17 * vel;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.Q.value = 0.3;
    const bright = 900 + vel * 2200;
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(300, bright * 0.3), t + dec);
    lp.connect(g0).connect(out);
    const partials: [number, number, OscillatorType, number][] = [
      [1, 1, "triangle", 0],
      [2, 0.4, "sine", 2],
      [3, 0.12, "sine", -3],
      [1, 0.5, "sine", -6],
    ];
    partials.forEach(([h, amp, type, det], i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = f * h;
      o.detune.value = det;
      const d = dec / (1 + i * 0.6);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.008);
      g.gain.setTargetAtTime(amp * 0.35, t + 0.008, 0.25);
      g.gain.setTargetAtTime(0, t + 0.3, d / 3.5);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + d * 2.2);
    });
  }

  function silence() {
    if (!a || !bus) return;
    const old = bus;
    bus = null; // the next note gets a fresh bus
    const now = a.ctx.currentTime;
    old.gain.setValueAtTime(old.gain.value, now);
    old.gain.linearRampToValueAtTime(0, now + 0.08);
    setTimeout(() => old.disconnect(), 150);
  }

  async function resume() {
    const { ctx } = init();
    // iOS: without this, Web Audio is muted when the ringer switch is on silent
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";
    if (ctx.state !== "running") await ctx.resume(); // "suspended" or iOS "interrupted"
  }

  /** Audio-clock seconds. Drive the scheduler from this so a paused/interrupted context
   *  pauses the song instead of piling notes up into one burst when it resumes. */
  const now = () => init().ctx.currentTime;
  const isRunning = () => a?.ctx.state === "running";

  return { tone, silence, resume, now, isRunning };
}
