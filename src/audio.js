// 包内预制 44.1 kHz MP3 音频播放器（零运行时振荡器合成，满足 common.runtime-audio 与容器规范）
// Feed 可见即尝试播放背景音乐（BGM），不阻塞首屏，尊重静音状态与前后台切换。

const SFX_FILES = {
    hit: 'assets/audio/hit.mp3',
    shoot: 'assets/audio/shoot.mp3',
    explosion: 'assets/audio/explosion.mp3',
    pickup: 'assets/audio/pickup.mp3',
    levelup: 'assets/audio/levelup.mp3',
    damage: 'assets/audio/damage.mp3',
    death: 'assets/audio/death.mp3',
    bossspawn: 'assets/audio/bossspawn.mp3',
    bosswarn: 'assets/audio/bosswarn.mp3',
    achievement: 'assets/audio/achievement.mp3',
    custom_01: 'assets/audio/custom_01.mp3',
    custom_02: 'assets/audio/custom_02.mp3',
    custom_03: 'assets/audio/custom_03.mp3',
    custom_04: 'assets/audio/custom_04.mp3',
    custom_05: 'assets/audio/custom_05.mp3',
    custom_06: 'assets/audio/custom_06.mp3',
    custom_07: 'assets/audio/custom_07.mp3',
    custom_08: 'assets/audio/custom_08.mp3',
    custom_09: 'assets/audio/custom_09.mp3',
    custom_10: 'assets/audio/custom_10.mp3',
    custom_11: 'assets/audio/custom_11.mp3',
    custom_12: 'assets/audio/custom_12.mp3',
    custom_13: 'assets/audio/custom_13.mp3',
    custom_14: 'assets/audio/custom_14.mp3',
    custom_15: 'assets/audio/custom_15.mp3',
    custom_16: 'assets/audio/custom_16.mp3',
    custom_17: 'assets/audio/custom_17.mp3',
    custom_18: 'assets/audio/custom_18.mp3',
    custom_19: 'assets/audio/custom_19.mp3',
    custom_20: 'assets/audio/custom_20.mp3',
    custom_21: 'assets/audio/custom_21.mp3',
    custom_22: 'assets/audio/custom_22.mp3',
    custom_23: 'assets/audio/custom_23.mp3',
    custom_24: 'assets/audio/custom_24.mp3',
    custom_25: 'assets/audio/custom_25.mp3',
    custom_26: 'assets/audio/custom_26.mp3',
    custom_27: 'assets/audio/custom_27.mp3',
    custom_28: 'assets/audio/custom_28.mp3',
    custom_29: 'assets/audio/custom_29.mp3',
    custom_30: 'assets/audio/custom_30.mp3',
    custom_31: 'assets/audio/custom_31.mp3',
    custom_32: 'assets/audio/custom_32.mp3',
    custom_33: 'assets/audio/custom_33.mp3',
    custom_34: 'assets/audio/custom_34.mp3',
    custom_35: 'assets/audio/custom_35.mp3',
    custom_36: 'assets/audio/custom_36.mp3',
    custom_37: 'assets/audio/custom_37.mp3',
    custom_38: 'assets/audio/custom_38.mp3',
    custom_39: 'assets/audio/custom_39.mp3',
    custom_40: 'assets/audio/custom_40.mp3',
    custom_41: 'assets/audio/custom_41.mp3',
    custom_42: 'assets/audio/custom_42.mp3'
};

const CUSTOM_SFX_KEYS = [
    'custom_01', 'custom_02', 'custom_03', 'custom_04', 'custom_05',
    'custom_06', 'custom_07', 'custom_08', 'custom_09', 'custom_10',
    'custom_11', 'custom_12', 'custom_13', 'custom_14', 'custom_15',
    'custom_16', 'custom_17', 'custom_18', 'custom_19', 'custom_20',
    'custom_21', 'custom_22', 'custom_23', 'custom_24', 'custom_25',
    'custom_26', 'custom_27', 'custom_28', 'custom_29', 'custom_30',
    'custom_31', 'custom_32', 'custom_33', 'custom_34', 'custom_35',
    'custom_36', 'custom_37', 'custom_38', 'custom_39', 'custom_40',
    'custom_41', 'custom_42'
];

const SFX_MIN_GAP_MS = {
    hit: 95,
    shoot: 110,
    pickup: 80,
    explosion: 160,
    damage: 180,
    levelup: 220,
    death: 300,
    bossspawn: 400,
    bosswarn: 400,
    achievement: 300
};

export class AudioEngine {
    constructor(settings = {}) {
        this.settings = settings;
        this.bgm = null;
        this.bgmWanted = false;
        this.visible = true;
        this.pools = Object.create(null);
        this.lastPlayedAt = Object.create(null);
        this._recentCustomKeys = [];
        this._activeCustomClip = null;
        this._lastCustomAt = 0;
    }

    isMuted() {
        return !!this.settings.muted || this.settings.musicEnabled === false;
    }

    setMuted(flag) {
        this.settings.muted = !!flag;
        if (this.bgm) {
            if (this.isMuted()) {
                this._pauseAudio(this.bgm);
            } else if (this.bgmWanted && this.visible) {
                this._tryPlayBgm();
            }
        }
    }

