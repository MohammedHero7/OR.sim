/* =====================================================================
 *  monitorAudio.ts — Clinical Monitor Audio Synthesis
 *
 *  Realistic medical monitor alarm sounds based on:
 *  - Philips IntelliVue monitors
 *  - IEC 60601-1-8 standard clinical alarms
 *
 *  Normal pulse: 1000Hz down to 500Hz (SpO2-dependent)
 *  Low alarm:    Single low tone (400Hz) — ~10s intervals
 *  Medium alarm: Medium-pitch dual tone pattern (660Hz + 880Hz) — ~5s
 *  High alarm:   Rapid high-pitched bursts (880Hz + 1320Hz) — ~2.5s
 * ===================================================================== */

class MonitorAudio {
  private ctx: AudioContext | null = null;
  private lastBeepTime: number = 0;
  private alarmInterval: ReturnType<typeof setInterval> | null = null;
  private currentAlarmPriority: 'none' | 'low' | 'medium' | 'high' = 'none';

  private init() {
    if (this.ctx) return;
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioContextClass();
  }

  /** Normal Pulse Beep — continuous SpO2 tone (1000Hz @ 100%, 500Hz @ 80%) */
  public playPulse(spo2: number) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    // Map SpO2 100->80 to 1000Hz -> 500Hz with exponential curve
    const freq = 500 + (spo2 - 80) * (500 / 20);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    // Quick attack, natural decay
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(now + 0.15);
  }

  /** Realistic Clinical Alarm Patterns */
  public setAlarm(priority: 'none' | 'low' | 'medium' | 'high') {
    if (this.currentAlarmPriority === priority) return;
    this.currentAlarmPriority = priority;

    if (this.alarmInterval) {
      clearInterval(this.alarmInterval);
      this.alarmInterval = null;
    }

    if (priority === 'none') return;

    this.init();

    const playPattern = () => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;

      if (priority === 'high') {
        // HIGH PRIORITY: Rapid alternating dual-tone pattern (like Philips critical alarm)
        // Pattern: 880Hz-1320Hz alternating pairs, 10 rapid pulses
        const tones = [880, 1320, 880, 1320, 880, 1320, 880, 1320, 880, 1320];
        tones.forEach((freq, i) => {
          const startTime = now + i * 0.12;
          this.playTone(freq, startTime, 0.08, 0.15);
        });
      } else if (priority === 'medium') {
        // MEDIUM PRIORITY: 660Hz-880Hz dual tone, 4 pulses (like warning alarm)
        const tones = [660, 880, 660, 880];
        tones.forEach((freq, i) => {
          const startTime = now + i * 0.18;
          this.playTone(freq, startTime, 0.12, 0.2);
        });
      } else {
        // LOW PRIORITY: Single 400Hz low tone, longer duration
        this.playTone(400, now, 0.15, 0.4);
      }
    };

    playPattern();

    // Interval between repeats
    const interval = priority === 'high' ? 2000 : priority === 'medium' ? 4500 : 9000;
    this.alarmInterval = setInterval(playPattern, interval);
  }

  /** Helper: Play a single tone with frequency ramping (more realistic) */
  private playTone(
    freq: number,
    startTime: number,
    attackMs: number,
    totalMs: number
  ) {
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);

    // Attack: ramp up quickly
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(0.15, startTime + attackMs / 1000);

    // Hold: constant volume
    const holdEnd = startTime + (totalMs - attackMs * 0.5) / 1000;
    gain.gain.setValueAtTime(0.15, holdEnd);

    // Release: exponential decay to silence
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + totalMs / 1000);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + totalMs / 1000);
  }

  public stopAll() {
    if (this.alarmInterval) clearInterval(this.alarmInterval);
    this.currentAlarmPriority = 'none';
  }
}

export const monitorAudio = new MonitorAudio();
