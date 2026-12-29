// 《哈迪斯》深度肉鸽系统模块：
//   1. 四大神系流派与三阶共鸣（BUILD_SCHOOLS + computeSchoolResonance）
//   2. 四大英雄化身/流派（HERO_ASPECTS，开局单持 Lv.1 本命神兵）
//   3. 冥夜圣镜 · 6 项局外冥魂永久天赋（MIRROR_TALENTS）
//   4. 10 大武器 + 被动羁绊超武合成表（WEAPON_SYNERGIES）
//   5. 地图随机奇遇实体：混沌赌博祭坛（ChaosAltar + CHAOS_PACTS）与精英遗物圣匣（RelicChest）+ 屏幕边缘方位标

import { HADES } from './hades-art.js';

export const BUILD_SCHOOLS = Object.freeze({
    crimson: {
        id: 'crimson',
        name: '奶龙流',
        short: '奶龙',
        avatar: 'nailong',
        color: '#ffb703',
        weapons: ['whip', 'soul_drain', 'boomerang'],
        passives: ['max_hp', 'magnet', 'movespeed'],
        tierDesc: ['I阶(3):同系伤+22%/杀敌回血', 'II阶(6):同系伤+52%/低血狂暴', 'III阶(10):同系伤+95%/六杀血爆']
    },
    assassin: {
        id: 'assassin',
        name: '猪猪侠流',
        short: '猪猪',
        avatar: 'pigman',
        color: HADES.CRIMSON_BRIGHT,
        weapons: ['knife', 'magic_wand'],
        passives: ['luck', 'cooldown', 'dodge'],
        tierDesc: ['I阶(3):同系伤+22%/暴击+6%', 'II阶(6):同系伤+52%/暴伤+50%', 'III阶(10):同系伤+95%/弹幕+1']
    },
    arcane: {
        id: 'arcane',
        name: '大猩猩流',
        short: '猩猩',
        avatar: 'orangutan',
        color: HADES.ICE,
        weapons: ['lightning', 'frost_nova'],
        passives: ['might', 'damage_reduction', 'growth'],
        tierDesc: ['I阶(3):同系伤+22%/破冰增伤', 'II阶(6):同系伤+52%/连锁+1', 'III阶(10):同系伤+95%/双雷天罚']
    },
    fortress: {
        id: 'fortress',
        name: '篮球流',
        short: '篮球',
        avatar: 'basketball',
        color: '#ff8c42',
        weapons: ['orbit', 'garlic', 'mine'],
        passives: ['area', 'recovery', 'armor'],
        tierDesc: ['I阶(3):同系伤+22%/护甲+2', 'II阶(6):同系伤+52%/结界可暴击', 'III阶(10):同系伤+95%/圣环+2']
    },
    inferno: {
        id: 'inferno',
        name: '火猪流',
        short: '火猪',
        avatar: 'gunpig',
        color: '#ff4d6d',
        weapons: ['meteor'],
        passives: ['ember_core'],
        tierDesc: ['I阶(3):同系伤+22%/爆燃溅射', 'II阶(6):同系伤+52%/范围+18%', 'III阶(10):同系伤+95%/双陨爆燃']
    }
});

const ITEM_SCHOOL_MAP = Object.create(null);
for (const school of Object.values(BUILD_SCHOOLS)) {
    for (const wid of school.weapons) ITEM_SCHOOL_MAP[wid] = school;
    for (const pid of school.passives) ITEM_SCHOOL_MAP[pid] = school;
}

export function getItemSchool(itemId) {
    return ITEM_SCHOOL_MAP[itemId] || BUILD_SCHOOLS.crimson;
}

