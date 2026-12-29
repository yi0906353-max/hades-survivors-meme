// 原版完整武器、被动、敌人、Boss、波次与成就目录（100% 保留数值与进化机制，中文化并禁用易出方框的 Emoji 字符，图标统一走矢量纹章）
export const WEAPONS = {
    WHIP: {
        id: 'whip',
        name: '冥焰斩刃',
        icon: 'whip',
        description: '【奶龙流】冥焰血刃；配[半神体魄]满级：360°冥河血旋斩',
        baseDamage: 5.4,
        baseCooldown: 0.96,
        baseRange: 156,
        projectileCount: 1,
        piercing: false,
        type: 'melee',
        synergyPassive: 'max_hp',
        evolveLevel: 5,
        evolveName: '冥河血旋斩',
        evolveDamageMult: 1.42
    },
    MAGIC_WAND: {
        id: 'magic_wand',
        name: '幽冥法球',
        icon: 'magic_wand',
        description: '【猪猪侠流】追踪星核；配[疾风神速]满级：五重穿透索魂风暴',
        baseDamage: 4.8,
        baseCooldown: 0.84,
        baseRange: 365,
        projectileCount: 1,
        piercing: false,
        type: 'projectile',
        speed: 500,
        homing: true,
        synergyPassive: 'cooldown',
        evolveLevel: 5,
        evolveName: '索魂风暴',
        evolveDamageMult: 1.35
    },
    KNIFE: {
        id: 'knife',
        name: '赫尔飞刃',
        icon: 'knife',
        description: '【猪猪侠流】高速飞刃；配[阿耳忒弥斯暴击]满级：五连神殿金刃扇',
        baseDamage: 5.2,
        baseCooldown: 0.48,
        baseRange: 440,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 720,
        synergyPassive: 'luck',
        evolveLevel: 5,
        evolveName: '神殿金刃扇',
        evolveDamageMult: 1.36,
        evolveBonusCrit: 0.20
    },
    ORBIT: {
        id: 'orbit',
        name: '旋风篮球',
        icon: 'orbit',
        description: '【篮球流】高速自转篮球；配[深渊扩域]满级：六曜火凤灌篮',
        baseDamage: 6.0,
        baseCooldown: 0.28,
        baseRange: 104,
        projectileCount: 1,
        piercing: true,
        type: 'orbit',
        synergyPassive: 'area',
        evolveLevel: 5,
        evolveName: '双曜桂冠',
        evolveDamageMult: 1.40
    },
    LIGHTNING: {
        id: 'lightning',
        name: '宙斯神雷',
        icon: 'lightning',
        description: '【大猩猩流】天降神雷；配[阿瑞斯神力]满级：三重奥林匹斯雷罚',
        baseDamage: 14.5,
        baseCooldown: 2.15,
        baseRange: 440,
        piercing: true,
        type: 'instant',
        chain: true,
        chainCount: 2,
        synergyPassive: 'might',
        evolveLevel: 5,
        evolveName: '奥林匹斯雷罚',
        evolveDamageMult: 1.36,
        evolveBonusCrit: 0.18
    },
    MINE: {
        id: 'mine',
        name: '熔岩火印',
        icon: 'mine',
        description: '【篮球流】延时熔岩印；配[黑曜重甲]满级：三角业火连环阵',
        baseDamage: 17.5,
        baseCooldown: 2.15,
        baseRange: 94,
        projectileCount: 1,
        piercing: true,
        type: 'mine',
        fuse: 0.85,
        synergyPassive: 'armor',
        evolveLevel: 5,
        evolveName: '业火连环阵',
        evolveDamageMult: 1.40
    },
    GARLIC: {
        id: 'garlic',
        name: '冥翠毒瘴',
        icon: 'garlic',
        description: '【篮球流】翡翠毒瘴；配[冥泉再生]满级：减速塔尔塔罗斯瘴域',
        baseDamage: 2.3,
        baseCooldown: 0.30,
        baseRange: 88,
        piercing: true,
        type: 'aura',
        continuous: true,
        synergyPassive: 'recovery',
        evolveLevel: 5,
        evolveName: '塔尔塔罗斯瘴域',
        evolveDamageMult: 1.45
    },
    FROST_NOVA: {
        id: 'frost_nova',
        name: '冥寒新星',
        icon: 'frost_nova',
        description: '【大猩猩流】寒霜震波；配[雅典娜神盾]满级：双重极寒深渊潮',
        baseDamage: 11.5,
        baseCooldown: 2.55,
        baseRange: 188,
        projectileCount: 1,
        piercing: true,
        type: 'nova',
        slowPct: 0.38,
        slowDuration: 1.35,
        synergyPassive: 'damage_reduction',
        evolveLevel: 5,
        evolveName: '极寒深渊潮',
        evolveDamageMult: 1.38
    },
    SOUL_DRAIN: {
        id: 'soul_drain',
        name: '噬魂锁链',
        icon: 'soul_drain',
        description: '【奶龙流】汲血锁链；配[引魂磁印]满级：四重冥王汲血链',
        baseDamage: 3.6,
        baseCooldown: 0.36,
        baseRange: 275,
        projectileCount: 1,
        piercing: true,
        type: 'drain',
        lifestealPct: 0.10,
        synergyPassive: 'magnet',
        evolveLevel: 5,
        evolveName: '冥王汲血链',
        evolveDamageMult: 1.40
    },
    BOOMERANG: {
        id: 'boomerang',
        name: '冥月战轮',
        icon: 'boomerang',
        description: '【奶龙流】回旋月轮；配[赫尔墨斯之羽]满级：三生冥月战轮',
        baseDamage: 7.6,
        baseCooldown: 1.08,
        baseRange: 365,
        projectileCount: 1,
        piercing: true,
        type: 'projectile',
        speed: 390,
        boomerang: true,
        synergyPassive: 'movespeed',
        evolveLevel: 5,
        evolveName: '双生冥月轮',
        evolveDamageMult: 1.38,
        evolveCooldownMult: 0.80
    },
    METEOR: {
        id: 'meteor',
        name: '业火流星',
        icon: 'mine',
        description: '【火猪流】天降爆燃陨星；配[冥焰余烬]满级：炼狱陨星雨',
        baseDamage: 16,
        baseCooldown: 1.72,
        baseRange: 390,
        projectileCount: 1,
        piercing: true,
        type: 'meteor',
        blastRadius: 114,
        synergyPassive: 'ember_core',
        evolveLevel: 5,
        evolveName: '炼狱陨星雨',
        evolveDamageMult: 1.42
    }
};

