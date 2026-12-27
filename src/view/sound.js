/** The sound of the ride, made on the spot: wind for speed, clicks for the climb, wheels for the rails. */
export class Sound {
  constructor() {
    this.on = false;
    this.click = 0;
  }

  async toggle() {
    this.on = !this.on;
    if (this.on && !this.audio) this.#build();
    if (this.on) await this.audio.resume();
    else this.out.gain.setTargetAtTime(0, this.audio.currentTime, 0.05);
    return this.on;
  }

  #build() {
    const audio = (this.audio = new AudioContext());
    this.out = audio.createGain();
    this.out.gain.value = 0;
    this.out.connect(audio.destination);
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const layer = (type, frequency, q) => {
      const source = audio.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = audio.createBiquadFilter();
      Object.assign(filter, { type });
      filter.frequency.value = frequency;
      filter.Q.value = q;
      const gain = audio.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(this.out);
      source.start();
      return { filter, gain };
    };
    this.wind = layer('bandpass', 500, 0.7);
    this.wheels = layer('lowpass', 130, 0.4);
    this.noise = noise;
  }

  /** @param {{moving: boolean, speed: number, slope: number, near: number, day: number}} ride */
  update({ moving, speed, slope, near, day }) {
    if (!this.audio) return;
    const now = this.audio.currentTime;
    const live = this.on && moving ? near : 0;
    this.out.gain.setTargetAtTime(live * 0.55, now, 0.12);
    const rush = Math.min(1, speed / 2.6);
    this.wind.gain.gain.setTargetAtTime(0.1 + rush * rush * 0.42, now, 0.15);
    this.wind.filter.frequency.setTargetAtTime(320 + rush * 900, now, 0.15);
    this.wheels.gain.gain.setTargetAtTime(0.5 * rush, now, 0.15);
    const tooth = Math.floor(day * 5);
    if (live && slope > 0.06 && tooth !== this.click) {
      const tick = this.audio.createBufferSource();
      tick.buffer = this.noise;
      const filter = this.audio.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1900;
      filter.Q.value = 6;
      const gain = this.audio.createGain();
      gain.gain.setValueAtTime(Math.min(0.5, slope * 1.6), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      tick.connect(filter).connect(gain).connect(this.out);
      tick.start(now, Math.random(), 0.05);
    }
    this.click = tooth;
  }
}
