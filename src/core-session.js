// Feed 与详情页共用的冥界割草核心会话实例：
//   - Feed 页开启自动风筝走位（autoPilot）与常驻三选一神赐恩典单击强化，首帧即有火爆割草战斗，零弹窗阻塞
//   - 切入详情页无缝继承同一局英雄等级、全部神装、击杀数、波次与云存档纪录，切换为玩家触摸虚拟摇杆自由走位 + 冥焰神怒主动大招 + 升级三选一面板
//   - 切回 Feed 无缝切回自动走位与单击神赐体验

import { CONFIG, Difficulty, GameState } from './config.js';
import { BOSSES, ENEMIES, PASSIVES, WEAPONS, WAVES } from './data.js';
import { Enemy, EnemyProjectile, ExpOrb, FloatingText, Particle, Player, findEnemyDef } from './entities.js';
import { Weapon } from './weapons.js';
import { AudioEngine } from './audio.js';
import { HapticEngine } from './haptics.js';
import { ShakeCamera } from './systems.js';
import { SpatialHash } from './spatial-hash.js';
import { Pool, resetFloatingText, resetParticle } from './pool.js';
import { EffectLayer } from './effects.js';
import { AchievementTracker } from './achievements.js';
import { accumulateTotals, createSurvivorArchive, recordHighScore } from './storage.js';
import {
    DEFAULT_STAGE_ID,
    getBossesFor,
    getStage,
    getStageModifiers,
    getWavesFor,
    listStages,
    pickWeighted
} from './stages.js';
import { HADES, blitRegion, getStageFloorTile } from './hades-art.js';
import {
    CHAOS_PACTS,
    ChaosAltar,
    HERO_ASPECTS,
    HealthPack,
    MIRROR_TALENTS,
    RelicChest,
    computeMetaBonuses,
    getHeroAspect,
    getItemSchool,
    getTalentCost,
    getWeaponSynergy,
    hasSynergyPassive,
    renderEncounterIndicators,
    rollChaosPacts
} from './roguelite.js';

export function buildUpgradePool(player) {
    const live = [];
    const maxed = [];
    const domId = player?.resonance?.dominantSchool?.id || player?.meta?.school || 'crimson';
    for (const weapon of Object.values(WEAPONS)) {
        const existing = player.weapons.find((w) => w.id === weapon.id);
        const sc = getItemSchool(weapon.id);
        const isMatch = sc.id === domId;
        if (existing) {
            const maxLv = weapon.evolveLevel || CONFIG.WEAPON_MAX_LEVEL;
            if (existing.level < maxLv - 1) {
                live.push({ type: 'weapon', data: weapon, weight: isMatch ? 1.85 : 1.2, schoolId: sc.id });
            } else if (existing.level === maxLv - 1) {
                // Lv.4 → Lv.5 超武合成：需持有对应羁绊被动，凑齐后大幅提升出现权重
                if (hasSynergyPassive(player, weapon.id)) {
                    live.push({ type: 'weapon', data: weapon, weight: 3.4, schoolId: sc.id });
                } else {
                    maxed.push({ type: 'weapon', data: weapon, schoolId: sc.id });
                }
            } else {
                maxed.push({ type: 'weapon', data: weapon, schoolId: sc.id });
            }
        } else if (player.weapons.length < CONFIG.MAX_WEAPONS) {
            const wgt = isMatch ? 1.55 : (player.weapons.length >= 2 ? 0.72 : 0.95);
            live.push({ type: 'weapon', data: weapon, weight: wgt, schoolId: sc.id });
        }
    }
    for (const passive of Object.values(PASSIVES)) {
        const existing = player.passives[passive.id];
        const sc = getItemSchool(passive.id);
        const isMatch = sc.id === domId;
        const isCatalyst = player.weapons.some((w) => getWeaponSynergy(w.id)?.passiveId === passive.id);
        const wgt = isCatalyst ? 2.3 : (isMatch ? 1.55 : 0.9);
        if (!existing) {
            if (Object.keys(player.passives).length < CONFIG.MAX_PASSIVES) {
                live.push({ type: 'passive', data: passive, weight: wgt, schoolId: sc.id });
            }
        } else if (existing.count < CONFIG.PASSIVE_MAX_STACK) {
            live.push({ type: 'passive', data: passive, weight: isCatalyst ? 2.0 : (isMatch ? 1.45 : 0.88), schoolId: sc.id });
        } else {
            maxed.push({ type: 'passive', data: passive, schoolId: sc.id });
        }
    }
    return { live, maxed };
}

export function rollUpgradeChoices(player, count = 3, excludeIds = null, preferDominant = false) {
    const { live, maxed } = buildUpgradePool(player);
    const out = [];
    const domId = player?.resonance?.dominantSchool?.id || player?.meta?.school || 'crimson';
    let filtered = excludeIds && excludeIds.size > 0
        ? live.filter((it) => !excludeIds.has(`${it.type}:${it.data.id}`))
        : live;
    if (preferDominant) {
        const domOnly = filtered.filter((it) => it.schoolId === domId);
        if (domOnly.length >= count) filtered = domOnly;
    }
    const pool = (filtered.length >= count ? filtered : live).slice();
    while (out.length < count && pool.length) {
        let totalW = 0;
        for (const it of pool) totalW += it.weight || 1;
        let roll = Math.random() * totalW;
        let idx = 0;
        for (let i = 0; i < pool.length; i++) {
            roll -= pool[i].weight || 1;
            if (roll <= 0) {
                idx = i;
                break;
            }
        }
        out.push(pool.splice(idx, 1)[0]);
    }
    const fallback = maxed.slice();
    while (out.length < count && fallback.length) {
        const idx = Math.floor(Math.random() * fallback.length);
        out.push({ ...fallback.splice(idx, 1)[0], maxedHeal: true });
    }
    return out;
}

export class SurvivorSession {
    constructor(onCloudUpdate) {
        this.archive = createSurvivorArchive(() => onCloudUpdate?.());
        this.audio = new AudioEngine(this.save.settings);
        this.haptics = new HapticEngine(this.save.settings);
        this.achievements = new AchievementTracker(this.save);
        this.spatial = new SpatialHash(CONFIG.SPATIAL_CELL_SIZE);
        this.camera = new ShakeCamera();
        this.effects = new EffectLayer();

        this.pools = {
            floatingText: new Pool(() => new FloatingText('', 0, 0, '#fff'), resetFloatingText, { maxSize: 180, prealloc: 24 }),
            particle: new Pool(() => new Particle(0, 0, '#fff'), resetParticle, { maxSize: 420, prealloc: 48 })
        };

        this.state = GameState.PLAYING;
        this.mode = 'feed'; // 'feed' | 'detail'
        this.gameTime = 0;
        this.kills = 0;
        this.boonCount = 0;
        this.enemies = [];
        this.projectiles = [];
        this.enemyProjectiles = [];
        this.expOrbs = [];
        this.particles = [];
        this.floatingTexts = [];
        this.mines = [];
        this.altars = [];
        this.chests = [];
        this.healthPacks = [];
        this.hazardZones = [];
        this.player = null;

        this._bossesSpawned = new Set();
        this._bossWarnedAt = new Set();
        this._spawnAccumulator = 0;
        this._altarTimer = 0;
        this._eliteTimer = 0;
        this._healthPackTimer = 14;
        this._hazardTimer = 6;
        this._campAnchorX = 0;
        this._campAnchorY = 0;
        this._campTimer = 0;
        this._pendingLevelUps = 0;
        this._coldTickAccum = 0;
        this._activeAltar = null;
        this._returnState = GameState.PLAYING;
        this.chaosFrenzyTimer = 0;
        this.hermesOverdriveTimer = 0;
        this.comboCount = 0;
        this.comboTimer = 0;
        this.comboMaxTimer = 4.8;
        this.comboTier = 0;
        this.maxCombo = 0;
        this.chaosPacts = CHAOS_PACTS;
        this.activeChaosChoices = [];

        this.stageId = this.save.settings.stage || DEFAULT_STAGE_ID;
        this.stageWaves = getWavesFor(this.stageId);
        this.stageBosses = getBossesFor(this.stageId);
        this.stageMods = getStageModifiers(this.stageId);
        this.currentWave = this.stageWaves[0] || WAVES[0];
        this.run = this.achievements.run;

        // 当前可供点选的 3 张奥林匹斯神赐卡（Feed 仅限点选 1 次并直接进局；详情页升级时展示，每次可免费刷新 1 次）
        this.feedBoons = [];
        this.detailLevelChoices = [];
        this.feedStarterPicked = false;
        this.feedRerollsLeft = 1;
        this.levelRerollsLeft = 0;
        this.bannerText = '';
        this.bannerTimer = 0;
        this.wrathCooldown = 0;
        this.wrathMaxCooldown = 14.5;
        this._lastResonanceTier = 0;
        this._autoAngle = 0.4;
        this._detailEntryGrace = 0;

        this.startNewRun();
    }

    get save() {
        return this.archive.data;
    }

    setSceneMode(mode) {
        this.mode = mode;
        if (mode === 'feed') {
            // Feed 页不弹阻塞层，若在详情页处于暂停/升级/圣殿/混沌契约定格态切回 Feed，平滑恢复实时战斗
            if (
                this.state === GameState.PAUSED ||
                this.state === GameState.LEVEL_UP ||
                this.state === GameState.SANCTUARY ||
                this.state === GameState.CHAOS_PACT
            ) {
                this.state = GameState.PLAYING;
            }
            if (this.state === GameState.GAMEOVER) {
                this.startNewRun();
            }
            if (this.feedBoons.length === 0 && this.player) {
                this.feedBoons = rollUpgradeChoices(this.player, 3);
            }
        } else if (mode === 'detail') {
            this._pendingLevelUps = 0;
            this._detailEntryGrace = 3.0;
            if (this.player && !this.player.dead) {
                this.player.hp = Math.max(this.player.hp, this.player.maxHp * 0.65);
                this.player.invincible = true;
                this.player.invincibleTimer = Math.max(this.player.invincibleTimer, 1.2);
            }
            if (this.state === GameState.LEVEL_UP) {
                this.state = GameState.PLAYING;
            }
        }
    }

