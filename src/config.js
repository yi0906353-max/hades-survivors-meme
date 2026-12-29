// 核心数值常量配置（完整保留原版战斗平衡与升级上限，适配竖屏全视口铺满）
export const CONFIG = {
    CANVAS_WIDTH: 720,
    CANVAS_HEIGHT: 1560,
    ARENA_WIDTH: 2400,
    ARENA_HEIGHT: 2400,
    PLAYER_SPEED: 205,
    PLAYER_SIZE: 22,
    MAX_ENEMIES: 260,
    SPAWN_RADIUS: 520,
    DESPAWN_RADIUS: 1080,
    EXP_ORB_LIFETIME: 30,
    INVINCIBILITY_TIME: 0.42,
    PICKUP_DISTANCE: 28,
    MAGNET_BASE: 110,
    MAX_WEAPONS: 6,
    MAX_PASSIVES: 6,
    WEAPON_MAX_LEVEL: 5,
    WEAPON_EVOLVE_LEVEL: 5,
    PASSIVE_MAX_STACK: 5,
    TARGET_FPS: 60,
    GRID_SIZE: 120,
    SPATIAL_CELL_SIZE: 64,
    DT_CLAMP: 0.05,
    WAVE_DURATION: 30,
    HIGHSCORE_SLOTS: 10,
    EARLY_EVOLVE_THRESHOLD: 420,
    NOVA_SLOW_DEFAULT: 0.5,
    BOMBER_DEFAULT_RADIUS: 120,
    SEEN_BUILDS_CAP: 200,
    VERSION: '3.0.0'
};

export const GameState = Object.freeze({
    PLAYING: 'playing',
    PAUSED: 'paused',
    LEVEL_UP: 'levelup',
    SANCTUARY: 'sanctuary',
    CHAOS_PACT: 'chaospact',
    GAMEOVER: 'gameover'
});

export const Difficulty = Object.freeze({
    EASY: { id: 'easy', label: '简单', hpMult: 0.75, dmgMult: 0.75, spawnMult: 0.8 },
    NORMAL: { id: 'normal', label: '标准', hpMult: 1.0, dmgMult: 1.0, spawnMult: 1.0 },
    HARD: { id: 'hard', label: '困难', hpMult: 1.3, dmgMult: 1.25, spawnMult: 1.25 },
    NIGHTMARE: { id: 'nightmare', label: '冥渊', hpMult: 1.75, dmgMult: 1.5, spawnMult: 1.6 }
});
