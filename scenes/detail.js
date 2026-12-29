// 详情页场景（Feed 首屏上报后自动预加载，也支持 --scene detail 独立冷启动）：
//   - 无缝接续 Feed 中的同一局英雄等级、全部觉醒神装、斩杀数与波次进度
//   - 全屏安全区隐形触摸拖动自由走位（隐藏左下摇杆 UI）+ 左上「冥焰神怒」主动爆裂技
//   - 顶部三键控制条（换战区 / 冥夜圣镜与流派化身 / 冥想驻留）+ 升级三选一石碑 + 混沌赌博契约面板 + 冥夜圣镜永久养成面板 + 战绩结算
//   - 全程画布内原位呈现，不弹业务浮层/Toast/底栏

import { GameState } from '../src/config.js';
import { t } from '../src/i18n.js';
import { getStage } from '../src/stages.js';
import { HADES, drawAvatarFrame, drawHadesPlaque } from '../src/hades-art.js';
import { formatTime, renderBanner, renderBoonCard, renderTopHud } from '../src/hud-shared.js';
import { PASSIVES, WEAPONS } from '../src/data.js';
import { BUILD_SCHOOLS, CHAOS_PACTS, HERO_ASPECTS, MIRROR_TALENTS, getTalentCost } from '../src/roguelite.js';

const JOYSTICK_MAX_R = 76;
const JOYSTICK_DEADZONE = 0.14;
const TAP_SLOP = 22;

function hitRect(p, r, pad = 0) {
    return r && p.x >= r.x - pad && p.x <= r.x + r.width + pad && p.y >= r.y - pad && p.y <= r.y + r.height + pad;
}