export const HERO_ASPECTS = [
    {
        id: 'zagreus',
        name: '奶龙',
        shortName: '奶龙',
        school: 'crimson',
        avatar: 'nailong',
        cost: 0,
        weapons: ['whip'],
        weaponLevels: [1],
        passive: null,
        auraColor: '#ffb703',
        desc: '【奶龙流】单持斩刃 · 浴血越战越勇',
        mods: { damageMult: 0.04, speedMult: 0.03, maxHpMult: 0, regenBonus: 0.12, schoolWeaponBonus: 0.12 }
    },
    {
        id: 'artemis',
        name: '猪猪侠',
        shortName: '猪猪侠',
        school: 'assassin',
        avatar: 'pigman',
        cost: 0,
        weapons: ['knife'],
        weaponLevels: [1],
        passive: null,
        auraColor: HADES.CRIMSON_BRIGHT,
        desc: '【猪猪侠流】单持飞刃 · 暴击连射刺客',
        mods: { critBonus: 0.05, speedMult: 0.06, maxHpMult: -0.10, critDmgBonus: 0.35, schoolWeaponBonus: 0.12 }
    },
    {
        id: 'zeus',
        name: '伸手猩',
        shortName: '伸手猩',
        school: 'arcane',
        avatar: 'orangutan',
        cost: 25,
        weapons: ['lightning'],
        weaponLevels: [1],
        passive: null,
        auraColor: HADES.ICE,
        desc: '【大猩猩流】单持神雷 · 冰雷连锁天罚',
        mods: { areaMult: 0.10, cooldownBonus: -0.05, maxHpMult: -0.08, schoolWeaponBonus: 0.14 }
    },
    {
        id: 'juggernaut',
        name: '背带球王',
        shortName: '背带球王',
        school: 'fortress',
        avatar: 'basketball',
        cost: 30,
        weapons: ['orbit'],
        weaponLevels: [1],
        passive: null,
        auraColor: '#ff8c42',
        desc: '【篮球流】单持篮球 · 重甲结界战狂',
        mods: { maxHpMult: 0.14, armorBonus: 1, regenBonus: 0.15, speedMult: -0.05, schoolWeaponBonus: 0.14 }
    },
    {
        id: 'hestia',
        name: '怪笑猪',
        shortName: '怪笑猪',
        school: 'inferno',
        avatar: 'gunpig',
        cost: 40,
        weapons: ['meteor'],
        weaponLevels: [1],
        passive: null,
        auraColor: '#ff4d6d',
        desc: '【火猪流】单持流星 · 爆燃溅射炮台',
        mods: { damageMult: 0.06, areaMult: 0.10, maxHpMult: -0.06, schoolWeaponBonus: 0.14 }
    }
];

export function getHeroAspect(id) {
    return HERO_ASPECTS.find((a) => a.id === id) || HERO_ASPECTS[0];
}

export const MIRROR_TALENTS = [
    {
        id: 'might',
        name: '冥血沸腾',
        maxLevel: 5,
        baseCost: 12,
        stepCost: 10,
        desc: '全伤害永久 +5%/级'
    },
    {
        id: 'vitality',
        name: '泰坦血脉',
        maxLevel: 5,
        baseCost: 10,
        stepCost: 10,
        desc: '生命上限永久 +10/级'
    },
    {
        id: 'celerity',
        name: '冥河疾行',
        maxLevel: 5,
        baseCost: 12,
        stepCost: 12,
        desc: '移速与冷却 +3%/级'
    },
    {
        id: 'death_defiance',
        name: '死里逃生',
        maxLevel: 3,
        baseCost: 22,
        stepCost: 22,
        desc: '免死锁血清屏 +1次/级'
    },
    {
        id: 'starting_boon',
        name: '神恩眷顾',
        maxLevel: 3,
        baseCost: 18,
        stepCost: 16,
        desc: '开局赠随机神力 +1/级'
    },
    {
        id: 'soul_greed',
        name: '贪婪冥魂',
        maxLevel: 5,
        baseCost: 12,
        stepCost: 10,
        desc: '冥魂与经验 +12%/级'
    }
];

export function getTalentCost(talent, currentLevel) {
    return talent.baseCost + (currentLevel || 0) * talent.stepCost;
}

export function computeMetaBonuses(meta) {
    const m = meta || {};
    const t = m.talents || {};
    const aspect = getHeroAspect(m.selectedAspect);
    const am = aspect.mods || {};
    const mightL = Number(t.might) || 0;
    const vitL = Number(t.vitality) || 0;
    const celL = Number(t.celerity) || 0;
    const ddL = Number(t.death_defiance) || 0;
    const startL = Number(t.starting_boon) || 0;
    const greedL = Number(t.soul_greed) || 0;

    return {
        aspect,
        school: aspect.school || 'crimson',
        schoolWeaponBonus: am.schoolWeaponBonus || 0,
        critDmgBonus: am.critDmgBonus || 0,
        aspectColor: aspect.auraColor,
        flatHp: vitL * 10,
        maxHpMult: 1 + (am.maxHpMult || 0),
        damageMult: (1 + mightL * 0.05) * (1 + (am.damageMult || 0)),
        speedMult: (1 + celL * 0.03) * (1 + (am.speedMult || 0)),
        areaMult: 1 + (am.areaMult || 0),
        cooldownMult: Math.max(0.6, (1 - celL * 0.03) * (1 + (am.cooldownBonus || 0))),
        critBonus: am.critBonus || 0,
        armorBonus: am.armorBonus || 0,
        regenBonus: am.regenBonus || 0,
        deathDefiance: ddL,
        startingBoons: startL,
        soulMult: 1 + greedL * 0.12,
        expMult: 1 + greedL * 0.12
    };
}