export const PASSIVES = {
    MAX_HP: {
        id: 'max_hp',
        name: '半神体魄',
        icon: 'max_hp',
        description: '【奶龙流】生命上限 +11%',
        effect: { maxHpMult: 0.11 }
    },
    RECOVERY: {
        id: 'recovery',
        name: '冥泉再生',
        icon: 'recovery',
        description: '【篮球流】生命恢复 +0.30/秒',
        effect: { hpRegen: 0.30 }
    },
    ARMOR: {
        id: 'armor',
        name: '黑曜重甲',
        icon: 'armor',
        description: '【篮球流】受到的伤害 -1',
        effect: { armor: 1 }
    },
    MOVESPEED: {
        id: 'movespeed',
        name: '赫尔墨斯之羽',
        icon: 'movespeed',
        description: '【奶龙流】移动速度 +7%',
        effect: { speedMult: 0.07 }
    },
    MIGHT: {
        id: 'might',
        name: '阿瑞斯神力',
        icon: 'might',
        description: '【大猩猩流】全武器伤害 +7%',
        effect: { damageMult: 0.07 }
    },
    AREA: {
        id: 'area',
        name: '深渊扩域',
        icon: 'area',
        description: '【篮球流】攻击范围 +9%',
        effect: { areaMult: 0.09 }
    },
    COOLDOWN: {
        id: 'cooldown',
        name: '疾风神速',
        icon: 'cooldown',
        description: '【猪猪侠流】攻击冷却 -5.5%',
        effect: { cooldownMult: -0.055 }
    },
    MAGNET: {
        id: 'magnet',
        name: '引魂磁印',
        icon: 'magnet',
        description: '【奶龙流】拾取范围 +18%',
        effect: { magnetMult: 0.18 }
    },
    GROWTH: {
        id: 'growth',
        name: '智慧桂冠',
        icon: 'growth',
        description: '【大猩猩流】经验获取 +9%',
        effect: { expMult: 0.09 }
    },
    LUCK: {
        id: 'luck',
        name: '阿耳忒弥斯暴击',
        icon: 'luck',
        description: '【猪猪侠流】暴击率 +4%',
        effect: { critChance: 0.04 }
    },
    DODGE: {
        id: 'dodge',
        name: '幻影闪避',
        icon: 'dodge',
        description: '【猪猪侠流】闪避几率 +4%',
        effect: { dodgeChance: 0.04 }
    },
    DAMAGE_REDUCTION: {
        id: 'damage_reduction',
        name: '雅典娜神盾',
        icon: 'damage_reduction',
        description: '【大猩猩流】承受伤害降低 5%',
        effect: { damageReduction: 0.05 }
    },
    EMBER_CORE: {
        id: 'ember_core',
        name: '冥焰余烬',
        icon: 'might',
        description: '【火猪流】全伤害 +5% · 范围 +6%',
        effect: { damageMult: 0.05, areaMult: 0.06 }
    }
};

