// 统一走 dy 云存档（createCloudProgress），不在业务代码中读写 localStorage
import { CONFIG } from './config.js';
import { createCloudProgress } from '../cloud-progress.js';

const DEFAULT_SAVE = {
    highScore: {
        kills: 0,
        timeSurvived: 0,
        level: 1
    },
    highScores: [],
    totals: {
        kills: 0,
        timePlayed: 0,
        runs: 0,
        bossKills: 0,
        uniqueBuilds: 0,
        seenBuilds: []
    },
    achievements: {},
    stageHighScores: {},
    settings: {
        masterVolume: 0.68,
        sfxVolume: 0.82,
        musicVolume: 0.46,
        difficulty: 'normal',
        screenShake: true,
        reducedMotion: false,
        musicEnabled: true,
        damageNumbers: true,
        locale: 'zh',
        stage: 'forest',
        muted: false,
        criticalFlash: true,
        vibration: true
    },
    meta: {
        soulShards: 30,
        totalShardsEarned: 30,
        starterGranted: true,
        selectedAspect: 'zagreus',
        unlockedAspects: { zagreus: true, artemis: true },
        talents: {
            might: 0,
            vitality: 0,
            celerity: 0,
            death_defiance: 0,
            starting_boon: 0,
            soul_greed: 0
        }
    },
    runs: 0
};

export function cloneSave(obj = DEFAULT_SAVE) {
    return JSON.parse(JSON.stringify(obj));
}

export function mergeSave(current, incoming) {
    if (!incoming || typeof incoming !== 'object') return current;
    const out = cloneSave(current);
    if (incoming.highScore && typeof incoming.highScore === 'object') {
        out.highScore.kills = Math.max(out.highScore.kills || 0, Number(incoming.highScore.kills) || 0);
        out.highScore.timeSurvived = Math.max(out.highScore.timeSurvived || 0, Number(incoming.highScore.timeSurvived) || 0);
        out.highScore.level = Math.max(out.highScore.level || 1, Number(incoming.highScore.level) || 1);
    }
    if (incoming.totals && typeof incoming.totals === 'object') {
        out.totals.kills = Math.max(out.totals.kills || 0, Number(incoming.totals.kills) || 0);
        out.totals.timePlayed = Math.max(out.totals.timePlayed || 0, Number(incoming.totals.timePlayed) || 0);
        out.totals.runs = Math.max(out.totals.runs || 0, Number(incoming.totals.runs) || 0);
        out.totals.bossKills = Math.max(out.totals.bossKills || 0, Number(incoming.totals.bossKills) || 0);
    }
    if (incoming.achievements && typeof incoming.achievements === 'object') {
        for (const k of Object.keys(incoming.achievements)) {
            if (incoming.achievements[k]) {
                out.achievements[k] = out.achievements[k] || incoming.achievements[k];
            }
        }
    }
    if (Array.isArray(incoming.highScores)) {
        const combined = out.highScores.concat(incoming.highScores.filter((e) => e && Number.isFinite(e.kills)));
        combined.sort((a, b) => (b.timeSurvived - a.timeSurvived) || ((b.kills || 0) - (a.kills || 0)));
        out.highScores = combined.slice(0, CONFIG.HIGHSCORE_SLOTS);
    }
    if (incoming.settings && typeof incoming.settings === 'object') {
        if (typeof incoming.settings.stage === 'string') out.settings.stage = incoming.settings.stage;
        if (typeof incoming.settings.muted === 'boolean') out.settings.muted = incoming.settings.muted;
    }
    out.meta ??= cloneSave(DEFAULT_SAVE.meta);
    if (incoming.meta && typeof incoming.meta === 'object') {
        const im = incoming.meta;
        if (Number.isFinite(Number(im.soulShards))) {
            out.meta.soulShards = Math.max(out.meta.soulShards || 0, Math.floor(Number(im.soulShards)));
        }
        if (Number.isFinite(Number(im.totalShardsEarned))) {
            out.meta.totalShardsEarned = Math.max(out.meta.totalShardsEarned || 0, Math.floor(Number(im.totalShardsEarned)));
        }
        if (typeof im.selectedAspect === 'string') out.meta.selectedAspect = im.selectedAspect;
        if (im.unlockedAspects && typeof im.unlockedAspects === 'object') {
            out.meta.unlockedAspects = { ...(out.meta.unlockedAspects || {}), zagreus: true, artemis: true };
            for (const k of Object.keys(im.unlockedAspects)) {
                if (im.unlockedAspects[k]) out.meta.unlockedAspects[k] = true;
            }
        }
        if (im.talents && typeof im.talents === 'object') {
            out.meta.talents = { ...(out.meta.talents || {}) };
            for (const k of Object.keys(im.talents)) {
                const v = Math.floor(Number(im.talents[k]) || 0);
                out.meta.talents[k] = Math.max(out.meta.talents[k] || 0, v);
            }
        }
    }
    out.runs = Math.max(out.runs || 0, Number(incoming.runs) || 0);
    return out;
}

export function createSurvivorArchive(onRestore) {
    let state = cloneSave(DEFAULT_SAVE);
    const cloud = createCloudProgress(
        () => state,
        (record) => {
            state = mergeSave(state, record);
            onRestore?.(state);
        }
    );
    return {
        get data() {
            return state;
        },
        start: cloud.start,
        save() {
            cloud.changed();
        }
    };
}

export function recordHighScore(save, entry) {
    const list = Array.isArray(save.highScores) ? save.highScores : [];
    const withNew = list.concat([entry]);
    withNew.sort((a, b) => {
        if (b.timeSurvived !== a.timeSurvived) return b.timeSurvived - a.timeSurvived;
        return (b.kills || 0) - (a.kills || 0);
    });
    const top = withNew.slice(0, CONFIG.HIGHSCORE_SLOTS);
    save.highScores = top;
    if (entry.timeSurvived > (save.highScore?.timeSurvived || 0)) {
        save.highScore.timeSurvived = entry.timeSurvived;
    }
    if (entry.kills > (save.highScore?.kills || 0)) save.highScore.kills = entry.kills;
    if (entry.level > (save.highScore?.level || 0)) save.highScore.level = entry.level;
    return top.indexOf(entry) + 1;
}

export function accumulateTotals(save, run) {
    save.totals ??= { kills: 0, timePlayed: 0, runs: 0, bossKills: 0 };
    save.totals.kills += run.kills || 0;
    save.totals.timePlayed += run.gameTime || 0;
    save.totals.runs += 1;
    save.totals.bossKills += run.bossKills || 0;
}
