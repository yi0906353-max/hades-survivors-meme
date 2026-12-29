// 宿主触感震动封装：走 dy.vibrateShort 并做 75ms 节流，防止高频塞满宿主队列
export class HapticEngine {
    constructor(settings = {}) {
        this.settings = settings;
        this._lastAt = 0;
    }

    pulse(minGap = 75) {
        if (this.settings?.vibration === false) return false;
        if (typeof dy === 'undefined' || typeof dy.vibrateShort !== 'function') return false;
        const now = performance.now();
        if (now - this._lastAt < minGap) return false;
        this._lastAt = now;
        try {
            dy.vibrateShort({});
            return true;
        } catch {
            return false;
        }
    }

    hurt() { return this.pulse(90); }
    bossSpawn() { return this.pulse(60); }
    levelUp() { return this.pulse(75); }
    gameOver() { return this.pulse(90); }
}