export const ENEMIES = {
    BAT: {
        id: 'bat',
        name: '冥窟血蝠',
        archetype: 'chaser',
        hp: 28,
        speed: 116,
        damage: 7,
        exp: 12,
        color: '#e63946',
        accent: '#f4c44e',
        size: 14
    },
    ZOMBIE: {
        id: 'zombie',
        name: '亡魂苦役',
        archetype: 'chaser',
        hp: 56,
        speed: 78,
        damage: 10,
        exp: 16,
        color: '#2ec4b6',
        accent: '#a8f0e8',
        size: 18
    },
    SKELETON: {
        id: 'skeleton',
        name: '塔尔塔罗斯骨卫',
        archetype: 'chaser',
        hp: 44,
        speed: 100,
        damage: 9,
        exp: 14,
        color: '#e9e2d0',
        accent: '#e63946',
        size: 16
    },
    WOLF: {
        id: 'wolf',
        name: '地狱猎犬',
        archetype: 'dasher',
        dasher: true,
        dashSpeed: 325,
        dashInterval: 3.3,
        dashDuration: 0.55,
        hp: 58,
        speed: 152,
        damage: 21,
        exp: 22,
        color: '#ff6b35',
        accent: '#f4c44e',
        size: 17
    },
    GOLEM: {
        id: 'golem',
        name: '黑曜石巨像',
        archetype: 'shielded',
        shielded: true,
        shieldHp: 75,
        damageReduction: 0.5,
        hp: 165,
        speed: 52,
        damage: 30,
        exp: 52,
        color: '#9a8c98',
        accent: '#f4c44e',
        size: 28
    },
    GHOST: {
        id: 'ghost',
        name: '冥河怨灵',
        archetype: 'chaser',
        hp: 34,
        speed: 134,
        damage: 18,
        exp: 20,
        color: '#48cae4',
        accent: '#ffffff',
        size: 16,
        ghost: true
    },
    MAGE: {
        id: 'mage',
        name: '暗影祭司',
        archetype: 'ranged',
        ranged: true,
        firingRange: 350,
        keepDistance: 245,
        projectileSpeed: 225,
        projectileDamage: 15,
        fireCooldown: 2.4,
        hp: 42,
        speed: 75,
        damage: 10,
        exp: 24,
        color: '#c77dff',
        accent: '#f4c44e',
        size: 16
    },
    SLIME: {
        id: 'slime',
        name: '冥沼聚合体',
        archetype: 'splitter',
        splitter: true,
        splitCount: 2,
        hp: 76,
        speed: 70,
        damage: 16,
        exp: 26,
        color: '#2ec4b6',
        accent: '#f4c44e',
        size: 21
    },
    SLIMELING: {
        id: 'slimeling',
        name: '冥沼残核',
        archetype: 'chaser',
        hp: 24,
        speed: 110,
        damage: 10,
        exp: 8,
        color: '#56cfe1',
        accent: '#ffffff',
        size: 11
    },
    BOMBER: {
        id: 'bomber',
        name: '熔火爆裂鬼',
        archetype: 'bomber',
        bomber: true,
        fuseRange: 80,
        fuseTime: 1.35,
        blastRadius: 115,
        blastDamage: 36,
        hp: 48,
        speed: 122,
        damage: 13,
        exp: 28,
        color: '#ff5400',
        accent: '#ffd166',
        size: 16
    },
    ILLUSIONIST: {
        id: 'illusionist',
        name: '诡影魔导师',
        archetype: 'illusionist',
        illusionist: true,
        cloneCooldown: 5.2,
        cloneCount: 2,
        hp: 60,
        speed: 98,
        damage: 15,
        exp: 30,
        color: '#b5179e',
        accent: '#f4c44e',
        size: 17
    }
};

ENEMIES.SLIME.splitInto = 'slimeling';