export const WEAPON_SYNERGIES = Object.freeze({
    whip: { passiveId: 'max_hp', passiveName: '半神体魄', evolveName: '冥河血旋斩' },
    magic_wand: { passiveId: 'cooldown', passiveName: '疾风神速', evolveName: '索魂风暴' },
    knife: { passiveId: 'luck', passiveName: '阿耳忒弥斯暴击', evolveName: '神殿金刃扇' },
    orbit: { passiveId: 'area', passiveName: '深渊扩域', evolveName: '双曜桂冠' },
    lightning: { passiveId: 'might', passiveName: '阿瑞斯神力', evolveName: '奥林匹斯雷罚' },
    mine: { passiveId: 'armor', passiveName: '黑曜重甲', evolveName: '业火连环阵' },
    garlic: { passiveId: 'recovery', passiveName: '冥泉再生', evolveName: '塔尔塔罗斯瘴域' },
    frost_nova: { passiveId: 'damage_reduction', passiveName: '雅典娜神盾', evolveName: '极寒深渊潮' },
    soul_drain: { passiveId: 'magnet', passiveName: '引魂磁印', evolveName: '冥王汲血链' },
    boomerang: { passiveId: 'movespeed', passiveName: '赫尔墨斯之羽', evolveName: '双生冥月轮' },
    meteor: { passiveId: 'ember_core', passiveName: '冥焰余烬', evolveName: '炼狱陨星雨' }
});

export function getWeaponSynergy(weaponId) {
    return WEAPON_SYNERGIES[weaponId] || null;
}

export function hasSynergyPassive(player, weaponId) {
    if (!player) return false;
    const syn = WEAPON_SYNERGIES[weaponId];
    if (!syn) return true;
    const entry = player.passives?.[syn.passiveId];
    return !!(entry && entry.count > 0);
}

function _tierForPoints(pts) {
    if (pts >= 10) return 3;
    if (pts >= 6) return 2;
    if (pts >= 3) return 1;
    return 0;
}