    cycleStage() {
        const stages = listStages();
        const idx = stages.findIndex((s) => s.id === this.stageId);
        const next = stages[(idx + 1) % stages.length];
        this.stageId = next.id;
        this.save.settings.stage = next.id;
        this.archive.save();
        this.stageWaves = getWavesFor(this.stageId);
        this.stageBosses = getBossesFor(this.stageId);
        this.stageMods = getStageModifiers(this.stageId);
        this.showBanner(`已切换战区：${getStage(this.stageId).name}`, 2.0);
    }

    showBanner(text, duration = 2.4) {
        this.bannerText = text;
        this.bannerTimer = duration;
    }

    startNewRun() {
        this.state = GameState.PLAYING;
        this.gameTime = 0;
        this.kills = 0;
        this.enemies.length = 0;
        this.projectiles.length = 0;
        this.enemyProjectiles.length = 0;
        this.expOrbs.length = 0;
        this.particles.length = 0;
        this.floatingTexts.length = 0;
        this.mines.length = 0;
        this.altars.length = 0;
        this.chests.length = 0;
        this.healthPacks.length = 0;
        this.hazardZones.length = 0;
        this._bossesSpawned.clear();
        this._bossWarnedAt.clear();
        this._spawnAccumulator = 0;
        this._altarTimer = 25;
        this._eliteTimer = 22;
        this._healthPackTimer = 14;
        this._hazardTimer = 6;
        this._campAnchorX = 0;
        this._campAnchorY = 0;
        this._campTimer = 0;
        this._pendingLevelUps = 0;
        this._coldTickAccum = 0;
        this._activeAltar = null;
        this.chaosFrenzyTimer = 0;
        this.hermesOverdriveTimer = 0;
        this.comboCount = 0;
        this.comboTimer = 0;
        this.comboTier = 0;
        this.maxCombo = 0;
        this.activeChaosChoices = rollChaosPacts(3);
        this.wrathCooldown = 0;
        this.wrathMaxCooldown = 14.5;
        this.feedStarterPicked = false;
        this.feedRerollsLeft = 1;
        this.levelRerollsLeft = 0;

        this.stageId = this.save?.settings?.stage || DEFAULT_STAGE_ID;
        this.stageWaves = getWavesFor(this.stageId);
        this.stageBosses = getBossesFor(this.stageId);
        this.stageMods = getStageModifiers(this.stageId);
        this.currentWave = this.stageWaves[0] || WAVES[0];

        this.achievements.resetRun();
        this.run = this.achievements.run;
        this.run.passivesPicked = 0;
        this.run.maxedWeaponCount = 0;
        this.run.evolvedBefore = {};

        const metaBonuses = computeMetaBonuses(this.save?.meta);
        const aspect = metaBonuses.aspect;
        // 无限大地图原点出生（坐标无界）
        this.player = new Player(0, 0, metaBonuses);

        // 装备所选英雄化身的初始神兵与被动
        const weaponById = (id) => Object.values(WEAPONS).find((w) => w.id === id);
        const passiveById = (id) => Object.values(PASSIVES).find((p) => p.id === id);
        for (let i = 0; i < aspect.weapons.length; i++) {
            const def = weaponById(aspect.weapons[i]);
            if (!def) continue;
            const wp = new Weapon(def);
            const targetLv = (aspect.weaponLevels && aspect.weaponLevels[i]) || 1;
            for (let lv = 1; lv < targetLv; lv++) wp.levelUp(this.player);
            this.player.weapons.push(wp);
        }
        if (aspect.passive) {
            const pDef = passiveById(aspect.passive);
            if (pDef) this.player.addPassive(pDef);
        }
        // 「神恩眷顾」局外天赋：开局额外赠予随机被动神力（优先契合当前英雄流派）
        const passivePool = Object.values(PASSIVES);
        const matchPassives = passivePool.filter((p) => getItemSchool(p.id).id === aspect.school);
        for (let k = 0; k < (metaBonuses.startingBoons || 0); k++) {
            const src = matchPassives.length > 0 && Math.random() < 0.75 ? matchPassives : passivePool;
            const pick = src[Math.floor(Math.random() * src.length)];
            if (pick) this.player.addPassive(pick);
        }
        this.player.recalculateStats();
        this._lastResonanceTier = this.player.resonance?.tier || 0;

        // 首帧生成适量近场魔物与晶球，保证 Feed 首屏第 1 帧呈现战斗，同时压低开局免费经验，需走位猎杀才能升级
        const initTypes = [ENEMIES.BAT, ENEMIES.SKELETON, ENEMIES.ZOMBIE];
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 + 0.2;
            const dist = 245 + (i % 3) * 65;
            const def = initTypes[i % initTypes.length];
            this.enemies.push(new Enemy(this.player.x + Math.cos(a) * dist, this.player.y + Math.sin(a) * dist, def, 1, 1));
        }
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2;
            this.expOrbs.push(new ExpOrb(this.player.x + Math.cos(a) * 170, this.player.y + Math.sin(a) * 170, 12));
        }
        // 开局附近预放 1 枚冥泉血包，便于玩家在无限地图中快速体验血包拾取与专属音效
        this.healthPacks.push(new HealthPack(this.player.x + 185, this.player.y - 135));
        this.spatial.insertAll(this.enemies);
        // 首帧预触发一道冥焰新月斩弧，让首屏静态截图即具备极具张力的哈迪斯刀光构图
        this.effects.weapons.addSlash(this.player.x, this.player.y, 108, -0.55, 1.45, HADES.CRIMSON_BRIGHT, false);

        this.feedBoons = rollUpgradeChoices(this.player, 3);
        this.detailLevelChoices = [];
        this.audio.startMusic();
    }

    onPlayerLevelUp(count) {
        this._pendingLevelUps += count;
        this.audio.levelVoice();
        this.effects.levelUp(this.player.x, this.player.y);
        this.haptics.levelUp();
        if (this.mode === 'feed') {
            // Feed 页不弹遮罩中断战斗，刷新底部三选一神赐卡并给出金光波纹提示
            this._pendingLevelUps = 0;
            this.feedBoons = rollUpgradeChoices(this.player, 3);
            this.showBanner(`突破 Lv.${this.player.level} · 单击神赐卡觉醒新神力`, 2.2);
        }
    }

    _openDetailLevelUp() {
        if (this._pendingLevelUps <= 0) return;
        this._pendingLevelUps--;
        this.levelRerollsLeft = 1;
        this.detailLevelChoices = rollUpgradeChoices(this.player, 3);
        if (this.detailLevelChoices.length === 0) {
            this.player.heal(35);
            return;
        }
        this.state = GameState.LEVEL_UP;
    }

    rerollFeedBoons() {
        if (!this.player || this.feedStarterPicked || this.feedRerollsLeft <= 0) {
            this.showBanner(this.feedStarterPicked ? '本局开局技能已选定，点击直接继续战斗' : '本次开局已刷新过技能', 1.6);
            return false;
        }
        this.audio.unlock();
        this.feedRerollsLeft--;
        const prevIds = new Set((this.feedBoons || []).map((c) => `${c.type}:${c.data.id}`));
        this.feedBoons = rollUpgradeChoices(this.player, 3, prevIds);
        this.audio.pickup();
        this.effects.pulses.emit(this.player.x, this.player.y, '72,202,228', 110);
        this.showBanner('已刷新开局神赐（剩余 0 次）', 1.6);
        return true;
    }

    rerollDetailLevelChoices() {
        if (!this.player || this.state !== GameState.LEVEL_UP || this.levelRerollsLeft <= 0) {
            this.showBanner('本次升级已刷新过技能', 1.5);
            return false;
        }
        this.audio.unlock();
        this.levelRerollsLeft--;
        const prevIds = new Set((this.detailLevelChoices || []).map((c) => `${c.type}:${c.data.id}`));
        this.detailLevelChoices = rollUpgradeChoices(this.player, 3, prevIds);
        this.audio.pickup();
        this.showBanner('已刷新本次升级技能（剩余 0 次）', 1.6);
        return true;
    }

    // Feed 单击神赐卡（每局仅限 1 次并直接进局） 或 详情页选择升级卡
    pickBoon(choice, fromFeed = false) {
        if (!this.player || !choice) return false;
        if (fromFeed && this.feedStarterPicked) return false;
        this.audio.unlock();
        let evolvedJustNow = false;
        if (choice.maxedHeal) {
            this.player.heal(20);
            this.createFloatingText('+20 冥泉治愈', this.player.x, this.player.y - 38, HADES.JADE_BRIGHT, { crit: true });
        } else if (choice.type === 'weapon') {
            const existing = this.player.weapons.find((w) => w.id === choice.data.id);
            if (existing) {
                const wasEvolved = existing.isEvolved();
                existing.levelUp(this.player);
                if (!wasEvolved && existing.isEvolved()) {
                    evolvedJustNow = true;
                    this.achievements.onWeaponMaxed();
                    this.run.maxedWeaponCount = (this.run.maxedWeaponCount || 0) + 1;
                    this.effects.weapons.addPillar(this.player.x, this.player.y, 70, 420, HADES.PURPLE);
                    this.showBanner(`★ 羁绊超武觉醒：${existing.def.evolveName || existing.name} ★`, 2.8);
                }
                existing.cooldown = 0;
            } else {
                const nw = new Weapon(choice.data);
                nw.cooldown = 0;
                this.player.weapons.push(nw);
            }
            this.player.recalculateStats();
            this.createFloatingText(`${choice.data.name}!`, this.player.x, this.player.y - 44, HADES.GOLD_BRIGHT, { crit: true });
        } else {
            this.player.addPassive(choice.data);
            this.run.passivesPicked = (this.run.passivesPicked || 0) + 1;
            this.createFloatingText(`${choice.data.name} UP!`, this.player.x, this.player.y - 44, HADES.JADE_BRIGHT, { crit: true });
            // 补齐被动时检查是否有 Lv.5 武器立刻解锁羁绊超武
            for (const wp of this.player.weapons) {
                const was = wp.isEvolved();
                if (!was && wp.checkEvolution(this.player)) {
                    evolvedJustNow = true;
                    this.effects.weapons.addPillar(this.player.x, this.player.y, 70, 420, HADES.PURPLE);
                    this.showBanner(`★ 羁绊超武觉醒：${wp.def.evolveName || wp.name} ★`, 2.8);
                }
            }
            this.player.recalculateStats();
        }

        // 检测流派共鸣阶数突破（I阶 / II阶 / III阶宗师）
        const res = this.player.resonance;
        const newTier = res?.tier || 0;
        if (newTier > (this._lastResonanceTier || 0) && res?.dominantSchool) {
            this._lastResonanceTier = newTier;
            const roman = ['I', 'II', 'III'][newTier - 1] || 'I';
            const dmgPct = ['+22%', '+52%', '+95%'][newTier - 1] || '+22%';
            this.effects.weapons.addPillar(this.player.x, this.player.y, 62, 390, res.dominantSchool.color);
            this.createFloatingText(`${res.dominantSchool.name}${roman}阶!`, this.player.x, this.player.y - 66, res.dominantSchool.color, { crit: true });
            if (!evolvedJustNow) {
                this.showBanner(`★ 流派共鸣觉醒：${res.dominantSchool.name} ${roman}阶（同系伤害${dmgPct}）★`, 2.6);
            }
        }

        this.boonCount++;
        this.audio.levelVoice();
        this.haptics.levelUp();
        this.effects.levelUp(this.player.x, this.player.y);
        // 赐福瞬间微幅震退贴身魔物防止选完牌暴毙，不再直接高伤白送清屏
        this.effects.weapons.addSlash(this.player.x, this.player.y, 118, 0, Math.PI * 2, HADES.GOLD_BRIGHT, true);
        for (const e of this.spatial.queryRect(this.player.x, this.player.y, 135)) {
            if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 135) {
                e.takeDamage(4 * this.player.getDamageMult(), this.player.x, this.player.y);
            }
        }

        if (fromFeed) {
            this.feedStarterPicked = true;
            this.feedRerollsLeft = 0;
        } else {
            this.detailLevelChoices = [];
            this.levelRerollsLeft = 0;
            this.state = GameState.PLAYING;
            if (this._pendingLevelUps > 0) {
                this._openDetailLevelUp();
            }
        }
        this._syncBestRecord();
        return true;
    }

    // 详情页左上主动大招：冥焰神怒（冥王八角血阵 + 双重 360° 炎刃 + 错峰震波 + 天降神雷）
    castStyxWrath() {
        if (!this.player || this.state !== GameState.PLAYING || this.wrathCooldown > 0) return false;
        this.audio.unlock();
        this.wrathCooldown = this.wrathMaxCooldown;
        const aspectId = this.player.meta?.aspect?.id || 'zagreus';
        const isNailongWrath = aspectId === 'zagreus';
        const isBallWrath = aspectId === 'juggernaut';
        const r = (isNailongWrath ? 275 : (isBallWrath ? 265 : 215)) * this.player.getAreaMult();
        const resTier = this.player.resonance?.tier || 0;
        const dmg = (14 + this.player.level * 3.2 + resTier * 9) * this.player.getDamageMult() * (isNailongWrath ? 1.25 : 1);
        this.player.invincible = true;
        this.player.invincibleTimer = Math.max(this.player.invincibleTimer, 0.45);

        this.effects.weapons.addPillar(this.player.x, this.player.y, 76, 420, isBallWrath ? '#ff8c42' : HADES.CRIMSON_BRIGHT);
        const pillarCount = isBallWrath ? 8 : 4;
        for (let k = 0; k < pillarCount; k++) {
            const ang = (k / pillarCount) * Math.PI * 2 + 0.4;
            this.effects.weapons.addPillar(
                this.player.x + Math.cos(ang) * (r * 0.56),
                this.player.y + Math.sin(ang) * (r * 0.56),
                isBallWrath ? 32 : 36,
                280,
                isBallWrath ? '#ffd166' : HADES.GOLD_BRIGHT
            );
        }
        if (isNailongWrath) {
            // 奶龙神威联动：四向金焰十字斩
            for (let k = 0; k < 4; k++) {
                const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
                this.effects.weapons.addSlash(this.player.x, this.player.y, r * 0.96, a - 0.52, 1.04, HADES.GOLD_BRIGHT, true);
            }
            this.createFloatingText('★ 奶龙神威！', this.player.x, this.player.y - 78, HADES.GOLD_BRIGHT, { crit: true });
        } else if (isBallWrath) {
            // 篮球流联动：全屏橙金灌篮震波
            this.effects.pulses.emit(this.player.x, this.player.y, '255,140,66', r * 1.18);
            this.createFloatingText('★ 灌篮震波！', this.player.x, this.player.y - 78, '#ffd166', { crit: true });
        }
        this.effects.ground.emit(this.player.x, this.player.y, r * 0.80, isBallWrath ? '#ff8c42' : HADES.CRIMSON_BRIGHT, 'wrath', 0.92);
        this.effects.weapons.addSlash(this.player.x, this.player.y, r * 0.92, 0, Math.PI * 2, isBallWrath ? '#ff8c42' : HADES.CRIMSON_BRIGHT, true);
        this.effects.weapons.addSlash(this.player.x, this.player.y, r * 0.58, Math.PI * 0.5, Math.PI * 2, HADES.GOLD_BRIGHT, true);
        this.effects.pulses.emit(this.player.x, this.player.y, isBallWrath ? '255,140,66' : '230,57,70', r);
        this.effects.schedule(0.10, () => {
            if (!this.player || this.player.dead) return;
            this.effects.pulses.emit(this.player.x, this.player.y, '244,196,78', r * 1.08);
        });
        this.effects.schedule(0.22, () => {
            if (!this.player || this.player.dead) return;
            this.effects.pulses.emit(this.player.x, this.player.y, '255,248,231', r * 0.85);
        });
        this.effects.flash.flash(isBallWrath ? '255,140,66' : '230,57,70', 0.30, 3.2);
        this.createParticles(this.player.x, this.player.y, isBallWrath ? '#ff8c42' : HADES.CRIMSON_BRIGHT, 20);
        this.createParticles(this.player.x, this.player.y, HADES.GOLD_BRIGHT, 12);
        this.shake(0.55);
        this.audio.castWrath();
        this.haptics.bossSpawn();
        this.createFloatingText('冥焰神怒!', this.player.x, this.player.y - 48, HADES.CRIMSON_BRIGHT, { crit: true });

        let hitCount = 0;
        for (const e of this.spatial.queryRect(this.player.x, this.player.y, r)) {
            if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= r) {
                e.takeDamage(dmg, this.player.x, this.player.y);
                e.applyKnockback(this.player.x, this.player.y, isBallWrath ? 220 : 135);
                if (hitCount < 8) {
                    this.effects.weapons.addBolt(e.x + (Math.random() - 0.5) * 40, e.y - 230, e.x, e.y, HADES.GOLD_BRIGHT);
                    this.effects.hit(e.x, e.y, HADES.CRIMSON_BRIGHT, true);
                }
                hitCount++;
            }
        }
        return true;
    }

    togglePause() {
        if (this.state === GameState.PLAYING) {
            this.state = GameState.PAUSED;
        } else if (this.state === GameState.PAUSED || this.state === GameState.SANCTUARY) {
            this.state = GameState.PLAYING;
        }
    }

    openSanctuary() {
        if (this.state === GameState.SANCTUARY) {
            this.state = this._returnState === GameState.GAMEOVER ? GameState.GAMEOVER : GameState.PLAYING;
            return;
        }
        this._returnState = this.state === GameState.GAMEOVER ? GameState.GAMEOVER : GameState.PLAYING;
        this.state = GameState.SANCTUARY;
    }

    closeSanctuary(restartWithAspect = false) {
        if (restartWithAspect) {
            this.startNewRun();
            this.setSceneMode('detail');
            this.showBanner(`化身降临：${getHeroAspect(this.save.meta.selectedAspect).name}`, 2.2);
            return;
        }
        this.state = this._returnState === GameState.GAMEOVER ? GameState.GAMEOVER : GameState.PLAYING;
    }

    addSoulShards(baseAmount, showText = true) {
        this.save.meta ??= { soulShards: 0, totalShardsEarned: 0, selectedAspect: 'zagreus', unlockedAspects: { zagreus: true, artemis: true }, talents: {} };
        const mult = computeMetaBonuses(this.save.meta).soulMult || 1;
        const gained = Math.max(1, Math.round(baseAmount * mult));
        this.save.meta.soulShards = (this.save.meta.soulShards || 0) + gained;
        this.save.meta.totalShardsEarned = (this.save.meta.totalShardsEarned || 0) + gained;
        if (showText && this.player) {
            this.createFloatingText(`+${gained} 冥魂`, this.player.x, this.player.y - 52, '#d8a6ff', { crit: true });
        }
        this.archive.save();
        return gained;
    }

    selectOrUnlockAspect(aspectId) {
        const aspect = getHeroAspect(aspectId);
        const meta = this.save.meta;
        meta.unlockedAspects ??= { zagreus: true, artemis: true };
        if (!meta.unlockedAspects[aspect.id]) {
            if ((meta.soulShards || 0) < aspect.cost) {
                this.showBanner(`冥魂不足，解锁「${aspect.name}」需 ${aspect.cost} 冥魂`, 1.8);
                return false;
            }
            meta.soulShards -= aspect.cost;
            meta.unlockedAspects[aspect.id] = true;
        }
        meta.selectedAspect = aspect.id;
        this.archive.save();
        this.audio.levelUp();
        this.showBanner(`已选定化身：${aspect.name}（可重开立即出战）`, 2.0);
        return true;
    }

    upgradeMirrorTalent(talentId) {
        const talent = MIRROR_TALENTS.find((t) => t.id === talentId);
        if (!talent) return false;
        const meta = this.save.meta;
        meta.talents ??= {};
        const cur = Number(meta.talents[talentId]) || 0;
        if (cur >= talent.maxLevel) {
            this.showBanner(`「${talent.name}」已升至满级`, 1.6);
            return false;
        }
        const cost = getTalentCost(talent, cur);
        if ((meta.soulShards || 0) < cost) {
            this.showBanner(`冥魂不足，升级需 ${cost} 冥魂`, 1.6);
            return false;
        }
        meta.soulShards -= cost;
        meta.talents[talentId] = cur + 1;
        this.archive.save();
        if (this.player && !this.player.dead) {
            this.player.applyMetaBonuses(computeMetaBonuses(meta));
        }
        this.audio.levelUp();
        this.showBanner(`★ 圣镜强化：${talent.name} Lv.${cur + 1} ★`, 1.8);
        return true;
    }

    onDeathDefiance() {
        this.audio.explosion();
        this.haptics.bossSpawn();
        this.shake(0.65);
        this.effects.weapons.addPillar(this.player.x, this.player.y, 72, 420, HADES.GOLD_BRIGHT);
        this.effects.pulses.emit(this.player.x, this.player.y, '244,196,78', 260);
        this.effects.flash.flash('244,196,78', 0.35, 2.5);
        this.createFloatingText('★ 死里逃生! ★', this.player.x, this.player.y - 54, HADES.GOLD_BRIGHT, { crit: true });
        this.showBanner('★ 不死冥契触发 · 锁血复生清屏 ★', 2.4);
        for (const e of this.spatial.queryRect(this.player.x, this.player.y, 260)) {
            if (Math.hypot(e.x - this.player.x, e.y - this.player.y) <= 260) {
                e.takeDamage(32, this.player.x, this.player.y);
            }
        }
    }

    applyChaosPact(pactId) {
        if (this._activeAltar) {
            this._activeAltar.consumed = true;
            this._activeAltar = null;
        }
        const p = this.player;
        if (!p) {
            this.state = GameState.PLAYING;
            return;
        }
        this.audio.unlock();
        this.audio.altar();
        if (pactId === 'blood_awaken') {
            const costHp = Math.max(1, Math.floor(p.hp * 0.35));
            p.hp = Math.max(1, p.hp - costHp);
            const domId = p.resonance?.dominantSchool?.id || p.meta?.school || 'crimson';
            const domWps = p.weapons.filter((w) => getItemSchool(w.id).id === domId && w.level < CONFIG.WEAPON_MAX_LEVEL);
            const anyWps = p.weapons.filter((w) => w.level < CONFIG.WEAPON_MAX_LEVEL);
            const candPool = domWps.length > 0 ? domWps : (anyWps.length > 0 ? anyWps : p.weapons);
            const wp = candPool[Math.floor(Math.random() * candPool.length)];
            const upSteps = (p.resonance?.tier || 0) >= 2 ? 2 : 1;
            if (wp) {
                for (let k = 0; k < upSteps; k++) {
                    if (wp.level < CONFIG.WEAPON_MAX_LEVEL) wp.levelUp(p);
                }
                p.recalculateStats();
                this._lastResonanceTier = Math.max(this._lastResonanceTier || 0, p.resonance?.tier || 0);
                this.showBanner(`★ 血肉献祭：${wp.name} 升至 Lv.${wp.level} ★`, 2.6);
            }
            this.effects.weapons.addPillar(p.x, p.y, 68, 400, HADES.CRIMSON_BRIGHT);
            this.effects.pulses.emit(p.x, p.y, '230,57,70', 230);
            for (const e of this.spatial.queryRect(p.x, p.y, 220)) {
                if (Math.hypot(e.x - p.x, e.y - p.y) <= 220) {
                    e.takeDamage(22 * p.getDamageMult(), p.x, p.y);
                    this.effects.weapons.addBolt(e.x, e.y - 200, e.x, e.y, HADES.CRIMSON_BRIGHT);
                }
            }
        } else if (pactId === 'chaos_frenzy') {
            this.chaosFrenzyTimer = 18;
            p.chaosDamageMult = 1.45;
            const gained = this.addSoulShards(22, true);
            this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.PURPLE);
            this.showBanner(`★ 混沌狂潮 18s：伤害+45% · 获 +${gained} 冥魂 ★`, 2.8);
        } else if (pactId === 'fate_roulette') {
            if (Math.random() < 0.55) {
                p.hp = p.maxHp;
                p.chaosCooldownMult = Math.max(0.6, (p.chaosCooldownMult || 1) * 0.90);
                this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.GOLD_BRIGHT);
                this.showBanner('★ 命运垂青：生命全满 + 全冷却永久 -10% ★', 2.8);
            } else {
                p.hp = Math.max(1, p.hp - 14);
                const gained = this.addSoulShards(30, true);
                for (const o of this.expOrbs) {
                    o.magnetSpeed = 620;
                    o.x = p.x + (o.x - p.x) * 0.25;
                    o.y = p.y + (o.y - p.y) * 0.25;
                }
                this.effects.weapons.addBolt(p.x, p.y - 240, p.x, p.y, HADES.PURPLE);
                this.showBanner(`★ 雷罚换福：-14血，全图吸球 + ${gained} 冥魂 ★`, 2.8);
            }
        } else if (pactId === 'glass_blade') {
            p.chaosMaxHpMult = Math.max(0.45, (p.chaosMaxHpMult || 1) * 0.85);
            p.permChaosDmgMult = (p.permChaosDmgMult || 1) * 1.24;
            p.recalculateStats();
            this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.CRIMSON_BRIGHT);
            this.showBanner('★ 修罗魔刃：生命上限-15% · 本局伤害永久+24% ★', 2.8);
        } else if (pactId === 'thunder_wrath') {
            p.hp = Math.max(1, p.hp - Math.max(1, Math.floor(p.hp * 0.20)));
            const targets = this.spatial.queryRect(p.x, p.y, 360).slice(0, 8);
            const boltDmg = 42 * p.getDamageMult();
            for (const e of targets) {
                e.takeDamage(boltDmg, p.x, p.y);
                this.effects.weapons.addPillar(e.x, e.y, 44, 320, HADES.ICE);
                this.effects.weapons.addBolt(e.x, e.y - 230, e.x, e.y, HADES.GOLD_BRIGHT);
            }
            this.effects.pulses.emit(p.x, p.y, '72,202,228', 260);
            p.gainExp(Math.max(1, p.expToNext - p.exp + 1), this);
            this.showBanner('★ 天谴雷暴：8道神雷清场 + 直升 1 级 ★', 2.6);
        } else if (pactId === 'hermes_overdrive') {
            p.hp = Math.max(1, p.hp - 12);
            this.hermesOverdriveTimer = 20;
            p.overdriveSpeedMult = 1.35;
            p.overdriveCooldownMult = 0.76;
            this.effects.weapons.addPillar(p.x, p.y, 60, 360, HADES.GOLD_BRIGHT);
            this.showBanner('★ 疾风魔契 20s：移速+35% · 武器冷却-24% ★', 2.8);
        } else if (pactId === 'titan_aegis') {
            p.chaosSpeedMult = Math.max(0.65, (p.chaosSpeedMult || 1) * 0.93);
            p.chaosFlatHp = (p.chaosFlatHp || 0) + 26;
            p.chaosArmor = (p.chaosArmor || 0) + 2;
            p.recalculateStats();
            p.heal(26);
            this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.JADE_BRIGHT);
            this.showBanner('★ 泰坦石肤：生命上限+26 · 护甲+2 · 回血26 ★', 2.8);
        } else if (pactId === 'soul_vortex') {
            const { hpMult, dmgMult } = this._computeDifficultyMults();
            const pick = this.currentWave.pool[Math.floor(Math.random() * this.currentWave.pool.length)] || 'skeleton';
            const def = findEnemyDef(pick) || ENEMIES.SKELETON;
            const ang = Math.random() * Math.PI * 2;
            this.enemies.push(new Enemy(p.x + Math.cos(ang) * 310, p.y + Math.sin(ang) * 310, def, hpMult, dmgMult, { elite: true }));
            for (const o of this.expOrbs) {
                o.magnetSpeed = 660;
                o.x = p.x + (o.x - p.x) * 0.22;
                o.y = p.y + (o.y - p.y) * 0.22;
            }
            for (const h of this.healthPacks) {
                h.magnetSpeed = 520;
            }
            const gained = this.addSoulShards(26, true);
            this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.PURPLE);
            this.showBanner(`★ 噬魂漩涡：全图吸球吸药 + ${gained}冥魂 · 精英来袭 ★`, 2.8);
        } else if (pactId === 'crimson_spring') {
            this.wrathCooldown = Math.max(this.wrathCooldown, 16);
            p.hp = p.maxHp;
            this.healthPacks.push(new HealthPack(p.x - 140, p.y));
            this.healthPacks.push(new HealthPack(p.x + 140, p.y));
            this.effects.weapons.addPillar(p.x, p.y, 64, 380, HADES.JADE_BRIGHT);
            this.showBanner('★ 冥泉血宴：生命全满 + 涌出 2 枚血包 ★', 2.8);
        } else {
            p.heal(15);
            const gained = this.addSoulShards(8, true);
            this.showBanner(`稳健汲魂：回复 +15 生命，获 +${gained} 冥魂`, 2.2);
        }
        this.state = GameState.PLAYING;
    }

    // Feed 自动风筝走位 AI：搜集冥魂晶球、风筝过近魔物、防止撞边界
    _computeAutoPilotVector(dt) {
        const p = this.player;
        this._autoAngle += dt * 0.65;
        let vx = Math.cos(this._autoAngle) * 0.45;
        let vy = Math.sin(this._autoAngle * 0.8) * 0.45;

        // 避让过近魔物
        let repelX = 0;
        let repelY = 0;
        for (const e of this.spatial.queryRect(p.x, p.y, 130)) {
            const dx = p.x - e.x;
            const dy = p.y - e.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < 125) {
                const w = (125 - d) / 125;
                repelX += (dx / d) * w * 1.8;
                repelY += (dy / d) * w * 1.8;
            }
        }

        // 吸引附近经验晶球
        let orbX = 0;
        let orbY = 0;
        let bestOrbD = 240;
        for (const o of this.expOrbs) {
            const d = Math.hypot(o.x - p.x, o.y - p.y);
            if (d < bestOrbD && d > 8) {
                bestOrbD = d;
                orbX = (o.x - p.x) / d;
                orbY = (o.y - p.y) / d;
            }
        }

        // 低血时优先趋近附近冥泉血包（无限地图自由巡航，无中心拉拽）
        if (p.hp < p.maxHp * 0.75) {
            let bestHpD = 320;
            let hpX = 0;
            let hpY = 0;
            for (const h of this.healthPacks) {
                if (h.collected || h.expired) continue;
                const d = Math.hypot(h.x - p.x, h.y - p.y);
                if (d < bestHpD && d > 8) {
                    bestHpD = d;
                    hpX = (h.x - p.x) / d;
                    hpY = (h.y - p.y) / d;
                }
            }
            vx += hpX * 1.1;
            vy += hpY * 1.1;
        }

        vx += repelX + orbX * 0.85;
        vy += repelY + orbY * 0.85;

        const len = Math.hypot(vx, vy);
        if (len > 1e-3) {
            return { x: (vx / len) * 0.82, y: (vy / len) * 0.82 };
        }
        return { x: 0, y: 0 };
    }

    update(dt, manualMoveVec = null) {
        this.effects.update(dt);
        if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - dt);
        if (this.wrathCooldown > 0) this.wrathCooldown = Math.max(0, this.wrathCooldown - dt);
        if (this._detailEntryGrace > 0) this._detailEntryGrace = Math.max(0, this._detailEntryGrace - dt);

        if (this.state !== GameState.PLAYING) return;

        this.gameTime += dt;
        if (this.chaosFrenzyTimer > 0) {
            this.chaosFrenzyTimer = Math.max(0, this.chaosFrenzyTimer - dt);
            if (this.chaosFrenzyTimer <= 0 && this.player) {
                this.player.chaosDamageMult = 1;
            }
        }
        if (this.hermesOverdriveTimer > 0) {
            this.hermesOverdriveTimer = Math.max(0, this.hermesOverdriveTimer - dt);
            if (this.hermesOverdriveTimer <= 0 && this.player) {
                this.player.overdriveSpeedMult = 1;
                this.player.overdriveCooldownMult = 1;
            }
        }
        if (this.comboTimer > 0) {
            this.comboTimer = Math.max(0, this.comboTimer - dt);
            if (this.comboTimer <= 0) {
                this.comboCount = 0;
                this._syncComboBuffs();
            }
        }
        const { hpMult, dmgMult, diff } = this._computeDifficultyMults();
        this.enemyDmgMult = dmgMult;
        this.currentWave = this._selectWave();

        // 先构建空间哈希供自动走位与武器索敌读取
        this.spatial.insertAll(this.enemies);

        const moveVec = this.mode === 'feed'
            ? this._computeAutoPilotVector(dt)
            : (manualMoveVec || { x: 0, y: 0 });

        this.player.update(dt, this, moveVec);

        // Feed 模式保底不死（半神冥血庇护，保持沉浸流爽感不卡结算页；详情页真实结算）
        if (this.mode === 'feed' && this.player.hp < this.player.maxHp * 0.28) {
            this.player.heal(dt * 22);
            this.player.dead = false;
        }

        if (this.player.dead) {
            this._triggerGameOver();
            return;
        }

        this._applyColdTick(dt);
        this.spatial.insertAll(this.enemies);

        this._updateEnemies(dt, hpMult, dmgMult);
        this._updateProjectiles(dt);
        this._updateEnemyProjectiles(dt);
        this._updateMines(dt);
        this._updateHazardZones(dt, dmgMult);
        this._updateExpOrbs(dt);
        this._updateEncounters(dt, hpMult, dmgMult);

        if (this.mode === 'detail' && this._pendingLevelUps > 0 && this._detailEntryGrace <= 0 && this.state === GameState.PLAYING) {
            this._openDetailLevelUp();
        }

        this._updateParticlesAndText(dt);
        const frenzyMult = this.chaosFrenzyTimer > 0 ? 1.75 : 1;
        this._spawnLogic(dt, hpMult, dmgMult, diff.spawnMult * frenzyMult);

        const unlocked = this.achievements.check(this);
        if (unlocked.length > 0) {
            this.achievements.takeToasts();
            this.audio.achievement();
            this.effects.achievement();
            this.showBanner(`★ 神谕解锁：${unlocked[0].name} ★`, 2.4);
            this.archive.save();
        }

        this.camera.update(dt, this.save.settings.screenShake);
    }

    _syncBestRecord() {
        const hs = this.save.highScore;
        let changed = false;
        if (this.kills > (hs.kills || 0)) {
            hs.kills = this.kills;
            changed = true;
        }
        if (this.gameTime > (hs.timeSurvived || 0)) {
            hs.timeSurvived = Math.floor(this.gameTime);
            changed = true;
        }
        if (this.player && this.player.level > (hs.level || 1)) {
            hs.level = this.player.level;
            changed = true;
        }
        if (changed) this.archive.save();
    }

    _triggerGameOver() {
        this.state = GameState.GAMEOVER;
        this.audio.death();
        this.haptics.gameOver();
        const entry = {
            kills: this.kills,
            timeSurvived: Math.floor(this.gameTime),
            level: this.player.level,
            date: Date.now(),
            weapons: this.player.weapons.map((w) => w.id),
            stage: this.stageId
        };
        recordHighScore(this.save, entry);
        accumulateTotals(this.save, {
            kills: this.kills,
            gameTime: Math.floor(this.gameTime),
            bossKills: Object.keys(this.run.bossesDefeated || {}).length
        });
        const bonusShards = Math.max(4, Math.floor(this.kills * 0.4 + this.gameTime * 0.25));
        this.addSoulShards(bonusShards, false);
        this.archive.save();
    }

    _computeDifficultyMults() {
        const diff = Difficulty[(this.save.settings.difficulty || 'normal').toUpperCase()] || Difficulty.NORMAL;
        const mins = this.gameTime / 60;
        const hpTimeDiff = 1 + mins * 0.62 + Math.pow(mins, 2.05) * 0.34;
        const dmgTimeDiff = 1 + mins * 0.40 + Math.pow(mins, 1.55) * 0.11;
        const stageHpMult = this.stageMods?.enemyHpMult ?? 1;
        // 动态满级反制：超武进化与高等级后怪物持续增强，避免满级后站桩无脑过关
        const weapons = this.player?.weapons || [];
        let evolvedCount = 0;
        let maxedCount = 0;
        for (const w of weapons) {
            if (w.isEvolved?.()) evolvedCount++;
            if ((w.level || 1) >= 5) maxedCount++;
        }
        const lv = this.player?.level || 1;
        const powerHpMult = 1 + evolvedCount * 0.30 + maxedCount * 0.08 + Math.max(0, lv - 10) * 0.05;
        const powerDmgMult = 1 + evolvedCount * 0.10 + Math.max(0, lv - 12) * 0.03;
        return {
            diff,
            hpMult: diff.hpMult * hpTimeDiff * stageHpMult * powerHpMult,
            dmgMult: diff.dmgMult * dmgTimeDiff * powerDmgMult
        };
    }

    // 反站桩天罚红圈 + 中后期/满级深渊赤雷轰炸（逼迫走位躲红圈，无法靠武器清掉）
    _updateHazardZones(dt, dmgMult) {
        const p = this.player;
        if (!p || p.dead) return;

        // 1) 更新并引爆已有预警红圈
        for (let i = this.hazardZones.length - 1; i >= 0; i--) {
            const hz = this.hazardZones[i];
            hz.timer -= dt;
            if (hz.timer <= 0) {
                this.effects.weapons.addPillar(hz.x, hz.y, hz.radius * 0.72, 360, HADES.CRIMSON_BRIGHT);
                this.effects.pulses.emit(hz.x, hz.y, '230,57,70', hz.radius * 1.05);
                this.effects.ground.emit(hz.x, hz.y, hz.radius * 0.85, HADES.CRIMSON_BRIGHT, 'fire', 0.75);
                this.createParticles(hz.x, hz.y, HADES.CRIMSON_BRIGHT, 14);
                this.createParticles(hz.x, hz.y, HADES.GOLD_BRIGHT, 8);
                if (Math.hypot(p.x - hz.x, p.y - hz.y) <= hz.radius + p.size * 0.45) {
                    p.takeDamage(hz.damage, this);
                    this.createFloatingText(hz.antiCamp ? '站桩天罚!' : '赤雷重击!', p.x, p.y - 46, HADES.CRIMSON_BRIGHT, { crit: true });
                    this.shake(0.32);
                }
                this.audio.explosion();
                this.hazardZones.splice(i, 1);
            }
        }

        // Feed 自动托管模式不刷惩罚红圈，仅在玩家亲手操控的详情页启用
        if (this.mode !== 'detail') return;

        // 2) 反站桩检测（22s 后生效）：持续停留在 30px 半径内超 2.4s 脚下必落赤雷
        if (this.gameTime >= 22) {
            if (Math.hypot(p.x - this._campAnchorX, p.y - this._campAnchorY) > 30) {
                this._campAnchorX = p.x;
                this._campAnchorY = p.y;
                this._campTimer = 0;
            } else {
                this._campTimer += dt;
                if (this._campTimer >= 2.4 && this.hazardZones.length < 8) {
                    this._campTimer = 0.9; // 仍不走位则每 1.5s 连环落雷
                    this.hazardZones.push({
                        x: p.x,
                        y: p.y,
                        radius: 82,
                        timer: 1.12,
                        maxTimer: 1.12,
                        damage: Math.round(28 * dmgMult),
                        antiCamp: true
                    });
                    this.showBanner('⚠ 站桩锁定 · 速移躲避天罚红圈！', 1.6);
                }
            }
        }

        // 3) 中后期 / 满级周期深渊赤雷封走位（42s 或 Lv.9 或拥有超武后启动）
        let evolvedCount = 0;
        let maxedCount = 0;
        for (const w of p.weapons) {
            if (w.isEvolved?.()) evolvedCount++;
            if ((w.level || 1) >= 5) maxedCount++;
        }
        const highPressure = this.gameTime >= 42 || p.level >= 9 || evolvedCount > 0 || maxedCount >= 2;
        if (!highPressure) return;

        this._hazardTimer -= dt;
        if (this._hazardTimer <= 0 && this.hazardZones.length < 7) {
            const intensity = Math.min(1, (this.gameTime - 42) / 150 + evolvedCount * 0.25 + Math.max(0, maxedCount - 1) * 0.14);
            this._hazardTimer = Math.max(1.65, 3.65 - intensity * 1.9);
            const burst = evolvedCount >= 2 || this.gameTime >= 150 ? 3 : (evolvedCount >= 1 || this.gameTime >= 90 ? 2 : 1);
            for (let b = 0; b < burst; b++) {
                let hx = p.x;
                let hy = p.y;
                if (b > 0) {
                    const ang = (Number.isFinite(p.moveAngle) ? p.moveAngle : Math.random() * Math.PI * 2) + (Math.random() - 0.5) * 1.5;
                    const dist = 95 + Math.random() * 125;
                    hx = p.x + Math.cos(ang) * dist;
                    hy = p.y + Math.sin(ang) * dist;
                }
                this.hazardZones.push({
                    x: hx,
                    y: hy,
                    radius: b === 0 ? 78 : 70,
                    timer: 1.32,
                    maxTimer: 1.32,
                    damage: Math.round(24 * dmgMult),
                    antiCamp: false
                });
            }
        }
    }

    _applyColdTick(dt) {
        const mods = this.stageMods;
        if (!mods || !mods.coldTickInterval || !this.player || this.player.dead) return;
        this._coldTickAccum += dt;
        while (this._coldTickAccum >= mods.coldTickInterval) {
            this._coldTickAccum -= mods.coldTickInterval;
            const dmg = mods.coldTickDamage || 1;
            const next = Math.max(1, this.player.hp - dmg);
            if (next < this.player.hp) {
                this.player.hp = next;
                this.createFloatingText(`-${dmg} 冥寒`, this.player.x, this.player.y - 36, HADES.ICE);
            }
        }
    }

    _updateEnemies(dt, hpMult, dmgMult) {
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            e.update(dt, this);
            const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
            if (d < e.size + this.player.size && !this.player.invincible) {
                this.player.takeDamage(e.damage, this);
                this.createFloatingText(`-${Math.round(e.damage)}`, this.player.x, this.player.y - 32, HADES.CRIMSON_BRIGHT);
            }
            if (e.hp <= 0) {
                this._onEnemyKilled(e, hpMult, dmgMult);
                this.enemies.splice(i, 1);
                continue;
            }
            if (d > CONFIG.DESPAWN_RADIUS && !e.boss) {
                this.enemies.splice(i, 1);
            } else if (e.boss && d > 1150) {
                // 无限地图 Boss 追猎迁跃，防止玩家直线狂奔把领主永久甩在身后
                const ang = Math.random() * Math.PI * 2;
                e.x = this.player.x + Math.cos(ang) * 390;
                e.y = this.player.y + Math.sin(ang) * 390;
                this.effects.pulses.emit(e.x, e.y, '157,78,221', 120);
            }
        }
    }

    _syncComboBuffs() {
        const c = this.comboCount || 0;
        const nextTier = c >= 40 ? 3 : (c >= 20 ? 2 : (c >= 8 ? 1 : 0));
        const prevTier = this.comboTier || 0;
        this.comboTier = nextTier;
        if (this.player) {
            this.player.comboDmgMult = nextTier === 3 ? 1.35 : (nextTier === 2 ? 1.20 : (nextTier === 1 ? 1.10 : 1));
            this.player.comboSpeedMult = nextTier === 3 ? 1.20 : (nextTier === 2 ? 1.12 : (nextTier === 1 ? 1.06 : 1));
            this.player.comboCooldownMult = nextTier === 3 ? 0.86 : (nextTier === 2 ? 0.93 : 1);
        }
        if (nextTier > prevTier && this.player && !this.player.dead) {
            const labels = ['', '疾刃', '狂战', '冥焰狂热'];
            const buffs = ['', '移速+6% 伤害+10%', '移速+12% 伤害+20% 冷却-7%', '移速+20% 伤害+35% 冷却-14%'];
            this.effects.pulses.emit(this.player.x, this.player.y, nextTier === 3 ? '244,196,78' : '255,107,53', 145 + nextTier * 22);
            if (nextTier === 3) {
                this.effects.weapons.addPillar(this.player.x, this.player.y, 62, 380, HADES.GOLD_BRIGHT);
                this.shake(0.32);
            }
            this.showBanner(`★ ${c} 连斩 · ${labels[nextTier]}（${buffs[nextTier]}）★`, 2.0);
        }
    }

    _onEnemyKilled(e, hpMult, dmgMult) {
        this.kills++;
        this.comboCount = (this.comboCount || 0) + 1;
        this.comboTimer = this.comboMaxTimer || 4.2;
        if (this.comboCount > (this.maxCombo || 0)) this.maxCombo = this.comboCount;
        this._syncComboBuffs();
        this.createParticles(e.x, e.y, e.color || HADES.CRIMSON_BRIGHT, e.boss ? 40 : 9);
        this.createParticles(e.x, e.y, HADES.GOLD_BRIGHT, e.boss ? 18 : 5);
        this.effects.hit(e.x, e.y, HADES.GOLD_BRIGHT, true);
        this.effects.pulses.emit(e.x, e.y, e.boss ? '244,196,78' : '230,57,70', e.boss ? 180 : 52);
        if (this.kills % 5 === 0) {
            this.effects.weapons.addPillar(e.x, e.y, 34, 240, HADES.GOLD_BRIGHT);
            this.effects.pulses.emit(e.x, e.y, '244,196,78', 95);
        }
        if (this.player && !this.player.dead) {
            if (this.player.resonance?.killHeal > 0) {
                this.player.heal(this.player.resonance.killHeal);
            }
            if (this.player.resonance?.crimsonNovaEvery6 && this.kills % 6 === 0) {
                const px = this.player.x;
                const py = this.player.y;
                this.effects.weapons.addSlash(px, py, 130, 0, Math.PI * 2, HADES.CRIMSON_BRIGHT, true);
                this.effects.pulses.emit(px, py, '230,57,70', 130);
                const novaDmg = 14 * this.player.getDamageMult();
                for (const ne of this.spatial.queryRect(px, py, 130)) {
                    if (ne !== e && Math.hypot(ne.x - px, ne.y - py) <= 130) {
                        ne.takeDamage(novaDmg, px, py);
                    }
                }
            }
            if (this.player.resonance?.infernoKillBlast > 0) {
                const br = this.player.resonance.infernoKillBlast >= 22 ? 96 : 74;
                const bDmg = this.player.resonance.infernoKillBlast * this.player.getDamageMult();
                this.effects.pulses.emit(e.x, e.y, '255,107,53', br);
                for (const ne of this.spatial.queryRect(e.x, e.y, br)) {
                    if (ne !== e && Math.hypot(ne.x - e.x, ne.y - e.y) <= br) {
                        ne.takeDamage(bDmg, e.x, e.y);
                    }
                }
            }
        }
        this.dropExp(e.x, e.y, e.expValue);
        if (this.kills % 10 === 0) {
            this.addSoulShards(3, true);
            this._syncBestRecord();
        }

        if (e.isElite) {
            this.chests.push(new RelicChest(e.x, e.y, false));
            this.showBanner('★ 紫冠精英伏诛 · 掉落遗物圣匣 ★', 2.2);
            this.audio.explosion();
        }
        // 战斗概率掉落冥泉血包（精英 42%，普通怪低血 5.5% / 满血 2%）
        if (this.healthPacks.length < 5 && this.player) {
            const dropRate = e.isElite ? 0.42 : (this.player.hp < this.player.maxHp * 0.85 ? 0.055 : 0.02);
            if (Math.random() < dropRate) {
                this.healthPacks.push(new HealthPack(e.x + (Math.random() - 0.5) * 24, e.y + (Math.random() - 0.5) * 24));
            }
        }

        if (e.boss) {
            this.shake(0.5);
            this.audio.explosion();
            this.chests.push(new RelicChest(e.x, e.y, true));
            this.achievements.onBossDefeated(e.id);
            this.showBanner(`★ 已讨伐：${e.type.name} · 掉落领主圣匣 ★`, 2.8);
            this._syncBestRecord();
        }
        if (e.splitter && e.type.splitInto) {
            const childDef = findEnemyDef(e.type.splitInto);
            if (childDef) {
                const n = e.type.splitCount || 2;
                for (let k = 0; k < n; k++) {
                    const a = (k / n) * Math.PI * 2;
                    this.enemies.push(new Enemy(e.x + Math.cos(a) * 16, e.y + Math.sin(a) * 16, childDef, hpMult, dmgMult));
                }
            }
        }
        this.audio.hit();
    }

    _updateProjectiles(dt) {
        for (let i = this.projectiles.length - 1; i >= 0; i--) {
            const p = this.projectiles[i];
            p.update(dt, this);
            if (p.shouldRemove) {
                this.projectiles.splice(i, 1);
                continue;
            }
            for (const enemy of this.spatial.queryRect(p.x, p.y, p.size + 36)) {
                if (p.hitEnemies.has(enemy)) continue;
                if (Math.hypot(p.x - enemy.x, p.y - enemy.y) < enemy.size + p.size) {
                    let dmg = p.damage;
                    const crit = Math.random() < this.player.getCritChance();
                    if (crit) dmg *= this.player.getCritMultiplier();
                    enemy.takeDamage(dmg, p.x - p.vx * 0.05, p.y - p.vy * 0.05);
                    p.hitEnemies.add(enemy);
                    if (enemy.hp > 0) {
                        this.createFloatingText(
                            crit ? `${Math.round(dmg)}!` : Math.round(dmg),
                            enemy.x,
                            enemy.y - 20,
                            crit ? HADES.GOLD_BRIGHT : HADES.IVORY,
                            { crit }
                        );
                    }
                    if (crit && this.save.settings.criticalFlash !== false) {
                        this.effects.criticalHit();
                    }
                    this.effects.hit(enemy.x, enemy.y, crit ? HADES.GOLD_BRIGHT : HADES.JADE_BRIGHT, crit || p.piercing);
                    this.createParticles(enemy.x, enemy.y, crit ? HADES.GOLD_BRIGHT : HADES.JADE_BRIGHT, 4);
                    if (!p.piercing || p.hitEnemies.size >= (p.maxHits || 99)) {
                        p.shouldRemove = true;
                        break;
                    }
                }
            }
        }
    }

    _updateEnemyProjectiles(dt) {
        for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
            const ep = this.enemyProjectiles[i];
            ep.update(dt, this);
            if (ep.shouldRemove) this.enemyProjectiles.splice(i, 1);
        }
    }

    _updateMines(dt) {
        for (let i = this.mines.length - 1; i >= 0; i--) {
            const m = this.mines[i];
            m.update(dt, this);
            if (m.shouldRemove) this.mines.splice(i, 1);
        }
    }

    _updateExpOrbs(dt) {
        for (let i = this.expOrbs.length - 1; i >= 0; i--) {
            const o = this.expOrbs[i];
            o.update(dt, this);
            if (o.shouldRemove) this.expOrbs.splice(i, 1);
        }
    }

    _updateEncounters(dt, hpMult, dmgMult) {
        // 无限地图定时刷新混沌祭坛（围绕玩家生成，最多同时 2 座）
        this._altarTimer -= dt;
        if (this._altarTimer <= 0 && this.altars.length < 2 && this.player) {
            this._altarTimer = 34;
            const ang = Math.random() * Math.PI * 2;
            const dist = 270 + Math.random() * 150;
            this.altars.push(new ChaosAltar(this.player.x + Math.cos(ang) * dist, this.player.y + Math.sin(ang) * dist));
        }

        // 无限地图定时刷新紫冠精英怪（击败必掉遗物圣匣）
        this._eliteTimer -= dt;
        if (this._eliteTimer <= 0 && this.player && this.enemies.length < CONFIG.MAX_ENEMIES) {
            this._eliteTimer = 32;
            const wave = this.currentWave;
            const pick = wave.pool[Math.floor(Math.random() * wave.pool.length)] || 'skeleton';
            const def = findEnemyDef(pick) || ENEMIES.SKELETON;
            const ang = Math.random() * Math.PI * 2;
            const dist = 340;
            const ex = this.player.x + Math.cos(ang) * dist;
            const ey = this.player.y + Math.sin(ang) * dist;
            this.enemies.push(new Enemy(ex, ey, def, hpMult, dmgMult, { elite: true }));
            this.effects.pulses.emit(ex, ey, '157,78,221', 110);
            this.showBanner(`★ 紫冠精英现身：${def.name} ★`, 2.2);
        }

        // 无限地图定时刷新冥泉血包（最多同时维持 3 枚）
        this._healthPackTimer -= dt;
        if (this._healthPackTimer <= 0 && this.healthPacks.length < 3 && this.player) {
            this._healthPackTimer = 19;
            const ang = Math.random() * Math.PI * 2;
            const dist = 220 + Math.random() * 160;
            this.healthPacks.push(new HealthPack(this.player.x + Math.cos(ang) * dist, this.player.y + Math.sin(ang) * dist));
        }

        // 祭坛感应判定（超远 1550px 自动回收，确保无限跑图前方持续有新祭坛）
        for (let i = this.altars.length - 1; i >= 0; i--) {
            const altar = this.altars[i];
            if (altar.consumed || (this.player && Math.hypot(altar.x - this.player.x, altar.y - this.player.y) > 1550)) {
                this.altars.splice(i, 1);
                continue;
            }
            if (altar.update(dt, this)) {
                this.audio.altar();
                if (this.mode === 'feed') {
                    // Feed 自动模式随机赐予一种混沌增益不弹窗
                    altar.consumed = true;
                    const roll = Math.floor(Math.random() * 3);
                    if (roll === 0) {
                        this.chaosFrenzyTimer = 12;
                        this.player.chaosDamageMult = 1.38;
                        this.addSoulShards(10, true);
                        this.effects.weapons.addPillar(altar.x, altar.y, 64, 380, HADES.PURPLE);
                        this.showBanner('★ 随机祭坛：混沌狂暴伤害 +38% ★', 2.2);
                    } else if (roll === 1) {
                        this.hermesOverdriveTimer = 14;
                        this.player.overdriveSpeedMult = 1.30;
                        this.player.overdriveCooldownMult = 0.78;
                        this.effects.weapons.addPillar(altar.x, altar.y, 64, 380, HADES.GOLD_BRIGHT);
                        this.showBanner('★ 随机祭坛：疾风魔契 移速+30% 冷却-22% ★', 2.2);
                    } else {
                        this.player.heal(25);
                        this.addSoulShards(14, true);
                        this.effects.weapons.addPillar(altar.x, altar.y, 64, 380, HADES.JADE_BRIGHT);
                        this.showBanner('★ 随机祭坛：冥泉赐福 回血+25 · +14魂 ★', 2.2);
                    }
                } else if (this._detailEntryGrace <= 0 && this.state === GameState.PLAYING) {
                    this._activeAltar = altar;
                    this.activeChaosChoices = rollChaosPacts(3);
                    this.state = GameState.CHAOS_PACT;
                    break;
                }
            }
        }

        // 冥泉血包拾取判定（触发专属血包音效）
        for (let i = this.healthPacks.length - 1; i >= 0; i--) {
            const hpItem = this.healthPacks[i];
            if (hpItem.expired) {
                this.healthPacks.splice(i, 1);
                continue;
            }
            if (hpItem.update(dt, this)) {
                this.healthPacks.splice(i, 1);
                const healAmt = Math.round(18 + this.player.maxHp * 0.18);
                this.player.heal(healAmt);
                this.audio.healPack();
                this.haptics.pickup?.();
                this.effects.pulses.emit(hpItem.x, hpItem.y, '46,196,182', 110);
                this.createParticles(hpItem.x, hpItem.y, HADES.JADE_BRIGHT, 10);
                this.createParticles(hpItem.x, hpItem.y, HADES.CRIMSON_BRIGHT, 6);
                this.createFloatingText(`+${healAmt} 冥泉血包`, this.player.x, this.player.y - 40, HADES.JADE_BRIGHT, { crit: true });
            }
        }

        // 遗物圣匣拾取判定（非 Boss 圣匣超远 1800px 回收）
        for (let i = this.chests.length - 1; i >= 0; i--) {
            const chest = this.chests[i];
            if (!chest.fromBoss && this.player && Math.hypot(chest.x - this.player.x, chest.y - this.player.y) > 1800) {
                this.chests.splice(i, 1);
                continue;
            }
            if (chest.update(dt, this)) {
                this.chests.splice(i, 1);
                const shards = this.addSoulShards(chest.fromBoss ? 45 : 15, true);
                this.effects.weapons.addPillar(chest.x, chest.y, 66, 400, HADES.GOLD_BRIGHT);
                this.effects.pulses.emit(chest.x, chest.y, '244,196,78', 180);
                this.audio.levelVoice();
                // 免费附赠 1 次优先契合主修流派与羁绊的神赐强化
                const choices = rollUpgradeChoices(this.player, 1, null, true);
                if (choices[0]) {
                    this.pickBoon(choices[0], this.mode === 'feed');
                }
                this.showBanner(`★ 开启圣匣：+${shards}冥魂 · 赠神赐强化 ★`, 2.4);
            }
        }
    }

    _updateParticlesAndText(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const part = this.particles[i];
            part.update(dt);
            if (part.life <= 0) {
                this.pools.particle.release(part);
                this.particles.splice(i, 1);
            }
        }
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.update(dt);
            if (ft.life <= 0) {
                this.pools.floatingText.release(ft);
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    _selectWave() {
        const t = this.gameTime;
        const list = this.stageWaves && this.stageWaves.length ? this.stageWaves : WAVES;
        for (const w of list) {
            if (t >= w.from && t < w.to) return w;
        }
        return list[list.length - 1];
    }

    _spawnLogic(dt, hpMult, dmgMult, diffSpawnMult) {
        const wave = this.currentWave;
        const waveMult = wave.spawnMult || 1;
        const maxEnemies = Math.min(CONFIG.MAX_ENEMIES, 24 + Math.floor(this.gameTime / 8));
        const interval = Math.max(0.18, 0.95 - this.gameTime / 220) / (diffSpawnMult * waveMult);
        this._spawnAccumulator += dt;

        while (this._spawnAccumulator >= interval && this.enemies.length < maxEnemies) {
            this._spawnAccumulator -= interval;
            const pick = pickWeighted(wave.pool, this.stageId) || wave.pool[Math.floor(Math.random() * wave.pool.length)];
            const type = findEnemyDef(pick) || ENEMIES.BAT;
            const angle = Math.random() * Math.PI * 2;
            const dist = CONFIG.SPAWN_RADIUS + Math.random() * 140;
            const x = this.player.x + Math.cos(angle) * dist;
            const y = this.player.y + Math.sin(angle) * dist;
            this.enemies.push(new Enemy(x, y, type, hpMult, dmgMult));
        }

        const bossList = this.stageBosses && this.stageBosses.length ? this.stageBosses : Object.values(BOSSES);
        for (const boss of bossList) {
            const key = boss.sourceId || boss.id;
            if (this.gameTime >= boss.spawnAt - 5 && !this._bossWarnedAt.has(key)) {
                this._bossWarnedAt.add(key);
                this.audio.bossWarn();
                this.showBanner(`★ 警告：${boss.name} 即将降临 ★`, 2.6);
            }
            if (this.gameTime >= boss.spawnAt && !this._bossesSpawned.has(key)) {
                this._bossesSpawned.add(key);
                this._spawnBoss(boss, hpMult, dmgMult);
            }
        }
    }

    _spawnBoss(bossDef, hpMult, dmgMult) {
        const angle = Math.random() * Math.PI * 2;
        const d = 340;
        const x = this.player.x + Math.cos(angle) * d;
        const y = this.player.y + Math.sin(angle) * d;
        this.enemies.push(new Enemy(x, y, bossDef, hpMult, dmgMult));
        this.showBanner(`★ 冥府领主降临：${bossDef.name} ★`, 3.0);
        this.audio.bossSpawn();
        this.effects.bossSpawn();
        this.shake(0.9);
        this.haptics.bossSpawn();
    }

    dropExp(x, y, amount) {
        this.expOrbs.push(new ExpOrb(x, y, amount));
    }

    createParticles(x, y, color, n) {
        for (let i = 0; i < n; i++) {
            this.particles.push(this.pools.particle.acquire(x, y, color));
        }
    }

    createFloatingText(text, x, y, color, opts) {
        this.floatingTexts.push(this.pools.floatingText.acquire(text, x, y, color, opts || {}));
    }

    shake(amount) {
        if (this.save.settings.screenShake !== false) {
            this.camera.shake(amount);
        }
    }

    onPlayerHurt() {
        this.audio.damage();
        this.shake(0.28);
        this.effects.flash.flash('230,57,70', 0.22, 4.5);
        this.haptics.hurt();
    }

    onBossAbility(boss) {
        const enraged = boss.hp < boss.maxHp * 0.5;
        if (enraged && !boss._enraged) {
            boss._enraged = true;
            this.effects.pulses.emit(boss.x, boss.y, '230,57,70', 210);
            this.showBanner(`★ 领主狂暴：${boss.type.name} 释放弹幕！★`, 2.4);
            this.shake(0.45);
        }
        const dmgScale = (this.enemyDmgMult || 1) * (enraged ? 1.15 : 1);
        const projDmg = Math.max(12, Math.round(14 * dmgScale));
        const projSpd = enraged ? 235 : 195;

        if (boss.ability === 'summon') {
            if (this.enemies.length < CONFIG.MAX_ENEMIES) {
                const childDef = findEnemyDef('skeleton');
                for (let i = 0; i < 3; i++) {
                    const a = (i / 3) * Math.PI * 2 + Math.random() * 0.5;
                    this.enemies.push(new Enemy(boss.x + Math.cos(a) * 80, boss.y + Math.sin(a) * 80, childDef, 1.8, 1.3));
                }
            }
            const ringCount = enraged ? 12 : 8;
            const offset = Math.random() * Math.PI * 2;
            for (let i = 0; i < ringCount; i++) {
                const a = offset + (i / ringCount) * Math.PI * 2;
                this.enemyProjectiles.push(new EnemyProjectile(boss.x, boss.y, a, projSpd, projDmg));
            }
            this.effects.pulses.emit(boss.x, boss.y, enraged ? '230,57,70' : '157,78,221', 150);
            if (enraged) boss.abilityTimer = Math.min(boss.abilityTimer, 4.2);
        } else if (boss.ability === 'charge') {
            const dx = this.player.x - boss.x;
            const dy = this.player.y - boss.y;
            const d = Math.hypot(dx, dy) || 1;
            const baseAngle = Math.atan2(dy, dx);
            boss.x += (dx / d) * (enraged ? 145 : 120);
            boss.y += (dy / d) * (enraged ? 145 : 120);
            const fanCount = enraged ? 7 : 5;
            const spread = 0.22;
            for (let i = 0; i < fanCount; i++) {
                const a = baseAngle + (i - (fanCount - 1) / 2) * spread;
                this.enemyProjectiles.push(new EnemyProjectile(boss.x, boss.y, a, projSpd + 35, projDmg));
            }
            if (enraged) {
                for (let k = 0; k < 6; k++) {
                    const ra = (k / 6) * Math.PI * 2;
                    this.enemyProjectiles.push(new EnemyProjectile(boss.x, boss.y, ra, 175, projDmg));
                }
                boss.abilityTimer = Math.min(boss.abilityTimer, 3.2);
            }
            this.effects.pulses.emit(boss.x, boss.y, '230,57,70', 140);
            this.createParticles(boss.x, boss.y, HADES.CRIMSON_BRIGHT, 16);
        }
    }

    // 全屏 100% 铺满世界渲染（无任何画中画、无任何黑边；heroScreenX/Y 指定英雄在设计坐标中的黄金构图锚点，避开下方按钮区）
    renderWorld(ctx, app, heroScreenX, heroScreenY) {
        const vp = app.viewportRect();
        const viewW = vp.right - vp.left;
        const viewH = vp.bottom - vp.top;

        app.applyDesignTransform(ctx);

        // 无限大地图相机：始终平滑锁定英雄于 (heroScreenX, heroScreenY)，无任何边界墙
        const camX = this.player.x - heroScreenX;
        const camY = this.player.y - heroScreenY;

        this.camera.worldX = camX;
        this.camera.worldY = camY;

        const offX = -camX + this.camera.x;
        const offY = -camY + this.camera.y;

        // 1) 无缝无限铺满 100% 屏幕的离屏烘焙黑曜石熔岩地砖
        const tile = getStageFloorTile(this.stageId);
        const tw = tile.width;
        const th = tile.height;
        const worldLeft = vp.left - offX;
        const worldTop = vp.top - offY;
        const worldRight = vp.right - offX;
        const worldBottom = vp.bottom - offY;

        ctx.save();
        ctx.translate(offX, offY);

        const startTX = Math.floor(worldLeft / tw) * tw;
        const startTY = Math.floor(worldTop / th) * th;
        for (let tx = startTX; tx < worldRight; tx += tw) {
            for (let ty = startTY; ty < worldBottom; ty += th) {
                blitRegion(ctx, tile, tx, ty);
            }
        }

        // 无限冥界稀疏程序化地标法阵（480×480 网格确定性哈希，提供清晰行走参照，零离屏分配）
        const sector = 480;
        const sx0 = Math.floor(worldLeft / sector);
        const sx1 = Math.floor(worldRight / sector);
        const sy0 = Math.floor(worldTop / sector);
        const sy1 = Math.floor(worldBottom / sector);
        ctx.strokeStyle = 'rgba(244, 196, 78, 0.14)';
        ctx.lineWidth = 2;
        for (let sx = sx0; sx <= sx1; sx++) {
            for (let sy = sy0; sy <= sy1; sy++) {
                const h = (((sx * 73856093) ^ (sy * 19349663)) >>> 0) % 5;
                if (h !== 0) continue;
                const lx = sx * sector + sector * 0.5;
                const ly = sy * sector + sector * 0.5;
                ctx.beginPath();
                ctx.arc(lx, ly, 62, 0, Math.PI * 2);
                ctx.stroke();
                ctx.beginPath();
                ctx.moveTo(lx, ly - 44);
                ctx.lineTo(lx + 44, ly);
                ctx.lineTo(lx, ly + 44);
                ctx.lineTo(lx - 44, ly);
                ctx.closePath();
                ctx.stroke();
            }
        }

        // 2) 绘制战场实体（视口裁剪提速）
        const cullPad = 120;
        for (const o of this.expOrbs) {
            if (o.x >= worldLeft - cullPad && o.x <= worldRight + cullPad && o.y >= worldTop - cullPad && o.y <= worldBottom + cullPad) {
                o.render(ctx);
            }
        }
        const font = app.font;
        for (const a of this.altars) a.render(ctx, font);
        for (const h of this.healthPacks) h.render(ctx, font);
        for (const c of this.chests) c.render(ctx, font);
        for (const m of this.mines) m.render(ctx);
        // 深渊赤雷与反站桩天罚预警红圈（地面优先绘制，警示极清晰）
        for (const hz of this.hazardZones) {
            const pct = Math.max(0, Math.min(1, 1 - hz.timer / Math.max(0.01, hz.maxTimer)));
            ctx.save();
            ctx.translate(hz.x, hz.y);
            ctx.fillStyle = hz.antiCamp ? 'rgba(230, 57, 70, 0.24)' : 'rgba(230, 57, 70, 0.16)';
            ctx.beginPath();
            ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
            ctx.fill();
            // 从中心向外急速充能填满的红盘
            ctx.fillStyle = hz.antiCamp ? 'rgba(255, 77, 90, 0.42)' : 'rgba(255, 107, 53, 0.34)';
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(6, hz.radius * pct), 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.arc(0, 0, hz.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = hz.antiCamp ? '#ff3b4d' : HADES.GOLD_BRIGHT;
            ctx.lineWidth = 2.6;
            ctx.stroke();
            // 中心醒目警示符
            ctx.fillStyle = HADES.IVORY;
            ctx.font = `bold 24px ${font}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('!', 0, 1);
            ctx.restore();
        }
        for (const e of this.enemies) {
            if (e.boss || (e.x >= worldLeft - cullPad && e.x <= worldRight + cullPad && e.y >= worldTop - cullPad && e.y <= worldBottom + cullPad)) {
                e.render(ctx);
            }
        }
        if (this.player) {
            this.player.render(ctx);
            for (const w of this.player.weapons) w.renderExtras?.(ctx, this.player);
        }
        for (const p of this.projectiles) p.render(ctx);
        for (const ep of this.enemyProjectiles) ep.render(ctx);
        for (const pt of this.particles) pt.render(ctx);

        // 3) 刀光、神雷、受击爆闪与屏幕边缘寻宝方位标（含祭坛 / 圣匣 / 低血血包）
        this.effects.renderWorld(ctx);
        renderEncounterIndicators(ctx, this.player, this.altars, this.chests, this.healthPacks, worldLeft, worldTop, worldRight, worldBottom, font);

        for (const ft of this.floatingTexts) ft.render(ctx, font);

        ctx.restore();

        // 4) 视口级环境冥火浮尘与受击/升级闪光叠层
        this.effects.renderScreen(ctx, vp.left, vp.top, viewW, viewH, this.stageId);
    }
}
