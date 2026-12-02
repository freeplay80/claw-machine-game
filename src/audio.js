// WebAudio로 합성하는 효과음 (외부 파일 없음)
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.motor = null;
  }

  // 브라우저 정책상 사용자 입력 이후에만 호출해야 함
  unlock() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : 0.5;
  }

  tone(freq, dur, { type = 'square', vol = 0.2, delay = 0, slide = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // 집게 모터 소리: on/off + 음높이
  setMotor(on, freq = 70) {
    if (!this.ctx) return;
    if (on && !this.motor) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      g.gain.value = 0.045;
      o.connect(g).connect(this.master);
      o.start();
      this.motor = { o, g };
    }
    if (this.motor) {
      if (on) this.motor.o.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.05);
      else {
        const { o, g } = this.motor;
        g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
        o.stop(this.ctx.currentTime + 0.15);
        this.motor = null;
      }
    }
  }

  coin() { this.tone(988, 0.08, { vol: 0.18 }); this.tone(1319, 0.25, { vol: 0.18, delay: 0.08 }); }
  clamp() { this.tone(180, 0.12, { type: 'triangle', vol: 0.3, slide: -90 }); }
  grab() { this.tone(520, 0.08, { vol: 0.15 }); this.tone(780, 0.12, { vol: 0.15, delay: 0.07 }); }
  slip() { this.tone(500, 0.35, { type: 'sawtooth', vol: 0.15, slide: -380 }); }
  miss() { this.tone(260, 0.18, { type: 'triangle', vol: 0.22 }); this.tone(196, 0.35, { type: 'triangle', vol: 0.22, delay: 0.18 }); }
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.16, { vol: 0.2, delay: i * 0.1 }));
  }
  jackpot() {
    [523, 659, 784, 1047, 1319, 1568, 2093, 1568, 2093].forEach((f, i) => this.tone(f, 0.2, { vol: 0.22, delay: i * 0.09 }));
  }
  over() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.25, delay: i * 0.22 })); }
}