export function computeSchoolResonance(player) {
    const pointsBySchool = { crimson: 0, assassin: 0, arcane: 0, fortress: 0, inferno: 0 };
    const aspectSchool = player?.meta?.school || player?.meta?.aspect?.school || 'crimson';
    if (pointsBySchool[aspectSchool] !== undefined) pointsBySchool[aspectSchool] += 1;

    const weaponSchools = new Set();
    const weapons = player?.weapons || [];
    for (const w of weapons) {
        const sc = getItemSchool(w.id);
        if (sc) {
            pointsBySchool[sc.id] += (w.level || 1) + (w.isEvolved?.() ? 2 : 0);
            weaponSchools.add(sc.id);
        }
    }
    const passives = player?.passives || {};
    for (const pid of Object.keys(passives)) {
        const entry = passives[pid];
        const cnt = entry?.count || 0;
        if (cnt <= 0) continue;
        const sc = getItemSchool(pid);
        if (sc) pointsBySchool[sc.id] += cnt;
    }

    const tiersBySchool = {
        crimson: _tierForPoints(pointsBySchool.crimson),
        assassin: _tierForPoints(pointsBySchool.assassin),
        arcane: _tierForPoints(pointsBySchool.arcane),
        fortress: _tierForPoints(pointsBySchool.fortress),
        inferno: _tierForPoints(pointsBySchool.inferno)
    };

    let dominantId = aspectSchool;
    let bestPts = pointsBySchool[aspectSchool] || 0;
    for (const sid of ['crimson', 'assassin', 'arcane', 'fortress', 'inferno']) {
        if (pointsBySchool[sid] > bestPts) {
            bestPts = pointsBySchool[sid];
            dominantId = sid;
        }
    }
    const dominantSchool = BUILD_SCHOOLS[dominantId] || BUILD_SCHOOLS.crimson;
    const tier = tiersBySchool[dominantId] || 0;
    const nextAt = tier === 0 ? 3 : (tier === 1 ? 6 : (tier === 2 ? 10 : null));

    const weaponSchoolCount = weaponSchools.size;
    const pureFocus = weapons.length >= 2 && weaponSchoolCount === 1;
    const hybridPenalty = weaponSchoolCount >= 3;
    const purityMult = pureFocus
        ? 1.18
        : hybridPenalty
        ? Math.max(0.72, 1 - (weaponSchoolCount - 2) * 0.12)
        : 1.0;

    const cT = tiersBySchool.crimson;
    const aT = tiersBySchool.assassin;
    const mT = tiersBySchool.arcane;
    const fT = tiersBySchool.fortress;
    const iT = tiersBySchool.inferno;

    return {
        pointsBySchool,
        tiersBySchool,
        dominantSchool,
        dominantPoints: bestPts,
        tier,
        nextAt,
        weaponSchoolCount,
        pureFocus,
        hybridPenalty,
        purityMult,
        // 血战流机制
        killHeal: cT >= 3 ? 1.8 : (cT === 2 ? 1.2 : (cT === 1 ? 0.6 : 0)),
        crimsonLowHpMaxBonus: cT >= 3 ? 0.75 : (cT === 2 ? 0.40 : (cT === 1 ? 0.20 : 0)),
        crimsonNovaEvery6: cT >= 3,
        // 飞刃流机制
        critBonus: aT >= 3 ? 0.18 : (aT === 2 ? 0.12 : (aT === 1 ? 0.06 : 0)),
        critDmgBonus: aT >= 3 ? 0.80 : (aT === 2 ? 0.50 : (aT === 1 ? 0.25 : 0)),
        projSpeedMult: aT >= 2 ? 1.22 : 1.0,
        extraProj: aT >= 3 ? 1 : 0,
        // 雷冰流机制
        areaBonus: (mT >= 3 ? 0.32 : (mT === 2 ? 0.24 : (mT === 1 ? 0.12 : 0))) + (iT >= 2 ? 0.18 : 0),
        slowVulnBonus: mT >= 2 ? 0.38 : (mT === 1 ? 0.20 : 0),
        extraChains: mT >= 3 ? 2 : (mT === 2 ? 1 : 0),
        extraLightningStrikes: mT >= 3 ? 1 : 0,
        extraFrostSlow: mT >= 3 ? 0.8 : 0,
        // 重装流机制
        armorBonus: fT >= 3 ? 6 : (fT === 2 ? 4 : (fT === 1 ? 2 : 0)),
        damageReductionBonus: fT >= 3 ? 0.18 : (fT === 2 ? 0.12 : (fT === 1 ? 0.08 : 0)),
        regenBonus: fT >= 3 ? 1.4 : (fT === 2 ? 0.8 : 0),
        fortressCanCrit: fT >= 2,
        extraOrbitShards: fT >= 3 ? 2 : 0,
        // 烈焰流机制
        infernoKillBlast: iT >= 1 ? (iT >= 3 ? 22 : (iT === 2 ? 15 : 10)) : 0,
        infernoExtraMeteors: iT >= 3 ? 1 : 0
    };
}

const TIER_DMG_MULT = [1.0, 1.22, 1.52, 1.95];
const TIER_CD_MULT = [1.0, 0.93, 0.86, 0.78];

export function getWeaponSchoolDamageMult(player, weaponId) {
    const res = player?.resonance;
    if (!res) return 1;
    const sc = getItemSchool(weaponId);
    const t = res.tiersBySchool[sc.id] || 0;
    let mult = TIER_DMG_MULT[t] * (res.purityMult || 1);
    if (player.meta?.school === sc.id && player.meta?.schoolWeaponBonus) {
        mult *= 1 + player.meta.schoolWeaponBonus;
    }
    if (sc.id === 'crimson' && res.crimsonLowHpMaxBonus > 0 && player.maxHp > 0) {
        const missingRatio = Math.max(0, Math.min(1, 1 - player.hp / player.maxHp));
        mult *= 1 + missingRatio * res.crimsonLowHpMaxBonus;
    }
    return mult;
}

export function getWeaponSchoolCooldownMult(player, weaponId) {
    const res = player?.resonance;
    if (!res) return 1;
    const sc = getItemSchool(weaponId);
    const t = res.tiersBySchool[sc.id] || 0;
    return TIER_CD_MULT[t] || 1;
}