    setVisible(vis) {
        this.visible = !!vis;
        if (!this.bgm) return;
        if (!this.visible) {
            this._pauseAudio(this.bgm);
        } else if (this.bgmWanted && !this.isMuted()) {
            this._tryPlayBgm();
        }
    }

    unlock() {
        if (this.bgmWanted && this.visible && !this.isMuted()) {
            this._tryPlayBgm();
        }
    }

    startMusic() {
        this.bgmWanted = true;
        if (!this.visible || this.isMuted()) return;
        this._ensureBgm();
        this._tryPlayBgm();
    }

    stopMusic() {
        this.bgmWanted = false;
        if (this.bgm) this._pauseAudio(this.bgm);
    }

    _ensureBgm() {
        if (this.bgm || typeof Audio === 'undefined') return;
        try {
            const a = new Audio('assets/audio/bgm.mp3');
            a.loop = true;
            a.volume = Math.max(0, Math.min(1, (this.settings.masterVolume ?? 0.65) * (this.settings.musicVolume ?? 0.48)));
            this.bgm = a;
        } catch (err) {
            console.warn('[audio] 初始化 BGM 失败', err);
        }
    }

    _tryPlayBgm() {
        this._ensureBgm();
        if (!this.bgm) return;
        try {
            this.bgm.volume = Math.max(0, Math.min(1, (this.settings.masterVolume ?? 0.65) * (this.settings.musicVolume ?? 0.48)));
            const p = this.bgm.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => {
                    // 自动播放受宿主手势门禁限制时静默等待首次点按后重试，不阻塞首屏
                });
            }
        } catch {
            // 忽略宿主受限环境异常
        }
    }

    _pauseAudio(audio) {
        try {
            audio.pause();
        } catch {
            // ignore
        }
    }

    playSfx(name, volumeScale = 1) {
        if (!this.visible || this.settings.muted) return;
        const src = SFX_FILES[name];
        if (!src || typeof Audio === 'undefined') return;
        const now = performance.now();
        const gap = SFX_MIN_GAP_MS[name] || 80;
        if (now - (this.lastPlayedAt[name] || 0) < gap) return;
        this.lastPlayedAt[name] = now;

        let list = this.pools[name];
        if (!list) {
            list = [];
            this.pools[name] = list;
        }
        let clip = null;
        for (let i = 0; i < list.length; i++) {
            if (list[i].paused || list[i].ended) {
                clip = list[i];
                break;
            }
        }
        if (!clip && list.length < 3) {
            try {
                clip = new Audio(src);
                list.push(clip);
            } catch {
                return;
            }
        }
        if (!clip) return;
        try {
            clip.volume = Math.max(
                0,
                Math.min(1, (this.settings.masterVolume ?? 0.65) * (this.settings.sfxVolume ?? 0.8) * volumeScale)
            );
            const p = clip.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
            // ignore
        }
    }

    playRandomCustomSfx(volumeBoost = 1.42) {
        if (!this.visible || this.settings.muted || typeof Audio === 'undefined') return;
        const now = performance.now();
        if (now - this._lastCustomAt < 90) return;
        this._lastCustomAt = now;

        const candidates = CUSTOM_SFX_KEYS.filter((k) => !this._recentCustomKeys.includes(k));
        const poolKeys = candidates.length > 0 ? candidates : CUSTOM_SFX_KEYS;
        const key = poolKeys[Math.floor(Math.random() * poolKeys.length)];
        this._recentCustomKeys.push(key);
        if (this._recentCustomKeys.length > 5) this._recentCustomKeys.shift();

        // 若上一条自定义人声尚未播完则平滑切换，避免多条语音重叠含糊
        if (this._activeCustomClip && !this._activeCustomClip.paused && !this._activeCustomClip.ended) {
            try {
                this._activeCustomClip.pause();
                this._activeCustomClip.currentTime = 0;
            } catch {
                // ignore
            }
        }

        const src = SFX_FILES[key];
        if (!src) return;
        let list = this.pools[key];
        if (!list) {
            list = [];
            this.pools[key] = list;
        }
        let clip = list[0];
        if (!clip) {
            try {
                clip = new Audio(src);
                list.push(clip);
            } catch {
                return;
            }
        }
        try {
            clip.currentTime = 0;
            clip.volume = Math.max(
                0,
                Math.min(1, (this.settings.masterVolume ?? 0.68) * (this.settings.sfxVolume ?? 0.82) * volumeBoost)
            );
            this._activeCustomClip = clip;
            const p = clip.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
            // ignore
        }
    }

    hit() { this.playSfx('hit', 0.65); }
    shoot() { this.playSfx('shoot', 0.55); }
    explosion() { this.playSfx('explosion', 0.9); }
    pickup() { this.playSfx('pickup', 0.6); }
    levelUp() { this.playSfx('levelup', 0.95); }
    damage() { this.playSfx('damage', 0.85); }
    death() { this.playSfx('death', 0.95); }
    bossSpawn() { this.playSfx('bossspawn', 1.0); }
    bossWarn() { this.playSfx('bosswarn', 0.9); }
    achievement() { this.playSfx('achievement', 0.85); }
    levelVoice() {
        this.playSfx('levelup', 0.8);
        this.playRandomCustomSfx(1.35);
    }
    castWrath() { this.playRandomCustomSfx(1.45); }
    healPack() { this.playRandomCustomSfx(1.40); }
    altar() { this.playRandomCustomSfx(1.42); }
}