export function createScene() {
    let app = null;
    let cachedBox = null;
    let cachedMetrics = null;

    // 隐形全屏拖动摇杆触点 + PC 键盘方向控制 + PC 鼠标点哪去哪（仅独立网页版增强）
    let joyPointerId = null;
    let joyOrigin = { x: 0, y: 0 };
    let moveVec = { x: 0, y: 0 };
    let mouseHoldId = null;
    let clickTarget = null; // { x, y } 世界坐标
    let clickMarkerPulse = 0;
    const keysDown = new Set();
    let keyListenerBound = false;

    function setMouseTargetFromDesign(p) {
        if (!app || !app.session?.player) return;
        const m = metrics();
        const player = app.session.player;
        clickTarget = {
            x: p.x + (player.x - m.heroScreenX),
            y: p.y + (player.y - m.heroScreenY)
        };
        clickMarkerPulse = 0.45;
    }

    function getCombinedMoveVec() {
        let kx = 0;
        let ky = 0;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) kx -= 1;
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) kx += 1;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) ky -= 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) ky += 1;
        if (kx !== 0 || ky !== 0) {
            clickTarget = null;
            const len = Math.hypot(kx, ky) || 1;
            return { x: kx / len, y: ky / len };
        }
        if (joyPointerId !== null) {
            clickTarget = null;
            return moveVec;
        }
        if (clickTarget && app?.session?.state === GameState.PLAYING && app.session.player && !app.session.player.dead) {
            const dx = clickTarget.x - app.session.player.x;
            const dy = clickTarget.y - app.session.player.y;
            const dist = Math.hypot(dx, dy);
            if (dist <= 10) {
                if (mouseHoldId === null) clickTarget = null;
                return { x: 0, y: 0 };
            }
            return { x: dx / dist, y: dy / dist };
        }
        return moveVec;
    }

    function onKeyDown(ev) {
        if (!app) return;
        const code = ev.code;
        if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
            ev.preventDefault();
        }
        if (code === 'Space' || code === 'KeyQ' || code === 'KeyR') {
            app.session.audio.unlock();
            if (app.session.castStyxWrath()) app.vibrate();
            app.invalidate();
            return;
        }
        if (code === 'KeyP' || code === 'Escape') {
            if (app.session.state === GameState.PLAYING || app.session.state === GameState.PAUSED) {
                app.session.togglePause();
                app.invalidate();
            }
            return;
        }
        keysDown.add(code);
    }

    function onKeyUp(ev) {
        keysDown.delete(ev.code);
    }

    // 按钮点按触点与圣殿分页（主动技能使用独立触点 ID，与拖屏走位完全解耦支持真机多点并发）
    let btnPress = null;
    let wrathPressId = null;
    let sanctuaryTab = 'main'; // 'main' | 'recipes'

    function metrics() {
        const box = app.box;
        const safe = app.safe || box;
        if (cachedBox === box && cachedMetrics) return cachedMetrics;

        const safeWidth = Math.max(220, safe.right - safe.left);
        const headerTop = safe.top + 6;
        const headerBand = app.centeredBand(headerTop, headerTop + 136);

        // 顶部三键战术栏（换战区 | 圣镜/流派 | 冥想驻留，每键宽 >= 88、高 88）
        const topCtrl = app.placeCenteredHitbox({
            width: Math.min(544, safeWidth - 12),
            height: 88,
            preferredY: headerTop + 136 + 10 + 44,
            hardMinWidth: 276,
            minHeight: 88
        });
        const ctrlGap = 8;
        const triW = (topCtrl.width - ctrlGap * 2) / 3;
        const stageBtn = { x: topCtrl.x, y: topCtrl.y, width: triW, height: topCtrl.height };
        const sanctuaryBtn = { x: topCtrl.x + triW + ctrlGap, y: topCtrl.y, width: triW, height: topCtrl.height };
        const pauseBtn = { x: topCtrl.x + (triW + ctrlGap) * 2, y: topCtrl.y, width: triW, height: topCtrl.height };

        // 左上角「冥焰神怒」主动爆裂技按钮（固定于换战区正下方左侧安全区，避开 avoidAreas）
        const wrathW = Math.min(180, Math.max(132, Math.round(safeWidth * 0.26)));
        const wrathH = 92;
        let wrathX = Math.max(safe.left + 16, 20);
        let wrathY = topCtrl.y + topCtrl.height + 12;
        for (const a of (app.avoids || [])) {
            const overlapX = wrathX < a.right + 8 && wrathX + wrathW > a.left - 8;
            const overlapY = wrathY < a.bottom + 8 && wrathY + wrathH > a.top - 8;
            if (overlapX && overlapY) {
                wrathY = Math.min(safe.bottom - wrathH - 16, a.bottom + 10);
            }
        }
        const wrathBtn = { x: wrathX, y: wrathY, width: wrathW, height: wrathH };

        // 升级三选一 / 混沌契约 / 暂停 / 结算 原位居中卡片组
        const centerPanel = app.placeCenteredHitbox({
            width: Math.min(528, safeWidth - 14),
            height: 500,
            preferredY: Math.round((topCtrl.y + topCtrl.height + safe.bottom - 28) / 2),
            hardMinWidth: 248,
            minHeight: 360,
            bottomGap: 28
        });

        const levelCards = [];
        const cardGap = 10;
        const levelRerollH = 76;
        const cardH = Math.max(92, (centerPanel.height - 62 - levelRerollH - cardGap * 3) / 3);
        for (let i = 0; i < 3; i++) {
            levelCards.push({
                index: i,
                x: centerPanel.x,
                y: centerPanel.y + 56 + i * (cardH + cardGap),
                width: centerPanel.width,
                height: cardH
            });
        }
        const levelRerollBtn = {
            x: centerPanel.x,
            y: centerPanel.y + 56 + 3 * (cardH + cardGap),
            width: centerPanel.width,
            height: levelRerollH
        };

        // 混沌契约：3 张契约卡 + 底部稳健汲魂保底键
        const chaosCards = [];
        const chaosSafeH = 72;
        const chaosCardH = Math.max(92, (centerPanel.height - 64 - chaosSafeH - 30) / 3);
        for (let i = 0; i < 3; i++) {
            chaosCards.push({
                index: i,
                x: centerPanel.x,
                y: centerPanel.y + 56 + i * (chaosCardH + 10),
                width: centerPanel.width,
                height: chaosCardH
            });
        }
        const chaosSafeBtn = {
            x: centerPanel.x,
            y: centerPanel.y + centerPanel.height - chaosSafeH,
            width: centerPanel.width,
            height: chaosSafeH
        };

        // 冥夜圣镜 + 四大英雄化身圣殿面板（全安全区居中大石碑）
        const sanctAvailH = Math.max(520, safe.bottom - (topCtrl.y + topCtrl.height + 16) - 18);
        const sanctuaryPanel = app.placeCenteredHitbox({
            width: Math.min(548, safeWidth - 10),
            height: Math.min(790, sanctAvailH),
            preferredY: Math.round((topCtrl.y + topCtrl.height + 16 + safe.bottom - 18) / 2),
            hardMinWidth: 260,
            minHeight: 480,
            bottomGap: 18
        });

        // 圣殿内布局：标题(50) + 分页栏(48) + 4 英雄 2x2 + 分隔标题(28) + 6 天赋 2x3 + 底部双按钮(82)
        const sPad = 12;
        const sInnerW = sanctuaryPanel.width - sPad * 2;
        const sGridGap = 8;
        const halfW = (sInnerW - sGridGap) / 2;
        const sFooterH = 82;
        const sHeaderH = 48;
        const sTabH = 48;
        const sTabY = sanctuaryPanel.y + sHeaderH + 2;
        const sanctTabMainBtn = { x: sanctuaryPanel.x + sPad, y: sTabY, width: halfW, height: sTabH };
        const sanctTabRecipesBtn = { x: sanctuaryPanel.x + sPad + halfW + sGridGap, y: sTabY, width: halfW, height: sTabH };

        const sMidTitleH = 26;
        const contentTop = sTabY + sTabH + 8;
        const sBodyH = Math.max(280, sanctuaryPanel.height - (contentTop - sanctuaryPanel.y) - sMidTitleH - sFooterH - 22);
        const aspectRowH = Math.max(54, Math.floor(sBodyH * 0.44 / 3));
        const talentRowH = Math.max(54, Math.floor((sBodyH - aspectRowH * 3 - sGridGap * 2 - 14) / 3));

        const aspectCards = [];
        const aspectTop = contentTop;
        for (let i = 0; i < HERO_ASPECTS.length; i++) {
            const isLastOdd = i === HERO_ASPECTS.length - 1 && HERO_ASPECTS.length % 2 === 1;
            const col = i % 2;
            const row = Math.floor(i / 2);
            aspectCards.push({
                id: HERO_ASPECTS[i].id,
                x: isLastOdd ? sanctuaryPanel.x + sPad : sanctuaryPanel.x + sPad + col * (halfW + sGridGap),
                y: aspectTop + row * (aspectRowH + sGridGap),
                width: isLastOdd ? sInnerW : halfW,
                height: aspectRowH
            });
        }

        const aspectRows = Math.ceil(HERO_ASPECTS.length / 2);
        const talentTitleY = aspectTop + aspectRows * (aspectRowH + sGridGap) + 12;
        const talentTop = talentTitleY + 16;
        const talentCards = [];
        for (let i = 0; i < MIRROR_TALENTS.length; i++) {
            const col = i % 2;
            const row = Math.floor(i / 2);
            talentCards.push({
                id: MIRROR_TALENTS[i].id,
                x: sanctuaryPanel.x + sPad + col * (halfW + sGridGap),
                y: talentTop + row * (talentRowH + sGridGap),
                width: halfW,
                height: talentRowH
            });
        }

        // 流派配方图鉴 5 张横排卡区域
        const schoolIds = ['crimson', 'assassin', 'arcane', 'fortress', 'inferno'];
        const recipeTotalH = Math.max(300, sanctuaryPanel.height - (contentTop - sanctuaryPanel.y) - sFooterH - 22);
        const recipeCardH = Math.max(54, Math.floor((recipeTotalH - sGridGap * (schoolIds.length - 1)) / schoolIds.length));
        const recipeCards = [];
        for (let i = 0; i < schoolIds.length; i++) {
            recipeCards.push({
                id: schoolIds[i],
                x: sanctuaryPanel.x + sPad,
                y: contentTop + i * (recipeCardH + sGridGap),
                width: sInnerW,
                height: recipeCardH
            });
        }

        const sBtnY = sanctuaryPanel.y + sanctuaryPanel.height - sFooterH - 8;
        const sanctResumeBtn = {
            x: sanctuaryPanel.x + sPad,
            y: sBtnY,
            width: halfW,
            height: sFooterH
        };
        const sanctRestartBtn = {
            x: sanctuaryPanel.x + sPad + halfW + sGridGap,
            y: sBtnY,
            width: halfW,
            height: sFooterH
        };

        // 暂停 / 结算弹窗三键（顶部圣镜养成、中间主动作、底部次动作）
        const modalSanctBtn = {
            x: centerPanel.x + centerPanel.width * 0.08,
            y: centerPanel.y + centerPanel.height - 294,
            width: centerPanel.width * 0.84,
            height: 84
        };
        const modalPrimaryBtn = {
            x: centerPanel.x + centerPanel.width * 0.08,
            y: centerPanel.y + centerPanel.height - 198,
            width: centerPanel.width * 0.84,
            height: 86
        };
        const modalSecondaryBtn = {
            x: centerPanel.x + centerPanel.width * 0.08,
            y: centerPanel.y + centerPanel.height - 100,
            width: centerPanel.width * 0.84,
            height: 84
        };

        const heroScreenX = app.W / 2;
        const heroScreenY = Math.round(Math.max(app.H * 0.52, (wrathBtn.y + wrathBtn.height + safe.bottom) * 0.5));
        const bannerY = wrathBtn.y + wrathBtn.height + 30;

        cachedBox = box;
        cachedMetrics = {
            headerBand,
            stageBtn,
            sanctuaryBtn,
            pauseBtn,
            wrathBtn,
            centerPanel,
            levelCards,
            levelRerollBtn,
            chaosCards,
            chaosSafeBtn,
            sanctuaryPanel,
            sanctTabMainBtn,
            sanctTabRecipesBtn,
            recipeCards,
            aspectCards,
            talentTitleY,
            talentCards,
            sanctResumeBtn,
            sanctRestartBtn,
            modalSanctBtn,
            modalPrimaryBtn,
            modalSecondaryBtn,
            heroScreenX,
            heroScreenY,
            bannerY
        };
        return cachedMetrics;
    }

    function resetJoystick() {
        joyPointerId = null;
        mouseHoldId = null;
        clickTarget = null;
        moveVec.x = 0;
        moveVec.y = 0;
    }

    function updateJoystick(p) {
        const dx = p.x - joyOrigin.x;
        const dy = p.y - joyOrigin.y;
        const d = Math.hypot(dx, dy);
        const clamped = Math.min(d, JOYSTICK_MAX_R);
        const dirX = d > 0.001 ? dx / d : 0;
        const dirY = d > 0.001 ? dy / d : 0;

        const mag = clamped / JOYSTICK_MAX_R;
        if (mag < JOYSTICK_DEADZONE) {
            moveVec.x = 0;
            moveVec.y = 0;
        } else {
            const scaled = (mag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
            moveVec.x = dirX * scaled;
            moveVec.y = dirY * scaled;
        }
    }

    return {
        mount(hostApp) {
            app = hostApp;
            cachedBox = null;
            cachedMetrics = null;
            btnPress = null;
            resetJoystick();
            keysDown.clear();
            if (!keyListenerBound && typeof window !== 'undefined') {
                window.addEventListener('keydown', onKeyDown);
                window.addEventListener('keyup', onKeyUp);
                keyListenerBound = true;
            }
            app.session.setSceneMode('detail');
            if (app.session.boonCount > 0 || app.session.kills > 0) {
                app.session.showBanner(`已继承 Lv.${app.session.player.level} 神装 · 拖动屏幕自由走位`, 2.2);
            } else {
                app.session.showBanner('拖动屏幕走位 · 寻找混沌祭坛与精英圣匣', 2.2);
            }
        },

        unmount() {
            resetJoystick();
            keysDown.clear();
            if (keyListenerBound && typeof window !== 'undefined') {
                window.removeEventListener('keydown', onKeyDown);
                window.removeEventListener('keyup', onKeyUp);
                keyListenerBound = false;
            }
            btnPress = null;
            wrathPressId = null;
            cachedBox = null;
            cachedMetrics = null;
            app = null;
        },

        onLayout() {
            resetJoystick();
            btnPress = null;
            wrathPressId = null;
            cachedBox = null;
            cachedMetrics = null;
        },

        cancelPress() {
            resetJoystick();
            btnPress = null;
            wrathPressId = null;
        },

        update(dt) {
            if (!app) return false;
            if (clickMarkerPulse > 0) clickMarkerPulse = Math.max(0, clickMarkerPulse - dt);
            if (app.session.state !== GameState.PLAYING) {
                mouseHoldId = null;
                clickTarget = null;
            }
            app.session.update(dt, getCombinedMoveVec());
            return app.session.state === GameState.PLAYING ||
                app.session.bannerTimer > 0 ||
                app.session.effects.flash.alpha > 0;
        },

        onPointer(type, p, e) {
            if (!app || !app.box) return;
            const session = app.session;
            const m = metrics();

            if (type === 'pointerdown') {
                session.audio.unlock();

                // 1) 升级三选一状态（含每次 1 次免费刷新按钮）
                if (session.state === GameState.LEVEL_UP) {
                    for (let i = 0; i < m.levelCards.length; i++) {
                        if (hitRect(p, m.levelCards[i]) && session.detailLevelChoices[i]) {
                            btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'levelup', index: i, rect: m.levelCards[i], moved: false };
                            app.invalidate();
                            return;
                        }
                    }
                    if (hitRect(p, m.levelRerollBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'level_reroll', rect: m.levelRerollBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    return;
                }

                // 2) 混沌赌博祭坛随机契约状态
                if (session.state === GameState.CHAOS_PACT) {
                    const pacts = session.activeChaosChoices?.length ? session.activeChaosChoices : CHAOS_PACTS.slice(0, 3);
                    for (let i = 0; i < m.chaosCards.length; i++) {
                        if (hitRect(p, m.chaosCards[i]) && pacts[i]) {
                            btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'chaos', pactId: pacts[i].id, rect: m.chaosCards[i], moved: false };
                            app.invalidate();
                            return;
                        }
                    }
                    if (hitRect(p, m.chaosSafeBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'chaos', pactId: 'safe_harvest', rect: m.chaosSafeBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    return;
                }

                // 3) 冥夜圣镜与英雄化身圣殿状态
                if (session.state === GameState.SANCTUARY) {
                    if (hitRect(p, m.sanctuaryBtn) || hitRect(p, m.sanctResumeBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanct_close', rect: hitRect(p, m.sanctuaryBtn) ? m.sanctuaryBtn : m.sanctResumeBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.sanctRestartBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanct_restart', rect: m.sanctRestartBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.sanctTabMainBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanct_tab', tab: 'main', rect: m.sanctTabMainBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.sanctTabRecipesBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanct_tab', tab: 'recipes', rect: m.sanctTabRecipesBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (sanctuaryTab === 'main') {
                        for (const ac of m.aspectCards) {
                            if (hitRect(p, ac)) {
                                btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'aspect', targetId: ac.id, rect: ac, moved: false };
                                app.invalidate();
                                return;
                            }
                        }
                        for (const tc of m.talentCards) {
                            if (hitRect(p, tc)) {
                                btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'talent', targetId: tc.id, rect: tc, moved: false };
                                app.invalidate();
                                return;
                            }
                        }
                    }
                    return;
                }

                // 4) 暂停状态
                if (session.state === GameState.PAUSED) {
                    if (hitRect(p, m.modalSanctBtn) || hitRect(p, m.sanctuaryBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanctuary', rect: hitRect(p, m.sanctuaryBtn) ? m.sanctuaryBtn : m.modalSanctBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.modalPrimaryBtn) || hitRect(p, m.pauseBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'resume', rect: hitRect(p, m.pauseBtn) ? m.pauseBtn : m.modalPrimaryBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.modalSecondaryBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'restart', rect: m.modalSecondaryBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    return;
                }

                // 5) 阵亡结算状态
                if (session.state === GameState.GAMEOVER) {
                    if (hitRect(p, m.modalSanctBtn) || hitRect(p, m.sanctuaryBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanctuary', rect: hitRect(p, m.sanctuaryBtn) ? m.sanctuaryBtn : m.modalSanctBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.modalPrimaryBtn) || hitRect(p, m.modalSecondaryBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'restart', rect: hitRect(p, m.modalPrimaryBtn) ? m.modalPrimaryBtn : m.modalSecondaryBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    return;
                }

                // 6) 战斗中按钮优先判定（LOL 鼠标右键直接点地走位不误触按钮）
                const isMouse = e.pointerType === 'mouse' || (typeof e.button === 'number' && e.button === 2);
                const isRightClick = typeof e.button === 'number' && e.button === 2;
                if (!isRightClick) {
                    if (hitRect(p, m.wrathBtn, 16)) {
                        wrathPressId = e.pointerId;
                        if (session.castStyxWrath()) {
                            app.vibrate();
                        }
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.stageBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'stage', rect: m.stageBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.sanctuaryBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'sanctuary', rect: m.sanctuaryBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                    if (hitRect(p, m.pauseBtn)) {
                        btnPress = { id: e.pointerId, x: e.clientX, y: e.clientY, kind: 'pause', rect: m.pauseBtn, moved: false };
                        app.invalidate();
                        return;
                    }
                }

                // 7) LOL 风格 PC 鼠标点哪去哪（左键/右键单击前往 + 按住鼠标实时跟随）
                if (isMouse) {
                    mouseHoldId = e.pointerId;
                    setMouseTargetFromDesign(p);
                    app.invalidate();
                    return;
                }

                // 8) 触屏安全区内其余空白位置起手：隐形全屏拖屏走位（仅在无摇杆触点占用时接管）
                if (joyPointerId === null && app.isPointInteractive(p, { avoidGap: 6 })) {
                    joyPointerId = e.pointerId;
                    joyOrigin = { x: p.x, y: p.y };
                    moveVec.x = 0;
                    moveVec.y = 0;
                    app.invalidate();
                }
                return;
            }

            if (mouseHoldId !== null && e.pointerId === mouseHoldId) {
                if (type === 'pointermove') {
                    setMouseTargetFromDesign(p);
                    app.invalidate();
                } else {
                    mouseHoldId = null;
                }
                return;
            }

            if (wrathPressId !== null && e.pointerId === wrathPressId) {
                if (type === 'pointerup' || type === 'pointercancel') {
                    wrathPressId = null;
                    app.invalidate();
                }
                return;
            }

            if (joyPointerId !== null && e.pointerId === joyPointerId) {
                if (type === 'pointermove') {
                    updateJoystick(p);
                } else {
                    resetJoystick();
                }
                return;
            }

            if (btnPress && e.pointerId === btnPress.id) {
                if (!btnPress.moved && Math.hypot(e.clientX - btnPress.x, e.clientY - btnPress.y) > TAP_SLOP) {
                    btnPress.moved = true;
                }
                if (type === 'pointerup' && !btnPress.moved && hitRect(p, btnPress.rect)) {
                    if (btnPress.kind === 'wrath') {
                        session.castStyxWrath();
                    } else if (btnPress.kind === 'stage') {
                        session.cycleStage();
                        app.vibrate();
                    } else if (btnPress.kind === 'sanctuary') {
                        session.openSanctuary();
                        app.vibrate();
                    } else if (btnPress.kind === 'sanct_close') {
                        session.closeSanctuary(false);
                        app.vibrate();
                    } else if (btnPress.kind === 'sanct_restart') {
                        session.closeSanctuary(true);
                        app.vibrate();
                    } else if (btnPress.kind === 'sanct_tab') {
                        sanctuaryTab = btnPress.tab;
                        app.vibrate();
                    } else if (btnPress.kind === 'aspect') {
                        session.selectOrUnlockAspect(btnPress.targetId);
                        app.vibrate();
                    } else if (btnPress.kind === 'talent') {
                        session.upgradeMirrorTalent(btnPress.targetId);
                        app.vibrate();
                    } else if (btnPress.kind === 'chaos') {
                        session.applyChaosPact(btnPress.pactId);
                        app.vibrate();
                    } else if (btnPress.kind === 'pause' || btnPress.kind === 'resume') {
                        session.togglePause();
                        app.vibrate();
                    } else if (btnPress.kind === 'restart') {
                        session.startNewRun();
                        session.setSceneMode('detail');
                        app.vibrate();
                    } else if (btnPress.kind === 'levelup') {
                        const choice = session.detailLevelChoices[btnPress.index];
                        if (choice) session.pickBoon(choice, false);
                    } else if (btnPress.kind === 'level_reroll') {
                        if (session.rerollDetailLevelChoices()) app.vibrate();
                    }
                }
                if (type === 'pointerup' || type === 'pointercancel') {
                    btnPress = null;
                    app.invalidate();
                }
            }
        },

        render(ctx) {
            if (!app) return;
            const session = app.session;
            if (!app.box) {
                session.renderWorld(ctx, app, app.W / 2, app.H * 0.45);
                return;
            }

            const m = metrics();
            const font = app.font;
            const shards = session.save?.meta?.soulShards || 0;

            // 1) 100% 铺满视口的哈迪斯冥界战场
            session.renderWorld(ctx, app, m.heroScreenX, m.heroScreenY);
            app.applyDesignTransform(ctx);

            // 1.5) LOL 风格鼠标点击地面四向汇聚箭头 + 双层涟漪落点标记
            if (clickTarget && session.state === GameState.PLAYING && session.player) {
                const tx = clickTarget.x - (session.player.x - m.heroScreenX);
                const ty = clickTarget.y - (session.player.y - m.heroScreenY);
                const frac = clickMarkerPulse > 0 ? (1 - clickMarkerPulse / 0.45) : 1;
                const now = performance.now();
                const breath = 1 + Math.sin(now * 0.014) * 0.12;
                ctx.save();
                ctx.translate(tx, ty);
                if (frac < 1) {
                    ctx.globalAlpha = Math.max(0, 0.85 * (1 - frac));
                    ctx.strokeStyle = HADES.JADE_BRIGHT;
                    ctx.lineWidth = 3.2;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, 14 + frac * 34, (14 + frac * 34) * 0.58, 0, 0, Math.PI * 2);
                    ctx.stroke();
                }
                ctx.globalAlpha = 0.82;
                ctx.strokeStyle = HADES.JADE_BRIGHT;
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.ellipse(0, 0, 14 * breath, 8.5 * breath, 0, 0, Math.PI * 2);
                ctx.stroke();
                const arrowDist = frac < 1 ? (30 - frac * 18) : 12 * breath;
                ctx.globalAlpha = frac < 1 ? 0.95 : 0.72;
                for (let k = 0; k < 4; k++) {
                    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
                    ctx.save();
                    ctx.rotate(a);
                    ctx.fillStyle = HADES.INK;
                    ctx.beginPath();
                    ctx.moveTo(arrowDist - 2, 0);
                    ctx.lineTo(arrowDist + 9, -6);
                    ctx.lineTo(arrowDist + 9, 6);
                    ctx.closePath();
                    ctx.fill();
                    ctx.fillStyle = HADES.JADE_BRIGHT;
                    ctx.beginPath();
                    ctx.moveTo(arrowDist, 0);
                    ctx.lineTo(arrowDist + 7.5, -4.5);
                    ctx.lineTo(arrowDist + 7.5, 4.5);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }
                ctx.restore();
            }

            // 2) 顶部状态石碑 + 三键战术栏（换战区 | 圣镜/流派 | 冥想驻留）
            renderTopHud(ctx, app, session, m.headerBand);

            const stagePressed = btnPress?.kind === 'stage' && !btnPress.moved;
            drawHadesPlaque(ctx, m.stageBtn.x, m.stageBtn.y, m.stageBtn.width, m.stageBtn.height, {
                cut: 11,
                shadowDx: 4,
                shadowDy: 4,
                pressed: stagePressed,
                bg: 'rgba(20, 15, 32, 0.92)',
                border: HADES.JADE
            });
            ctx.fillStyle = HADES.JADE_BRIGHT;
            app.drawFittedText(
                ctx,
                `战区·${getStage(session.stageId).name.slice(0, 3)}`,
                m.stageBtn.x + m.stageBtn.width / 2,
                m.stageBtn.y + m.stageBtn.height / 2,
                m.stageBtn.width - 14,
                m.stageBtn.height - 14,
                { fontSize: 19, minFontSize: 13, fontWeight: 'bold', fontFamily: font, maxLines: 2 }
            );

            const sanctPressed = (btnPress?.kind === 'sanctuary' || btnPress?.kind === 'sanct_close') && !btnPress.moved;
            drawHadesPlaque(ctx, m.sanctuaryBtn.x, m.sanctuaryBtn.y, m.sanctuaryBtn.width, m.sanctuaryBtn.height, {
                cut: 11,
                shadowDx: 4,
                shadowDy: 4,
                pressed: sanctPressed,
                bg: session.state === GameState.SANCTUARY ? '#4a1b6e' : 'rgba(34, 16, 52, 0.94)',
                border: HADES.PURPLE
            });
            ctx.fillStyle = '#e5c2ff';
            app.drawFittedText(
                ctx,
                `★ 圣镜/流派`,
                m.sanctuaryBtn.x + m.sanctuaryBtn.width / 2,
                m.sanctuaryBtn.y + m.sanctuaryBtn.height * 0.38,
                m.sanctuaryBtn.width - 12,
                28,
                { fontSize: 18, minFontSize: 12, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );
            ctx.fillStyle = HADES.GOLD_BRIGHT;
            app.drawFittedText(
                ctx,
                `◆ ${shards} 冥魂`,
                m.sanctuaryBtn.x + m.sanctuaryBtn.width / 2,
                m.sanctuaryBtn.y + m.sanctuaryBtn.height * 0.72,
                m.sanctuaryBtn.width - 12,
                22,
                { fontSize: 15, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );

            const pausePressed = (btnPress?.kind === 'pause' || btnPress?.kind === 'resume') && !btnPress.moved;
            drawHadesPlaque(ctx, m.pauseBtn.x, m.pauseBtn.y, m.pauseBtn.width, m.pauseBtn.height, {
                cut: 11,
                shadowDx: 4,
                shadowDy: 4,
                pressed: pausePressed,
                bg: 'rgba(20, 15, 32, 0.92)',
                border: HADES.GOLD
            });
            ctx.fillStyle = HADES.GOLD_BRIGHT;
            app.drawFittedText(
                ctx,
                session.state === GameState.PAUSED ? '▶ 继续厮杀' : '● 冥想驻留',
                m.pauseBtn.x + m.pauseBtn.width / 2,
                m.pauseBtn.y + m.pauseBtn.height / 2,
                m.pauseBtn.width - 14,
                m.pauseBtn.height - 14,
                { fontSize: 19, minFontSize: 13, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );

            renderBanner(ctx, app, session, m.bannerY);

            // 3) 战斗中左上「冥焰神怒」主动大招按钮（全屏隐形摇杆保留触控走位不渲染 UI）
            if (session.state === GameState.PLAYING) {
                const ready = session.wrathCooldown <= 0;
                const wrathPressed = wrathPressId !== null;
                drawHadesPlaque(ctx, m.wrathBtn.x, m.wrathBtn.y, m.wrathBtn.width, m.wrathBtn.height, {
                    cut: 14,
                    shadowDx: 5,
                    shadowDy: 6,
                    pressed: wrathPressed,
                    bg: ready ? '#a81c2c' : 'rgba(24, 20, 36, 0.92)',
                    border: ready ? HADES.GOLD_BRIGHT : HADES.MUTED,
                    borderWidth: ready ? 3.2 : 2,
                    highlightColor: ready ? 'rgba(255, 107, 53, 0.25)' : null
                });
                ctx.fillStyle = ready ? HADES.IVORY : HADES.MUTED;
                app.drawFittedText(
                    ctx,
                    ready ? '★ 冥焰神怒' : `充能 ${session.wrathCooldown.toFixed(1)}s`,
                    m.wrathBtn.x + m.wrathBtn.width / 2,
                    m.wrathBtn.y + m.wrathBtn.height * 0.40,
                    m.wrathBtn.width - 16,
                    34,
                    { fontSize: 22, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );
                ctx.fillStyle = ready ? HADES.GOLD_BRIGHT : HADES.MUTED;
                app.drawFittedText(
                    ctx,
                    ready ? '点击全屏震爆' : '冷却恢复中',
                    m.wrathBtn.x + m.wrathBtn.width / 2,
                    m.wrathBtn.y + m.wrathBtn.height * 0.74,
                    m.wrathBtn.width - 16,
                    24,
                    { fontSize: 15, minFontSize: 11, fontFamily: font, maxLines: 1 }
                );

                // 右上镜像位置：连斩 Combo 狂热槽（仅连斩 >= 2 时显示，零遮挡）
                if (session.comboCount >= 2 && session.comboTimer > 0) {
                    const cbW = m.wrathBtn.width;
                    const cbH = 68;
                    const cbX = m.pauseBtn.x + m.pauseBtn.width - cbW;
                    const cbY = m.wrathBtn.y;
                    const tier = session.comboTier || 0;
                    const col = tier >= 3 ? HADES.GOLD_BRIGHT : (tier >= 2 ? HADES.CRIMSON_BRIGHT : '#ff6b35');
                    const tierLabel = tier >= 3 ? '冥焰狂热' : (tier >= 2 ? '狂战' : (tier >= 1 ? '疾刃' : '蓄力中'));
                    drawHadesPlaque(ctx, cbX, cbY, cbW, cbH, {
                        cut: 11,
                        shadowDx: 4,
                        shadowDy: 4,
                        bg: 'rgba(20, 12, 28, 0.92)',
                        border: col,
                        borderWidth: tier >= 2 ? 2.8 : 2
                    });
                    ctx.fillStyle = col;
                    app.drawFittedText(ctx, `${session.comboCount} 连斩`, cbX + cbW / 2, cbY + 23, cbW - 14, 28, {
                        fontSize: 21, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1
                    });
                    ctx.fillStyle = HADES.IVORY;
                    app.drawFittedText(ctx, tierLabel, cbX + cbW / 2, cbY + 46, cbW - 14, 18, {
                        fontSize: 13, minFontSize: 10, fontFamily: font, maxLines: 1
                    });
                    const pct = Math.max(0, Math.min(1, session.comboTimer / (session.comboMaxTimer || 4.2)));
                    ctx.fillStyle = 'rgba(255,255,255,0.16)';
                    ctx.fillRect(cbX + 10, cbY + cbH - 8, cbW - 20, 4);
                    ctx.fillStyle = col;
                    ctx.fillRect(cbX + 10, cbY + cbH - 8, (cbW - 20) * pct, 4);
                }
            }

            // 4) 升级三选一原位石碑面板（动态提示当前主修流派与升阶加成）
            if (session.state === GameState.LEVEL_UP) {
                const cp = m.centerPanel;
                const res = session.player?.resonance;
                const dom = res?.dominantSchool;
                let lvHeader = `★ ${t('chooseUpgrade')} ★`;
                if (dom) {
                    if (res.hybridPenalty) {
                        lvHeader = `★ 主修【${dom.name}】· 跨3系杂修会稀释伤害 ★`;
                    } else if (res.tier === 0) {
                        lvHeader = `★ 主修【${dom.name} ${res.dominantPoints}/3】· 满3点激活I阶+22%伤 ★`;
                    } else if (res.tier === 1) {
                        lvHeader = `★ 【${dom.name} I阶 ${res.dominantPoints}/6】· 满6点升II阶+52%伤 ★`;
                    } else if (res.tier === 2) {
                        lvHeader = `★ 【${dom.name} II阶 ${res.dominantPoints}/10】· 满10点升宗师+95%伤 ★`;
                    } else {
                        lvHeader = `★ 【${dom.name} III阶宗师】· 优先升满5级羁绊超武 ★`;
                    }
                }
                drawHadesPlaque(ctx, cp.x - 10, cp.y - 8, cp.width + 20, 54, {
                    cut: 10,
                    bg: '#7a1220',
                    border: dom ? dom.color : HADES.GOLD_BRIGHT
                });
                ctx.fillStyle = HADES.GOLD_BRIGHT;
                app.drawFittedText(ctx, lvHeader, cp.x + cp.width / 2, cp.y + 19, cp.width - 12, 36, {
                    fontSize: 22,
                    minFontSize: 13,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });

                for (let i = 0; i < m.levelCards.length; i++) {
                    const choice = session.detailLevelChoices[i];
                    if (!choice) continue;
                    const isPressed = btnPress?.kind === 'levelup' && btnPress.index === i && !btnPress.moved;
                    renderBoonCard(ctx, app, session, choice, m.levelCards[i], isPressed, true);
                }

                // 升级三选一底部：每次升级免费刷新 1 次技能按钮
                const lr = m.levelRerollBtn;
                const canLr = session.levelRerollsLeft > 0;
                const lrPressed = btnPress?.kind === 'level_reroll' && !btnPress.moved;
                drawHadesPlaque(ctx, lr.x, lr.y, lr.width, lr.height, {
                    cut: 10,
                    pressed: lrPressed && canLr,
                    bg: canLr ? 'rgba(20, 34, 48, 0.96)' : 'rgba(22, 18, 32, 0.90)',
                    border: canLr ? HADES.JADE_BRIGHT : HADES.MUTED,
                    borderWidth: canLr ? 2.8 : 1.8
                });
                ctx.fillStyle = canLr ? HADES.JADE_BRIGHT : HADES.MUTED;
                app.drawFittedText(
                    ctx,
                    canLr ? '↻ 刷新本次技能（剩余 1 次）' : '↻ 本次升级已刷新（0/1）',
                    lr.x + lr.width / 2,
                    lr.y + lr.height / 2,
                    lr.width - 24,
                    32,
                    { fontSize: 20, minFontSize: 13, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );
            }

            // 5) 混沌赌博祭坛随机三选一契约面板
            if (session.state === GameState.CHAOS_PACT) {
                const cp = m.centerPanel;
                const pacts = session.activeChaosChoices?.length ? session.activeChaosChoices : CHAOS_PACTS.slice(0, 3);
                drawHadesPlaque(ctx, cp.x - 10, cp.y - 8, cp.width + 20, 54, {
                    cut: 10,
                    bg: '#361354',
                    border: HADES.PURPLE
                });
                ctx.fillStyle = '#e5c2ff';
                app.drawFittedText(ctx, '◆ 混沌试炼祭坛 · 随机神魔契约 ◆', cp.x + cp.width / 2, cp.y + 19, cp.width - 12, 34, {
                    fontSize: 23,
                    minFontSize: 15,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });

                for (let i = 0; i < m.chaosCards.length; i++) {
                    const pact = pacts[i];
                    if (!pact) continue;
                    const r = m.chaosCards[i];
                    const isPressed = btnPress?.kind === 'chaos' && btnPress.pactId === pact.id && !btnPress.moved;
                    drawHadesPlaque(ctx, r.x, r.y, r.width, r.height, {
                        cut: 12,
                        pressed: isPressed,
                        bg: 'rgba(20, 12, 32, 0.96)',
                        border: pact.border,
                        borderWidth: 3
                    });
                    ctx.fillStyle = HADES.GOLD_BRIGHT;
                    app.drawFittedText(ctx, pact.title, r.x + r.width / 2, r.y + r.height * 0.26, r.width - 24, 28, {
                        fontSize: 22,
                        minFontSize: 15,
                        fontWeight: 'bold',
                        fontFamily: font,
                        maxLines: 1
                    });
                    ctx.fillStyle = HADES.CRIMSON_BRIGHT;
                    app.drawFittedText(ctx, pact.risk, r.x + r.width / 2, r.y + r.height * 0.56, r.width - 24, 24, {
                        fontSize: 17,
                        minFontSize: 12,
                        fontWeight: 'bold',
                        fontFamily: font,
                        maxLines: 1
                    });
                    ctx.fillStyle = HADES.JADE_BRIGHT;
                    app.drawFittedText(ctx, pact.reward, r.x + r.width / 2, r.y + r.height * 0.82, r.width - 24, 24, {
                        fontSize: 17,
                        minFontSize: 12,
                        fontFamily: font,
                        maxLines: 1
                    });
                }

                const sb = m.chaosSafeBtn;
                const sPressed = btnPress?.kind === 'chaos' && btnPress.pactId === 'safe_harvest' && !btnPress.moved;
                drawHadesPlaque(ctx, sb.x, sb.y, sb.width, sb.height, {
                    cut: 10,
                    pressed: sPressed,
                    bg: 'rgba(18, 28, 36, 0.95)',
                    border: HADES.JADE
                });
                ctx.fillStyle = HADES.IVORY;
                app.drawFittedText(ctx, '稳健汲魂：放弃赌博（+15生命 · +8冥魂）', sb.x + sb.width / 2, sb.y + sb.height / 2, sb.width - 20, 32, {
                    fontSize: 19,
                    minFontSize: 13,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });
            }

            // 6) 冥夜圣镜（局外永久天赋）与四大英雄流派化身面板
            if (session.state === GameState.SANCTUARY) {
                const sp = m.sanctuaryPanel;
                const meta = session.save?.meta || {};
                const unlocked = meta.unlockedAspects || { zagreus: true, artemis: true };
                const talents = meta.talents || {};

                drawHadesPlaque(ctx, sp.x, sp.y, sp.width, sp.height, {
                    cut: 16,
                    bg: 'rgba(12, 9, 22, 0.97)',
                    border: HADES.PURPLE,
                    borderWidth: 3.5,
                    studs: true
                });

                ctx.fillStyle = HADES.GOLD_BRIGHT;
                app.drawFittedText(
                    ctx,
                    `★ 冥府圣殿 · 流派与配方（◆ ${shards} 冥魂）`,
                    sp.x + sp.width / 2,
                    sp.y + 26,
                    sp.width - 28,
                    32,
                    { fontSize: 20, minFontSize: 13, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );

                // 分页栏：化身/圣镜 | 流派配方图鉴
                const tm = m.sanctTabMainBtn;
                const tr = m.sanctTabRecipesBtn;
                drawHadesPlaque(ctx, tm.x, tm.y, tm.width, tm.height, {
                    cut: 8,
                    shadowDx: 2,
                    shadowDy: 2,
                    bg: sanctuaryTab === 'main' ? '#5e1d7a' : 'rgba(22, 17, 34, 0.92)',
                    border: sanctuaryTab === 'main' ? HADES.GOLD_BRIGHT : HADES.MUTED,
                    borderWidth: sanctuaryTab === 'main' ? 2.6 : 1.6
                });
                ctx.fillStyle = sanctuaryTab === 'main' ? HADES.GOLD_BRIGHT : HADES.MUTED;
                app.drawFittedText(ctx, '★ 化身 / 圣镜养成', tm.x + tm.width / 2, tm.y + tm.height / 2, tm.width - 12, 26, {
                    fontSize: 16, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1
                });

                drawHadesPlaque(ctx, tr.x, tr.y, tr.width, tr.height, {
                    cut: 8,
                    shadowDx: 2,
                    shadowDy: 2,
                    bg: sanctuaryTab === 'recipes' ? '#1c4d54' : 'rgba(22, 17, 34, 0.92)',
                    border: sanctuaryTab === 'recipes' ? HADES.JADE_BRIGHT : HADES.MUTED,
                    borderWidth: sanctuaryTab === 'recipes' ? 2.6 : 1.6
                });
                ctx.fillStyle = sanctuaryTab === 'recipes' ? HADES.JADE_BRIGHT : HADES.MUTED;
                app.drawFittedText(ctx, '◆ 五大流派配方图鉴', tr.x + tr.width / 2, tr.y + tr.height / 2, tr.width - 12, 26, {
                    fontSize: 16, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1
                });

                if (sanctuaryTab === 'recipes') {
                    const res = session.player?.resonance;
                    const nameById = (id) => {
                        for (const w of Object.values(WEAPONS)) if (w.id === id) return w.name;
                        for (const p of Object.values(PASSIVES)) if (p.id === id) return p.name;
                        return id;
                    };
                    for (const rc of m.recipeCards) {
                        const sc = BUILD_SCHOOLS[rc.id];
                        if (!sc) continue;
                        const pts = res?.pointsBySchool?.[rc.id] || 0;
                        const tier = res?.tiersBySchool?.[rc.id] || 0;
                        const tierTxt = tier >= 3 ? 'III阶宗师' : (tier > 0 ? `${['', 'I', 'II'][tier]}阶` : '未共鸣');
                        drawHadesPlaque(ctx, rc.x, rc.y, rc.width, rc.height, {
                            cut: 10,
                            shadowDx: 3,
                            shadowDy: 3,
                            bg: 'rgba(18, 14, 30, 0.95)',
                            border: sc.color,
                            borderWidth: tier > 0 ? 3 : 2
                        });
                        const avSize = Math.min(44, rc.height - 14);
                        drawAvatarFrame(ctx, sc.avatar, rc.x + 12 + avSize / 2, rc.y + rc.height / 2, avSize, sc.color, true);
                        const tx = rc.x + 22 + avSize;
                        const tw = rc.width - avSize - 32;
                        ctx.fillStyle = sc.color;
                        app.drawFittedText(
                            ctx,
                            `【${sc.name}】 当前 ${pts} 点 · ${tierTxt}`,
                            tx + tw / 2,
                            rc.y + rc.height * 0.22,
                            tw,
                            24,
                            { fontSize: 16, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                        );
                        ctx.fillStyle = HADES.IVORY;
                        app.drawFittedText(
                            ctx,
                            `武器：${sc.weapons.map(nameById).join('/')} ｜ 被动：${sc.passives.map(nameById).join('/')}`,
                            tx + tw / 2,
                            rc.y + rc.height * 0.50,
                            tw,
                            22,
                            { fontSize: 12, minFontSize: 9, fontFamily: font, maxLines: 1 }
                        );
                        ctx.fillStyle = HADES.GOLD_BRIGHT;
                        app.drawFittedText(
                            ctx,
                            sc.tierDesc.join(' · '),
                            tx + tw / 2,
                            rc.y + rc.height * 0.78,
                            tw,
                            24,
                            { fontSize: 11, minFontSize: 9, fontFamily: font, maxLines: 1 }
                        );
                    }
                } else {
                // 上半区：4 大英雄流派卡
                for (let i = 0; i < HERO_ASPECTS.length; i++) {
                    const asp = HERO_ASPECTS[i];
                    const r = m.aspectCards[i];
                    const isUnlocked = !!unlocked[asp.id];
                    const isSelected = meta.selectedAspect === asp.id;
                    const isPressed = btnPress?.kind === 'aspect' && btnPress.targetId === asp.id && !btnPress.moved;
                    drawHadesPlaque(ctx, r.x, r.y, r.width, r.height, {
                        cut: 10,
                        shadowDx: 3,
                        shadowDy: 3,
                        pressed: isPressed,
                        bg: isSelected ? 'rgba(84, 22, 46, 0.95)' : 'rgba(22, 17, 34, 0.94)',
                        border: isSelected ? HADES.GOLD_BRIGHT : (isUnlocked ? asp.auraColor : HADES.MUTED),
                        borderWidth: isSelected ? 3 : 2
                    });
                    const aSize = Math.min(44, r.height - 14);
                    drawAvatarFrame(ctx, asp.avatar, r.x + 10 + aSize / 2, r.y + r.height / 2, aSize, asp.auraColor, true);
                    const ax = r.x + 18 + aSize;
                    const aw = r.width - aSize - 24;
                    ctx.fillStyle = isSelected ? HADES.GOLD_BRIGHT : HADES.IVORY;
                    const tag = isSelected ? '【已出战】' : (isUnlocked ? '【点击切换】' : `【${asp.cost}魂解锁】`);
                    app.drawFittedText(ctx, `${asp.name} ${tag}`, ax + aw / 2, r.y + r.height * 0.34, aw, 24, {
                        fontSize: 16,
                        minFontSize: 10,
                        fontWeight: 'bold',
                        fontFamily: font,
                        maxLines: 1
                    });
                    ctx.fillStyle = isUnlocked ? HADES.JADE_BRIGHT : HADES.MUTED;
                    app.drawFittedText(ctx, asp.desc, ax + aw / 2, r.y + r.height * 0.70, aw, 22, {
                        fontSize: 13,
                        minFontSize: 9,
                        fontFamily: font,
                        maxLines: 1
                    });
                }

                // 中间标题：冥夜圣镜永久天赋
                ctx.fillStyle = '#e5c2ff';
                app.drawFittedText(ctx, '◆ 冥夜圣镜 · 局外永久天赋（云存档永久保留）◆', sp.x + sp.width / 2, m.talentTitleY, sp.width - 24, 24, {
                    fontSize: 16,
                    minFontSize: 11,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });

                // 中半区：6 项永久天赋卡
                for (let i = 0; i < MIRROR_TALENTS.length; i++) {
                    const tl = MIRROR_TALENTS[i];
                    const r = m.talentCards[i];
                    const curLv = Number(talents[tl.id]) || 0;
                    const maxed = curLv >= tl.maxLevel;
                    const cost = getTalentCost(tl, curLv);
                    const canAfford = !maxed && shards >= cost;
                    const isPressed = btnPress?.kind === 'talent' && btnPress.targetId === tl.id && !btnPress.moved;
                    drawHadesPlaque(ctx, r.x, r.y, r.width, r.height, {
                        cut: 10,
                        shadowDx: 3,
                        shadowDy: 3,
                        pressed: isPressed,
                        bg: canAfford ? 'rgba(30, 18, 48, 0.96)' : 'rgba(18, 15, 28, 0.92)',
                        border: maxed ? HADES.JADE : (canAfford ? HADES.GOLD_BRIGHT : HADES.MUTED),
                        borderWidth: canAfford ? 2.6 : 1.8
                    });
                    ctx.fillStyle = HADES.IVORY;
                    app.drawFittedText(ctx, `${tl.name} Lv.${curLv}/${tl.maxLevel}`, r.x + r.width / 2, r.y + r.height * 0.28, r.width - 14, 24, {
                        fontSize: 16,
                        minFontSize: 11,
                        fontWeight: 'bold',
                        fontFamily: font,
                        maxLines: 1
                    });
                    ctx.fillStyle = HADES.MUTED;
                    app.drawFittedText(ctx, tl.desc, r.x + r.width / 2, r.y + r.height * 0.56, r.width - 14, 20, {
                        fontSize: 13,
                        minFontSize: 10,
                        fontFamily: font,
                        maxLines: 1
                    });
                    ctx.fillStyle = maxed ? HADES.JADE_BRIGHT : (canAfford ? HADES.GOLD_BRIGHT : HADES.CRIMSON_BRIGHT);
                    app.drawFittedText(ctx, maxed ? '★ 已满级' : `升级：◆ ${cost} 冥魂`, r.x + r.width / 2, r.y + r.height * 0.82, r.width - 14, 20, {
                        fontSize: 14,
                        minFontSize: 10,
                        fontWeight: 'bold',
                        fontFamily: font,
                        maxLines: 1
                    });
                }
                }

                // 底部双按钮：返回当前战局 / 以所选流派重开新局
                const rBtn = m.sanctResumeBtn;
                const rPressed = btnPress?.kind === 'sanct_close' && !btnPress.moved;
                drawHadesPlaque(ctx, rBtn.x, rBtn.y, rBtn.width, rBtn.height, {
                    cut: 12,
                    pressed: rPressed,
                    bg: 'rgba(24, 20, 38, 0.95)',
                    border: HADES.JADE
                });
                ctx.fillStyle = HADES.JADE_BRIGHT;
                app.drawFittedText(ctx, '返回当前战局 ▶', rBtn.x + rBtn.width / 2, rBtn.y + rBtn.height / 2, rBtn.width - 16, 34, {
                    fontSize: 20,
                    minFontSize: 14,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });

                const nBtn = m.sanctRestartBtn;
                const nPressed = btnPress?.kind === 'sanct_restart' && !btnPress.moved;
                drawHadesPlaque(ctx, nBtn.x, nBtn.y, nBtn.width, nBtn.height, {
                    cut: 12,
                    pressed: nPressed,
                    bg: '#9e1b2a',
                    border: HADES.GOLD_BRIGHT
                });
                ctx.fillStyle = HADES.IVORY;
                app.drawFittedText(ctx, '新流派开战 ▶', nBtn.x + nBtn.width / 2, nBtn.y + nBtn.height / 2, nBtn.width - 16, 34, {
                    fontSize: 20,
                    minFontSize: 14,
                    fontWeight: 'bold',
                    fontFamily: font,
                    maxLines: 1
                });
            }

            // 7) 暂停 / 阵亡结算 原位漫画石碑卡（含直达圣镜按钮）
            if (session.state === GameState.PAUSED || session.state === GameState.GAMEOVER) {
                const cp = m.centerPanel;
                const isOver = session.state === GameState.GAMEOVER;
                drawHadesPlaque(ctx, cp.x, cp.y, cp.width, cp.height, {
                    cut: 18,
                    bg: 'rgba(13, 10, 22, 0.96)',
                    border: isOver ? HADES.CRIMSON_BRIGHT : HADES.GOLD_BRIGHT,
                    borderWidth: 3.5,
                    studs: true
                });

                ctx.fillStyle = isOver ? HADES.CRIMSON_BRIGHT : HADES.GOLD_BRIGHT;
                app.drawFittedText(
                    ctx,
                    isOver ? `★ ${t('gameover')} ★` : `★ ${t('paused')} ★`,
                    cp.x + cp.width / 2,
                    cp.y + 48,
                    cp.width - 32,
                    44,
                    { fontSize: 32, minFontSize: 20, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );

                const hs = session.save.highScore;
                ctx.fillStyle = HADES.IVORY;
                app.drawFittedText(
                    ctx,
                    `${t('finalTime')}：${formatTime(session.gameTime)}   ${t('finalKills')}：${session.kills}`,
                    cp.x + cp.width / 2,
                    cp.y + 104,
                    cp.width - 36,
                    32,
                    { fontSize: 22, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );
                ctx.fillStyle = HADES.JADE_BRIGHT;
                app.drawFittedText(
                    ctx,
                    `Lv.${session.player.level} · 最高连斩 ${session.maxCombo || 0} · 冥魂 ◆${shards}`,
                    cp.x + cp.width / 2,
                    cp.y + 144,
                    cp.width - 36,
                    30,
                    { fontSize: 19, minFontSize: 13, fontFamily: font, maxLines: 1 }
                );

                // 直达冥夜圣镜（升天赋 / 换新英雄）
                const msBtn = m.modalSanctBtn;
                const msPressed = btnPress?.kind === 'sanctuary' && !btnPress.moved;
                drawHadesPlaque(ctx, msBtn.x, msBtn.y, msBtn.width, msBtn.height, {
                    cut: 12,
                    pressed: msPressed,
                    bg: '#3c175e',
                    border: HADES.PURPLE,
                    studs: true
                });
                ctx.fillStyle = '#f0d6ff';
                app.drawFittedText(
                    ctx,
                    `★ 冥夜圣镜 · 换流派 / 升天赋 (◆${shards}魂)`,
                    msBtn.x + msBtn.width / 2,
                    msBtn.y + msBtn.height / 2,
                    msBtn.width - 28,
                    msBtn.height - 16,
                    { fontSize: 21, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );

                const pBtn = m.modalPrimaryBtn;
                const pPressed = (btnPress?.kind === 'resume' || (isOver && btnPress?.kind === 'restart')) && !btnPress.moved;
                drawHadesPlaque(ctx, pBtn.x, pBtn.y, pBtn.width, pBtn.height, {
                    cut: 14,
                    pressed: pPressed,
                    bg: '#9e1b2a',
                    border: HADES.GOLD_BRIGHT,
                    studs: true
                });
                ctx.fillStyle = HADES.IVORY;
                app.drawFittedText(
                    ctx,
                    isOver ? `${t('retry')} ▶` : `${t('resume')} ▶`,
                    pBtn.x + pBtn.width / 2,
                    pBtn.y + pBtn.height / 2,
                    pBtn.width - 36,
                    pBtn.height - 16,
                    { fontSize: 26, minFontSize: 17, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                );

                if (!isOver) {
                    const sBtn = m.modalSecondaryBtn;
                    const sPressed = btnPress?.kind === 'restart' && !btnPress.moved;
                    drawHadesPlaque(ctx, sBtn.x, sBtn.y, sBtn.width, sBtn.height, {
                        cut: 14,
                        pressed: sPressed,
                        bg: 'rgba(26, 20, 40, 0.96)',
                        border: HADES.JADE
                    });
                    ctx.fillStyle = HADES.JADE_BRIGHT;
                    app.drawFittedText(
                        ctx,
                        '重新开启新轮回',
                        sBtn.x + sBtn.width / 2,
                        sBtn.y + sBtn.height / 2,
                        sBtn.width - 36,
                        sBtn.height - 16,
                        { fontSize: 23, minFontSize: 15, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
                    );
                }
            }
        }
    };
}
