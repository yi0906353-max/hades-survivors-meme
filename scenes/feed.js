// Feed 沉浸流场景（严格遵守 container.md Feed 规范）：
//   - 仅支持独立单击（TAP_SLOP / TAP_TIME 判定），禁止双击、快速连击、拖动、滑动、长按
//   - 100% 全屏铺满《哈迪斯》黑曜石熔岩战场，英雄在上方主舞台自动风筝割草
//   - 下方居中放置三张奥林匹斯神赐卡（单击立刻觉醒/升级武器并爆发神威火环）与自绘主入口按钮「接管走位 · 杀入深渊」
//   - 全程无业务弹窗、无 Toast、无二级面板

import { t } from '../src/i18n.js';
import { HADES, drawHadesPlaque } from '../src/hades-art.js';
import { renderBanner, renderBoonCard, renderTopHud } from '../src/hud-shared.js';

const TAP_SLOP = 22;
const TAP_TIME = 750;
const ENTRY_MIN_WIDTH = 148;

function hitRect(p, r) {
    return r && p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height;
}

export function createScene() {
    let app = null;
    let press = null;
    let cachedBox = null;
    let cachedMetrics = null;
    let pulseTimer = 0;

    function metrics() {
        const box = app.box;
        const safe = app.safe || box;
        if (cachedBox === box && cachedMetrics) return cachedMetrics;

        const safeWidth = Math.max(200, safe.right - safe.left);
        const headerTop = safe.top + 6;
        const headerBand = app.centeredBand(headerTop, headerTop + 136);

        // 1) 底部双键行：左「↻ 刷新技能」(>= 148×92) + 右自绘详情入口「接管走位 · 杀入深渊 ▶」(>= 220×92)
        const bottomRow = app.placeCenteredHitbox({
            width: Math.min(524, safeWidth - 12),
            height: 92,
            preferredY: safe.bottom - 46 - 36,
            hardMinWidth: 276,
            minHeight: 88,
            bottomGap: 36
        });
        const rowGap = 10;
        const rerollW = Math.max(132, Math.min(176, Math.round(bottomRow.width * 0.34)));
        const rerollBtn = {
            x: bottomRow.x,
            y: bottomRow.y,
            width: rerollW,
            height: bottomRow.height
        };
        const entry = {
            x: bottomRow.x + rerollW + rowGap,
            y: bottomRow.y,
            width: Math.max(ENTRY_MIN_WIDTH, bottomRow.width - rerollW - rowGap),
            height: bottomRow.height
        };

        // 2) 自绘入口上方的三联奥林匹斯神赐卡（每张卡宽高均 >= 88，保证独立单击零死角）
        const boonBottomGap = Math.max(44, safe.bottom - entry.y + 18);
        const boonAreaHit = app.placeCenteredHitbox({
            width: Math.min(536, safeWidth - 8),
            height: 146,
            preferredY: entry.y - 18 - 73,
            hardMinWidth: 276,
            minHeight: 124,
            bottomGap: boonBottomGap
        });

        const choices = app.session.feedBoons || [];
        const cardCount = boonAreaHit.width >= 276 ? Math.min(3, choices.length) : Math.min(2, choices.length);
        const gap = 10;
        const cardW = cardCount > 0 ? (boonAreaHit.width - gap * (cardCount - 1)) / cardCount : boonAreaHit.width;
        const cards = [];
        for (let i = 0; i < cardCount; i++) {
            cards.push({
                index: i,
                x: boonAreaHit.x + i * (cardW + gap),
                y: boonAreaHit.y,
                width: cardW,
                height: boonAreaHit.height
            });
        }

        // 提示条带放在神赐卡正上方
        const hintY = boonAreaHit.y - 24;
        const hintBand = app.centeredBand(hintY - 18, hintY + 18);

        // 英雄构图锚点放在顶部 HUD 与下方神赐卡之间的黄金舞台中心，绝不被任何按钮遮挡
        const stageTop = headerTop + 144;
        const stageBottom = Math.max(stageTop + 140, hintY - 26);
        const heroScreenX = app.W / 2;
        const heroScreenY = Math.round((stageTop + stageBottom) * 0.5);
        const bannerY = stageTop + 28;

        cachedBox = box;
        cachedMetrics = {
            headerBand,
            rerollBtn,
            entry,
            cards,
            hintY,
            hintBand,
            heroScreenX,
            heroScreenY,
            bannerY
        };
        return cachedMetrics;
    }

    return {
        mount(hostApp) {
            app = hostApp;
            press = null;
            pulseTimer = 0;
            cachedBox = null;
            cachedMetrics = null;
            app.session.setSceneMode('feed');
        },

        unmount() {
            press = null;
            cachedBox = null;
            cachedMetrics = null;
            app = null;
        },

        onLayout(sizeChanged) {
            if (sizeChanged) press = null;
            cachedBox = null;
            cachedMetrics = null;
        },

        cancelPress() {
            press = null;
        },

        update(dt) {
            if (!app) return false;
            if (pulseTimer > 0) pulseTimer = Math.max(0, pulseTimer - dt);
            app.session.update(dt, null);
            return true;
        },

        // 严格只响应独立单击（按下未滑动且在 TAP_TIME 内抬起）
        onPointer(type, p, e) {
            if (!app || !app.box) return;
            if (type === 'pointerdown') {
                if (!press || e.timeStamp - press.time > TAP_TIME) {
                    const m = metrics();
                    let hitKind = null;
                    let hitRectTarget = null;
                    let cardIndex = -1;

                    if (hitRect(p, m.entry)) {
                        hitKind = 'entry';
                        hitRectTarget = m.entry;
                    } else if (hitRect(p, m.rerollBtn)) {
                        hitKind = 'reroll';
                        hitRectTarget = m.rerollBtn;
                    } else {
                        for (let i = 0; i < m.cards.length; i++) {
                            if (hitRect(p, m.cards[i])) {
                                hitKind = 'boon';
                                hitRectTarget = m.cards[i];
                                cardIndex = i;
                                break;
                            }
                        }
                    }

                    if (hitKind) {
                        press = {
                            id: e.pointerId,
                            x: e.clientX,
                            y: e.clientY,
                            time: e.timeStamp,
                            moved: false,
                            hitKind,
                            targetRect: hitRectTarget,
                            cardIndex
                        };
                        app.invalidate();
                    }
                }
                return;
            }

            if (!press || e.pointerId !== press.id) return;
            if (!press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP) {
                press.moved = true;
                app.invalidate();
            }

            let action;
            if (type === 'pointerup' && !press.moved && e.timeStamp - press.time <= TAP_TIME) {
                if (press.hitKind === 'entry' && hitRect(p, press.targetRect)) {
                    app.session.audio.unlock();
                    app.vibrate();
                    action = 'enter-detail';
                } else if (press.hitKind === 'reroll' && hitRect(p, press.targetRect)) {
                    if (app.session.rerollFeedBoons()) {
                        pulseTimer = 0.35;
                        app.vibrate();
                    }
                } else if (press.hitKind === 'boon' && hitRect(p, press.targetRect)) {
                    const choice = app.session.feedBoons[press.cardIndex];
                    if (choice && !app.session.feedStarterPicked) {
                        app.session.pickBoon(choice, true);
                    }
                    app.session.audio.unlock();
                    app.vibrate();
                    action = 'enter-detail';
                }
            }

            if (type === 'pointerup' || type === 'pointercancel') {
                press = null;
                app.invalidate();
            }
            return action;
        },

        render(ctx) {
            if (!app) return;
            if (!app.box) {
                app.session.renderWorld(ctx, app, app.W / 2, app.H * 0.42);
                return;
            }

            const m = metrics();
            const session = app.session;
            const font = app.font;

            // 1) 100% 铺满视口的哈迪斯冥界战场与自动割草主体
            session.renderWorld(ctx, app, m.heroScreenX, m.heroScreenY);

            app.applyDesignTransform(ctx);

            // 2) 顶部居中状态石碑与动态神谕横幅
            renderTopHud(ctx, app, session, m.headerBand);
            renderBanner(ctx, app, session, m.bannerY);

            // 3) 单击神赐引导条
            const hintW = Math.min(490, Math.max(220, m.hintBand.width - 12));
            drawHadesPlaque(ctx, m.hintBand.cx - hintW / 2, m.hintY - 17, hintW, 34, {
                cut: 8,
                shadowDx: 3,
                shadowDy: 3,
                bg: 'rgba(13, 10, 20, 0.86)',
                border: pulseTimer > 0 ? HADES.GOLD_BRIGHT : 'rgba(244, 196, 78, 0.6)',
                borderWidth: 1.8
            });
            ctx.fillStyle = HADES.GOLD_BRIGHT;
            const hintMsg = session.feedStarterPicked
                ? '已选开局技能 · 单击任意卡片或按钮继续战斗'
                : `单击选 1 项契合流派技能开战 · 可刷新 ${session.feedRerollsLeft} 次`;
            app.drawFittedText(
                ctx,
                hintMsg,
                m.hintBand.cx,
                m.hintY,
                hintW - 18,
                26,
                { fontSize: 17, minFontSize: 12, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );

            // 4) 三张独立单击神赐恩典卡（点选即觉醒并直接进入详情页）
            for (let i = 0; i < m.cards.length; i++) {
                const cardRect = m.cards[i];
                const choice = session.feedBoons[i];
                if (!choice) continue;
                const isPressed = press?.hitKind === 'boon' && press.cardIndex === i && !press.moved;
                renderBoonCard(ctx, app, session, choice, cardRect, isPressed, false);
            }

            // 5) 底部左键：「↻ 刷新技能」（每局开局可免费刷新 1 次）
            const canReroll = !session.feedStarterPicked && session.feedRerollsLeft > 0;
            const rerollPressed = press?.hitKind === 'reroll' && !press.moved;
            drawHadesPlaque(ctx, m.rerollBtn.x, m.rerollBtn.y, m.rerollBtn.width, m.rerollBtn.height, {
                cut: 14,
                shadowDx: 5,
                shadowDy: 6,
                pressed: rerollPressed && canReroll,
                bg: canReroll ? 'rgba(20, 34, 48, 0.96)' : 'rgba(22, 18, 32, 0.88)',
                border: canReroll ? HADES.JADE_BRIGHT : HADES.MUTED,
                borderWidth: canReroll ? 3 : 2
            });
            ctx.fillStyle = canReroll ? HADES.JADE_BRIGHT : HADES.MUTED;
            app.drawFittedText(
                ctx,
                canReroll ? '↻ 刷新技能' : '已刷新',
                m.rerollBtn.x + m.rerollBtn.width / 2,
                m.rerollBtn.y + m.rerollBtn.height * 0.38,
                m.rerollBtn.width - 16,
                30,
                { fontSize: 21, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );
            ctx.fillStyle = canReroll ? HADES.GOLD_BRIGHT : HADES.MUTED;
            app.drawFittedText(
                ctx,
                canReroll ? '剩余 1 次' : '0/1',
                m.rerollBtn.x + m.rerollBtn.width / 2,
                m.rerollBtn.y + m.rerollBtn.height * 0.72,
                m.rerollBtn.width - 16,
                22,
                { fontSize: 15, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
            );

            // 6) 底部右键：哈迪斯世界观定制自绘主入口按钮：「接管走位 · 杀入深渊 ▶」
            const entryPressed = press?.hitKind === 'entry' && !press.moved;
            drawHadesPlaque(ctx, m.entry.x, m.entry.y, m.entry.width, m.entry.height, {
                cut: 16,
                shadowDx: 6,
                shadowDy: 7,
                pressed: entryPressed,
                bg: entryPressed ? HADES.CRIMSON_BRIGHT : '#9e1b2a',
                border: HADES.GOLD_BRIGHT,
                borderWidth: 3.5,
                innerBorder: 'rgba(255, 227, 143, 0.45)',
                highlightColor: 'rgba(255, 107, 53, 0.24)',
                studs: true
            });

            ctx.fillStyle = HADES.IVORY;
            app.drawFittedText(
                ctx,
                `${t('feedEntryCta')} ▶`,
                m.entry.x + m.entry.width / 2 + (entryPressed ? 2 : 0),
                m.entry.y + m.entry.height / 2 + (entryPressed ? 3 : 0),
                m.entry.width - 36,
                m.entry.height - 16,
                { fontSize: 28, minFontSize: 18, fontWeight: 'bold', fontFamily: font, maxLines: 2 }
            );
        }
    };
}
