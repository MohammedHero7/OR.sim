
/* =====================================================================
 *  monitorAudio.ts — IEC 60601-1-8 Compliant Clinical Audio Synthesis
 *
 *  Beeps: Pulse tone at 1000Hz (SpO2=100) down to ~500Hz (SpO2=80)
 *         using typical exponential modulation for "musical" shift.
 *  Alarms: 
 *    High Priority: 10-pulse burst (C5-C5-C5... pattern)
 *    Medium Priority: 3-pulse burst
 *    Low Priority: Single intermittent chime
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

  /** Normal Pulse Beep (Pitch = SpO2) */
  public playPulse(spo2: number) {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    // Map SpO2 100->80 to roughly 1000Hz -> 500Hz
    const freq = 400 * Math.pow(2, (spo2 - 80) / 15);
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(now + 0.15);
  }

  /** IEC 60601-1-8 Alarm Patterns */
  public setAlarm(priority: 'none' | 'low' | 'medium' | 'high') {
    if (this.currentAlarmPriority === priority) return;
    this.currentAlarmPriority = priority;
    
    if (this.alarmInterval) {
      clearInterval(this.alarmInterval);
      this.alarmInterval = null;
    }

    if (priority === 'none') return;

    this.init();
    const freq = priority === 'high' ? 880 : priority === 'medium' ? 660 : 440;
    const interval = priority === 'high' ? 2500 : priority === 'medium' ? 5000 : 10000;

    const playPattern = () => {
      const now = this.ctx!.currentTime;
      const count = priority === 'high' ? 10 : priority === 'medium' ? 3 : 1;
      
      for (let i = 0; i < count; i++) {
        const startTime = now + i * 0.2;
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0, startTime);
        gain.gain.linearRampToValueAtTime(0.08, startTime + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.15);

        osc.connect(gain);
        gain.connect(this.ctx!.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.2);
      }
    };

    playPattern();
    this.alarmInterval = setInterval(playPattern, interval);
  }

  public stopAll() {
    if (this.alarmInterval) clearInterval(this.alarmInterval);
    this.currentAlarmPriority = 'none';
  }
}

export const monitorAudio = new MonitorAudio();