export function getBoonSynergyBadge(player, choice) {
    if (!player || !choice || choice.maxedHeal) return null;
    const school = getItemSchool(choice.data.id);
    const domId = player.resonance?.dominantSchool?.id || player.meta?.school || 'crimson';
    const isMatch = school.id === domId;

    if (choice.type === 'weapon') {
        const syn = WEAPON_SYNERGIES[choice.data.id];
        if (syn) {
            const existing = player.weapons.find((w) => w.id === choice.data.id);
            const nextLvl = (existing?.level || 0) + 1;
            const hasSyn = hasSynergyPassive(player, choice.data.id);
            if (nextLvl >= (choice.data.evolveLevel || 5) && hasSyn) {
                return { text: `★${school.short}超武★`, color: HADES.CRIMSON_BRIGHT, isEvolve: true, isSchoolMatch: isMatch };
            }
            if (hasSyn) {
                return { text: `【${school.short}·羁绊已齐】`, color: HADES.PURPLE, isEvolve: false, isSchoolMatch: isMatch };
            }
        }
    } else {
        for (const w of player.weapons) {
            const syn = WEAPON_SYNERGIES[w.id];
            if (syn && syn.passiveId === choice.data.id) {
                return { text: `【${school.short}·羁绊催化】`, color: HADES.PURPLE, isEvolve: false, isSchoolMatch: isMatch };
            }
        }
    }

    if (isMatch) {
        return { text: `【★契合·${school.name}】`, color: school.color, isEvolve: false, isSchoolMatch: true };
    }
    return { text: `[${school.name}·异系]`, color: HADES.MUTED, isEvolve: false, isOffSchool: true };
}

export const CHAOS_PACTS = [
    {
        id: 'blood_awaken',
        title: '血肉献祭 · 神兵破境',
        risk: '代价：献祭当前 35% 生命',
        reward: '奖励：主修神兵升1级(II阶共鸣升2级)+血雷清场',
        border: HADES.CRIMSON_BRIGHT
    },
    {
        id: 'chaos_frenzy',
        title: '混沌狂潮 · 杀戮盛宴',
        risk: '代价：18秒内魔物刷新 +75%',
        reward: '奖励：期间伤害 +45% + 立得 22 冥魂晶石',
        border: HADES.PURPLE
    },
    {
        id: 'fate_roulette',
        title: '命运轮盘 · 诸神博弈',
        risk: '45% 遭雷击 -14 生命',
        reward: '55% 满血且全冷却 -10%，保底全图吸球 + 30 冥魂',
        border: HADES.GOLD_BRIGHT
    },
    {
        id: 'glass_blade',
        title: '修罗魔刃 · 碎甲狂攻',
        risk: '代价：最大生命上限永久 -15%',
        reward: '奖励：本局全武器伤害永久 +24%',
        border: HADES.CRIMSON_BRIGHT
    },
    {
        id: 'thunder_wrath',
        title: '天谴雷暴 · 轰顶神罚',
        risk: '代价：引雷反噬当前 20% 生命',
        reward: '奖励：降下 8 道天罚重雷清场 + 直升 1 级',
        border: HADES.ICE
    },
    {
        id: 'hermes_overdrive',
        title: '疾风魔契 · 极速暴走',
        risk: '代价：承受 12 点冥火灼伤',
        reward: '奖励：20秒内移速 +35% · 武器冷却 -24%',
        border: HADES.GOLD_BRIGHT
    },
    {
        id: 'titan_aegis',
        title: '泰坦石肤 · 重装誓约',
        risk: '代价：本局移动速度永久 -7%',
        reward: '奖励：生命上限 +26 · 护甲 +2 并回血 26',
        border: HADES.JADE_BRIGHT
    },
    {
        id: 'soul_vortex',
        title: '噬魂漩涡 · 紫冠试炼',
        risk: '代价：立刻召唤 1 只紫冠精英追猎',
        reward: '奖励：全图吸取经验球与血包 + 26 冥魂',
        border: HADES.PURPLE
    },
    {
        id: 'crimson_spring',
        title: '冥泉血宴 · 破釜沉舟',
        risk: '代价：主动大招立刻进入 16 秒充能',
        reward: '奖励：生命瞬间回满 + 周身涌出 2 枚血包',
        border: HADES.JADE_BRIGHT
    }
];