export const BOSSES = {
    REAPER: {
        id: 'reaper',
        name: '死神塔纳托斯',
        hp: 1450,
        speed: 82,
        damage: 32,
        exp: 500,
        color: '#e63946',
        accent: '#f4c44e',
        size: 46,
        boss: true,
        ability: 'summon',
        spawnAt: 120
    },
    NECROMANCER: {
        id: 'necromancer',
        name: '冥府大祭司',
        hp: 3600,
        speed: 72,
        damage: 42,
        exp: 850,
        color: '#9d4edd',
        accent: '#2ec4b6',
        size: 52,
        boss: true,
        ability: 'summon',
        spawnAt: 240
    },
    VOID_LORD: {
        id: 'void_lord',
        name: '深渊泰坦领主',
        hp: 5800,
        speed: 64,
        damage: 52,
        exp: 1200,
        color: '#d90429',
        accent: '#f4c44e',
        size: 60,
        boss: true,
        ability: 'charge',
        spawnAt: 360
    },
    ICE_QUEEN: {
        id: 'ice_queen',
        name: '极寒冥后',
        hp: 6000,
        speed: 60,
        damage: 54,
        exp: 1300,
        color: '#48cae4',
        accent: '#f4c44e',
        size: 62,
        boss: true,
        ability: 'charge',
        spawnAt: 420,
        iceQueen: true
    },
    CHRONO_LICH: {
        id: 'chrono_lich',
        name: '时之巫妖克洛诺斯',
        hp: 9500,
        speed: 58,
        damage: 66,
        exp: 2000,
        color: '#f4c44e',
        accent: '#e63946',
        size: 68,
        boss: true,
        ability: 'charge',
        spawnAt: 540
    }
};

export const WAVES = [
    { from: 0, to: 30, pool: ['bat', 'skeleton'], spawnMult: 1.15, label: '第一层 · 塔尔塔罗斯外殿' },
    { from: 30, to: 60, pool: ['bat', 'zombie', 'skeleton'], spawnMult: 1.25, label: '第二波 · 亡魂涌动' },
    { from: 60, to: 90, pool: ['zombie', 'skeleton', 'mage'], spawnMult: 1.32, label: '第三波 · 暗影祭司团' },
    { from: 90, to: 120, pool: ['skeleton', 'wolf', 'ghost', 'mage'], spawnMult: 1.4, label: '第四波 · 冥犬围猎' },
    { from: 120, to: 180, pool: ['wolf', 'ghost', 'slime', 'mage', 'bomber'], spawnMult: 1.5, label: '第五波 · 水仙花熔原' },
    { from: 180, to: 240, pool: ['wolf', 'golem', 'ghost', 'slime', 'bomber'], spawnMult: 1.6, label: '第六波 · 黑曜重卫' },
    { from: 240, to: 300, pool: ['golem', 'ghost', 'slime', 'mage', 'illusionist'], spawnMult: 1.72, label: '第七波 · 极乐净土试炼' },
    { from: 300, to: 420, pool: ['wolf', 'golem', 'ghost', 'slime', 'mage', 'bomber', 'illusionist'], spawnMult: 1.85, label: '第八波 · 冥河神庙' },
    { from: 420, to: 600, pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'illusionist'], spawnMult: 2.0, label: '第九波 · 诸神黄昏' },
    { from: 600, to: Infinity, pool: ['golem', 'slime', 'mage', 'ghost', 'wolf', 'skeleton', 'bomber', 'illusionist'], spawnMult: 2.25, label: '终焉 · 无尽深渊' }
];

export const ACHIEVEMENTS = [
    { id: 'first_blood', name: '初斩冥魂', description: '击败第 1 只冥界魔物', check: (c) => c.game.kills >= 1 },
    { id: 'slayer_100', name: '百魂收割', description: '单局击败 100 只魔物', check: (c) => c.game.kills >= 100 },
    { id: 'slayer_1000', name: '冥河战神', description: '单局击败 1000 只魔物', check: (c) => c.game.kills >= 1000 },
    { id: 'boss_slayer', name: '死神折翼', description: '击败死神塔纳托斯', check: (c) => !!c.run.bossesDefeated?.reaper },
    { id: 'void_breaker', name: '弑泰坦者', description: '击败深渊泰坦领主', check: (c) => !!c.run.bossesDefeated?.void_lord },
    { id: 'survive_5min', name: '冥焰不灭', description: '单局存活满 5 分钟', check: (c) => c.game.gameTime >= 300 },
    { id: 'weapon_max', name: '神器觉醒', description: '将任意一件武器升至满级进化', check: (c) => !!c.run.maxedWeapon },
    { id: 'xp_hoarder', name: '噬魂狂徒', description: '单局拾取 100 枚冥魂晶球', check: (c) => (c.run.orbsCollected || 0) >= 100 },
    { id: 'level_20', name: '奥林匹斯眷顾', description: '英雄等级达到 20 级', check: (c) => c.game.player?.level >= 20 }
];

export const UNLOCKS = {
    first_blood: { weapon: 'magic_wand' },
    slayer_100: { weapon: 'knife' },
    survive_5min: { weapon: 'orbit' }
};
