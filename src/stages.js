// 三大冥界战区定义（保留原版波次修饰、冷伤机制与 Boss 替换规则，升级为中文冥府主题）
import { BOSSES, WAVES } from './data.js';

export const STAGES = Object.freeze({
    FOREST: Object.freeze({
        id: 'forest',
        name: '塔尔塔罗斯裂谷',
        description: '冥界首层石殿，均衡魔物波次与死神试炼',
        background: { fill: '#0d0a14', gridAlpha: 0.05 },
        poolOverrides: {},
        extraEnemies: [],
        bossOffsets: {}
    }),
    CRYPT: Object.freeze({
        id: 'crypt',
        name: '水仙花暗影墓穴',
        description: '远程祭司密集出没，死神提前 30 秒降临',
        background: { fill: '#0b0813', gridAlpha: 0.04 },
        poolOverrides: {
            mage: 1.8,
            illusionist: 1.6,
            ghost: 1.4,
            skeleton: 1.2,
            bat: 0.6,
            zombie: 0.5,
            wolf: 0.7
        },
        extraEnemies: ['mage'],
        bossOffsets: {
            reaper: -30,
            necromancer: -25
        }
    }),
    TUNDRA: Object.freeze({
        id: 'tundra',
        name: '极寒冥河冻土',
        description: '寒霜迟缓（移速-10%）、魔物血量+20%，极寒冥后镇守',
        background: { fill: '#111927', gridAlpha: 0.06 },
        poolOverrides: {
            wolf: 1.5,
            golem: 1.4,
            zombie: 1.1,
            skeleton: 1.1,
            bat: 0.5,
            mage: 0.7
        },
        extraEnemies: [],
        bossOffsets: {},
        bossOverrides: { void_lord: 'ice_queen' },
        modifiers: Object.freeze({
            playerSpeedMult: 0.9,
            enemyHpMult: 1.2,
            coldTickInterval: 10,
            coldTickDamage: 1,
            warmthSourceEnabled: false
        })
    })
});

export const DEFAULT_STAGE_ID = 'forest';

const DEFAULT_MODIFIERS = Object.freeze({
    playerSpeedMult: 1,
    enemyHpMult: 1,
    coldTickInterval: 0,
    coldTickDamage: 0,
    warmthSourceEnabled: false
});

export function getStage(id) {
    if (!id) return STAGES.FOREST;
    for (const s of Object.values(STAGES)) {
        if (s.id === id) return s;
    }
    return STAGES.FOREST;
}

export function listStages() {
    return [STAGES.FOREST, STAGES.CRYPT, STAGES.TUNDRA];
}

export function getStageModifiers(id) {
    const stage = getStage(id);
    return { ...DEFAULT_MODIFIERS, ...(stage.modifiers || {}) };
}

export function getWavesFor(id) {
    const stage = getStage(id);
    const extra = stage.extraEnemies || [];
    return WAVES.map((w) => {
        const pool = extra.length ? Array.from(new Set(w.pool.concat(extra))) : w.pool.slice();
        return { ...w, pool };
    });
}

export function getBossesFor(id) {
    const stage = getStage(id);
    const offsets = stage.bossOffsets || {};
    const overrides = stage.bossOverrides || {};
    const replacementTargets = new Set(Object.values(overrides));
    const bossesById = {};
    for (const b of Object.values(BOSSES)) bossesById[b.id] = b;
    const overrideOnlyIds = new Set(['ice_queen']);

    const out = [];
    for (const b of Object.values(BOSSES)) {
        if (overrideOnlyIds.has(b.id) && !replacementTargets.has(b.id)) continue;
        if (replacementTargets.has(b.id) && !overrides[b.id]) continue;
        let def = b;
        if (overrides[b.id] && bossesById[overrides[b.id]]) {
            def = bossesById[overrides[b.id]];
        }
        const off = offsets[b.id] || 0;
        const spawnAt = Math.max(30, b.spawnAt + off);
        out.push({ ...def, spawnAt, sourceId: b.id });
    }
    return out;
}

export function getBackgroundFor(id) {
    return getStage(id).background;
}

export function pickWeighted(pool, stageId, rnd = Math.random) {
    if (!pool.length) return null;
    const stage = getStage(stageId);
    const weights = stage.poolOverrides || {};
    let total = 0;
    const cum = pool.map((id) => {
        const w = weights[id] ?? 1;
        total += Math.max(0, w);
        return total;
    });
    if (total <= 0) return pool[Math.floor(rnd() * pool.length)];
    const r = rnd() * total;
    for (let i = 0; i < pool.length; i++) {
        if (r < cum[i]) return pool[i];
    }
    return pool[pool.length - 1];
}