export function rollChaosPacts(count = 3) {
    const pool = CHAOS_PACTS.slice();
    const out = [];
    while (out.length < count && pool.length > 0) {
        const idx = Math.floor(Math.random() * pool.length);
        out.push(pool.splice(idx, 1)[0]);
    }
    return out;
}

// 世界空间：混沌赌博祭坛
export class ChaosAltar {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 46;
        this.progress = 0;
        this.consumed = false;
        this.age = 0;
    }

    update(dt, session) {
        this.age += dt;
        const p = session.player;
        if (!p || this.consumed) return false;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d <= this.radius + p.size) {
            this.progress += dt;
            if (this.progress >= 0.35) {
                return true;
            }
        } else {
            this.progress = Math.max(0, this.progress - dt * 1.2);
        }
        return false;
    }

    render(ctx, font = 'sans-serif') {
        if (this.consumed) return;
        const pulse = 0.72 + Math.sin(this.age * 4.2) * 0.22;
        const r = this.radius;
        ctx.save();
        ctx.translate(this.x, this.y);

        // 感应范围法阵圈
        ctx.fillStyle = 'rgba(157, 78, 221, 0.14)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = HADES.PURPLE;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // 触发读条弧
        if (this.progress > 0.02) {
            const pct = Math.min(1, this.progress / 0.35);
            ctx.strokeStyle = HADES.GOLD_BRIGHT;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(0, 0, r + 5, -Math.PI / 2, -Math.PI / 2 + pct * Math.PI * 2);
            ctx.stroke();
        }

        // 重影八角黑曜石底座
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
            const px = Math.cos(a) * 26;
            const py = Math.sin(a) * 26;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#251538';
        ctx.strokeStyle = HADES.PURPLE;
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
            const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
            const px = Math.cos(a) * 22;
            const py = Math.sin(a) * 22;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // 中央混沌魔眼
        ctx.globalAlpha = pulse;
        ctx.fillStyle = HADES.CRIMSON_BRIGHT;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(13, 0);
        ctx.lineTo(0, 11);
        ctx.lineTo(-13, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = HADES.GOLD_BRIGHT;
        ctx.fillRect(-2.5, -7, 5, 14);
        ctx.globalAlpha = 1;

        // 上方浮标
        ctx.font = `bold 15px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = HADES.INK;
        ctx.fillText('◆ 混沌祭坛', 1, -r - 12);
        ctx.fillStyle = HADES.GOLD_BRIGHT;
        ctx.fillText('◆ 混沌祭坛', 0, -r - 13);
        ctx.restore();
    }
}

// 世界空间：精英/Boss 掉落遗物圣匣
export class RelicChest {
    constructor(x, y, fromBoss = false) {
        this.x = x;
        this.y = y;
        this.fromBoss = fromBoss;
        this.radius = 26;
        this.age = 0;
        this.collected = false;
    }

    update(dt, session) {
        this.age += dt;
        const p = session.player;
        if (!p || this.collected) return false;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d <= this.radius + p.size + 12) {
            this.collected = true;
            return true;
        }
        return false;
    }

    render(ctx, font = 'sans-serif') {
        if (this.collected) return;
        const bob = Math.sin(this.age * 5) * 4;
        const ringR = 26 + Math.sin(this.age * 4) * 5;
        ctx.save();
        ctx.translate(this.x, this.y + bob);

        ctx.strokeStyle = HADES.GOLD_BRIGHT;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // 重影金红圣匣盒体
        ctx.fillStyle = HADES.INK;
        ctx.fillRect(-19, -15, 38, 30);
        ctx.fillStyle = this.fromBoss ? HADES.CRIMSON_BRIGHT : '#9e1b2a';
        ctx.fillRect(-16, -12, 32, 24);
        ctx.fillStyle = HADES.GOLD_BRIGHT;
        ctx.fillRect(-16, -3, 32, 6);
        ctx.fillRect(-4, -12, 8, 24);
        ctx.fillStyle = HADES.IVORY;
        ctx.fillRect(-2, -2, 4, 4);

        ctx.font = `bold 15px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = HADES.INK;
        ctx.fillText(this.fromBoss ? '★ 领主圣匣' : '★ 遗物圣匣', 1, -28);
        ctx.fillStyle = HADES.GOLD_BRIGHT;
        ctx.fillText(this.fromBoss ? '★ 领主圣匣' : '★ 遗物圣匣', 0, -29);
        ctx.restore();
    }
}

