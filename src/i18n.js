// 简体中文优先的本地化词条（默认 zh）
const STRINGS = {
    zh: {
        title: '冥界幸存者',
        subtitle: '哈迪斯风硬派重影割草',
        level: '等级',
        xp: '冥魂',
        time: '时间',
        kills: '斩杀',
        hp: '生命',
        gameover: '坠入冥河',
        finalTime: '存活时长',
        finalKills: '斩杀魔物',
        finalLevel: '觉醒等级',
        retry: '再战冥界',
        paused: '冥想驻留',
        resume: '继续厮杀',
        chooseUpgrade: '奥林匹斯神赐 · 三选一',
        highScore: '最高纪录',
        wave: '战区',
        bossIncoming: '★ 冥府领主降临 ★',
        achievementUnlocked: '神谕成就解锁',
        newTag: '新觉醒',
        evolveReady: '满级进化',
        feedEntryCta: '接管走位 · 杀入深渊',
        feedHint: '自动索敌割草中 · 单击下方神赐卡立即觉醒武器',
        detailHint: '按住屏幕任意安全区拖动走位 · 右下释放冥焰神怒'
    }
};

let current = 'zh';

export function setLocale(loc) {
    if (STRINGS[loc]) current = loc;
}

export function getLocale() {
    return current;
}

export function t(key) {
    return (STRINGS[current] && STRINGS[current][key]) || STRINGS.zh[key] || key;
}