// 世界空间：冥泉血包（无限地图定时刷新与魔物概率掉落，拾取触发专属血包音效）
export class HealthPack {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 22;
        this.age = 0;
        this.life = 45;
        this.collected = false;
        this.expired = false;
        this.magnetSpeed = 0;
    }

    update(dt, session) {
        this.age += dt;
        const p = session.player;
        if (!p || this.collected || this.expired) return false;
        const dx = p.x - this.x;
        const dy = p.y - this.y;
        const d = Math.hypot(dx, dy);
        if (this.age >= this.life || d > 1550) {
            this.expired = true;
            return false;
        }
        if (this.magnetSpeed > 0 && d > 1) {
            this.x += (dx / d) * this.magnetSpeed * dt;
            this.y += (dy / d) * this.magnetSpeed * dt;
        } else if (d < Math.max(85, p.getMagnetRange() * 0.75) && d > 1) {
            this.x += (dx / d) * 240 * dt;
            this.y += (dy / d) * 240 * dt;
        }
        if (Math.hypot(p.x - this.x, p.y - this.y) <= this.radius + p.size + 10) {
            this.collected = true;
            return true;
        }
        return false;
    }

    render(ctx, font = 'sans-serif') {
        if (this.collected || this.expired) return;
        const bob = Math.sin(this.age * 5.2) * 3.5;
        const ringR = 22 + Math.sin(this.age * 4.4) * 4;
        ctx.save();
        ctx.translate(this.x, this.y + bob);
        if (this.life - this.age < 3) {
            ctx.globalAlpha = Math.max(0.25, (this.life - this.age) / 3);
        }

        ctx.fillStyle = 'rgba(230, 57, 70, 0.16)';
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = HADES.JADE_BRIGHT;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // 重影八角血瓶底盒
        ctx.fillStyle = HADES.INK;
        ctx.fillRect(-16, -15, 32, 30);
        ctx.fillStyle = HADES.CRIMSON_BRIGHT;
        ctx.fillRect(-13, -12, 26, 24);
        ctx.strokeStyle = HADES.GOLD_BRIGHT;
        ctx.lineWidth = 2;
        ctx.strokeRect(-13, -12, 26, 24);

        // 象牙白十字治愈徽记
        ctx.fillStyle = HADES.IVORY;
        ctx.fillRect(-3.5, -9, 7, 18);
        ctx.fillRect(-9, -3.5, 18, 7);

        ctx.font = `bold 14px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = HADES.INK;
        ctx.fillText('◆ 血包', 1, -24);
        ctx.fillStyle = HADES.JADE_BRIGHT;
        ctx.fillText('◆ 血包', 0, -25);
        ctx.restore();
    }
}

// 屏幕边缘寻宝方位标（当祭坛、圣匣或血包在视野外时引导玩家前往）
export function renderEncounterIndicators(ctx, player, altars, chests, healthPacks, worldLeft, worldTop, worldRight, worldBottom, font = 'sans-serif') {
    if (!player) return;
    const pad = 42;
    const minX = worldLeft + pad;
    const maxX = worldRight - pad;
    const minY = worldTop + 260;
    const maxY = worldBottom - 90;
    const targets = [];
    for (const c of (chests || [])) {
        if (!c.collected) targets.push({ x: c.x, y: c.y, color: HADES.GOLD_BRIGHT, label: '★圣匣' });
    }
    for (const a of (altars || [])) {
        if (!a.consumed) targets.push({ x: a.x, y: a.y, color: HADES.PURPLE, label: '◆祭坛' });
    }
    if (player.hp < player.maxHp * 0.88) {
        for (const h of (healthPacks || [])) {
            if (!h.collected && !h.expired) targets.push({ x: h.x, y: h.y, color: HADES.JADE_BRIGHT, label: '◆血包' });
        }
    }
    for (const tg of targets) {
        if (tg.x >= minX && tg.x <= maxX && tg.y >= minY && tg.y <= maxY) continue;
        const ix = Math.max(minX, Math.min(maxX, tg.x));
        const iy = Math.max(minY, Math.min(maxY, tg.y));
        const ang = Math.atan2(tg.y - iy, tg.x - ix);
        ctx.save();
        ctx.translate(ix, iy);
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -10);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = tg.color;
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(-7, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.font = `bold 13px ${font}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = HADES.INK;
        ctx.fillText(tg.label, 1, 20);
        ctx.fillStyle = tg.color;
        ctx.fillText(tg.label, 0, 19);
        ctx.restore();
    }
}
