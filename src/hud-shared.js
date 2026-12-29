// Feed 与详情页共用的《哈迪斯》美漫重影 HUD、神赐卡片与战区横幅绘制组件
import { CONFIG } from './config.js';
import { t } from './i18n.js';
import { getStage } from './stages.js';
import { HADES, drawEmblem, drawHadesBar, drawHadesPlaque } from './hades-art.js';
import { getBoonSynergyBadge, getHeroAspect } from './roguelite.js';

export function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = String(Math.floor(s / 60)).padStart(2, '0');
    const r = String(s % 60).padStart(2, '0');
    return `${m}:${r}`;
}

// 顶部居中冥界状态石碑（血条、冥魂经验条、等级、斩杀、最高纪录、已装备神器纹章）
export function renderTopHud(ctx, app, session, headerBand) {
    const p = session.player;
    if (!p) return;
    const font = app.font;
    const w = Math.min(548, Math.max(260, headerBand.width - 8));
    const h = 132;
    const x = headerBand.cx - w / 2;
    const y = headerBand.top;

    drawHadesPlaque(ctx, x, y, w, h, {
        cut: 14,
        bg: 'rgba(13, 10, 20, 0.92)',
        border: HADES.GOLD,
        innerBorder: 'rgba(230, 57, 70, 0.42)',
        highlightColor: 'rgba(244, 196, 78, 0.08)'
    });

    // 第一行：左等级+英雄化身+流派共鸣阶数，右斩杀+时间+冥魂晶石
    const aspectName = getHeroAspect(session.save?.meta?.selectedAspect).shortName;
    const shards = session.save?.meta?.soulShards || 0;
    const res = p.resonance;
    const dom = res?.dominantSchool;
    const tierRoman = ['', 'I阶', 'II阶', 'III阶'][res?.tier || 0];
    const resTag = dom
        ? (res.hybridPenalty
            ? `·${dom.short}(杂修)`
            : (res.tier >= 3
                ? (dom.short === aspectName ? `·★III阶` : `·★${dom.short}III阶`)
                : (res.tier > 0
                    ? (dom.short === aspectName
                        ? `·${tierRoman}(${res.dominantPoints}/${res.nextAt})`
                        : `·${dom.short}${tierRoman}(${res.dominantPoints}/${res.nextAt})`)
                    : (dom.short === aspectName
                        ? `(${res.dominantPoints}/3)`
                        : `·${dom.short}(${res.dominantPoints}/3)`))))
        : '';
    ctx.fillStyle = dom && res?.tier > 0 ? dom.color : HADES.IVORY;
    app.drawFittedText(
        ctx,
        `Lv.${p.level} ${aspectName}${resTag}`,
        x + w * 0.27,
        y + 24,
        w * 0.50,
        28,
        { fontSize: 20, minFontSize: 12, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
    );

    ctx.fillStyle = HADES.GOLD_BRIGHT;
    app.drawFittedText(
        ctx,
        `${t('kills')} ${session.kills} · ${formatTime(session.gameTime)} · ◆${shards}魂`,
        x + w * 0.75,
        y + 24,
        w * 0.46,
        28,
        { fontSize: 19, minFontSize: 12, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
    );

    // 第二行：生命条（冥焰红） + 经验条（幽冥青）并排
    const barGap = 14;
    const barW = (w - 32 - barGap) / 2;
    const barY = y + 46;
    drawHadesBar(ctx, x + 16, barY, barW, 22, p.hp / Math.max(1, p.maxHp), HADES.CRIMSON, HADES.CRIMSON_BRIGHT);
    ctx.fillStyle = HADES.IVORY;
    app.drawFittedText(
        ctx,
        `${t('hp')} ${Math.ceil(p.hp)}/${Math.ceil(p.maxHp)}`,
        x + 16 + barW / 2,
        barY + 11,
        barW - 8,
        20,
        { fontSize: 15, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
    );

    const xpX = x + 16 + barW + barGap;
    drawHadesBar(ctx, xpX, barY, barW, 22, p.exp / Math.max(1, p.expToNext), HADES.JADE_DEEP, HADES.JADE_BRIGHT);
    ctx.fillStyle = HADES.IVORY;
    app.drawFittedText(
        ctx,
        `${t('xp')} ${Math.floor((p.exp / Math.max(1, p.expToNext)) * 100)}%`,
        xpX + barW / 2,
        barY + 11,
        barW - 8,
        20,
        { fontSize: 15, minFontSize: 11, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
    );

    // 第三行：已装备神器矢量纹章栏
    const weapons = p.weapons;
    const slotStep = Math.min(54, (w - 28) / Math.max(6, weapons.length));
    const startX = x + 28;
    const iconY = y + 98;
    for (let i = 0; i < weapons.length; i++) {
        const wp = weapons[i];
        const cx = startX + i * slotStep;
        drawEmblem(ctx, wp.icon, cx, iconY, 17);
        ctx.fillStyle = wp.isEvolved() ? HADES.CRIMSON_BRIGHT : HADES.GOLD_BRIGHT;
        app.drawFittedText(
            ctx,
            wp.isEvolved() ? 'MAX' : `L${wp.level}`,
            cx + 12,
            iconY + 12,
            32,
            16,
            { fontSize: 13, minFontSize: 10, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
        );
    }

    // 右下波次简报 + 版本号核对标
    if (session.currentWave) {
        ctx.fillStyle = HADES.MUTED;
        app.drawFittedText(
            ctx,
            `v0.2.3 · ${session.currentWave.label}`,
            x + w - 122,
            iconY,
            218,
            24,
            { fontSize: 15, minFontSize: 11, fontFamily: font, maxLines: 1 }
        );
    }

    // 底部内嵌极细连斩狂热衰减条（零额外占位）
    if (session.comboCount >= 2 && session.comboTimer > 0) {
        const pct = Math.max(0, Math.min(1, session.comboTimer / (session.comboMaxTimer || 4.2)));
        const col = session.comboTier >= 3 ? HADES.GOLD_BRIGHT : (session.comboTier >= 2 ? HADES.CRIMSON_BRIGHT : '#ff6b35');
        ctx.fillStyle = col;
        ctx.fillRect(x + 14, y + h - 5, (w - 28) * pct, 3);
    }
}

// 绘制单张奥林匹斯神赐强化卡（Feed 横排紧凑卡 与 详情页宽幅卡 通用）
export function renderBoonCard(ctx, app, session, choice, rect, pressed = false, horizontalLayout = false) {
    const p = session.player;
    const font = app.font;
    const existing = choice.type === 'weapon'
        ? p?.weapons.find((w) => w.id === choice.data.id)
        : p?.passives[choice.data.id];
    const lvl = choice.type === 'weapon' ? (existing?.level ?? 0) : (existing?.count ?? 0);
    const synBadge = getBoonSynergyBadge(p, choice);
    const willEvolve = !!(synBadge && synBadge.isEvolve);

    const borderCol = willEvolve
        ? HADES.CRIMSON_BRIGHT
        : synBadge?.isOffSchool
        ? HADES.MUTED
        : synBadge
        ? synBadge.color
        : choice.type === 'weapon'
        ? HADES.GOLD
        : HADES.JADE;

    drawHadesPlaque(ctx, rect.x, rect.y, rect.width, rect.height, {
        cut: 11,
        shadowDx: 4,
        shadowDy: 5,
        pressed,
        bg: pressed ? 'rgba(48, 22, 36, 0.96)' : (synBadge?.isSchoolMatch ? 'rgba(26, 16, 38, 0.96)' : 'rgba(18, 14, 28, 0.94)'),
        border: borderCol,
        borderWidth: pressed ? 3.5 : (synBadge?.isSchoolMatch ? 3.0 : 2.2),
        innerBorder: willEvolve ? 'rgba(255, 77, 90, 0.6)' : 'rgba(244, 196, 78, 0.28)',
        highlightColor: 'rgba(255, 255, 255, 0.05)'
    });

    const tagText = choice.maxedHeal
        ? '冥泉回复'
        : willEvolve
        ? t('evolveReady')
        : lvl > 0
        ? `升至 Lv.${lvl + 1}`
        : t('newTag');

    if (horizontalLayout) {
        // 详情页宽幅左图右文排版
        const iconX = rect.x + 42;
        const iconY = rect.y + rect.height / 2;
        drawEmblem(ctx, choice.data.icon, iconX, iconY, 24);

        ctx.fillStyle = willEvolve
            ? HADES.CRIMSON_BRIGHT
            : synBadge?.isOffSchool
            ? HADES.MUTED
            : synBadge
            ? synBadge.color
            : HADES.GOLD_BRIGHT;
        const titleStr = synBadge
            ? `${choice.data.name} [${tagText}] ${synBadge.text}`
            : `${choice.data.name}  [${tagText}]`;
        app.drawFittedText(
            ctx,
            titleStr,
            rect.x + 78 + (rect.width - 92) / 2,
            rect.y + rect.height * 0.33,
            rect.width - 92,
            32,
            { fontSize: 22, minFontSize: 13, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
        );

        ctx.fillStyle = HADES.IVORY;
        app.drawFittedText(
            ctx,
            choice.data.description,
            rect.x + 78 + (rect.width - 92) / 2,
            rect.y + rect.height * 0.70,
            rect.width - 92,
            42,
            { fontSize: 18, minFontSize: 13, fontFamily: font, maxLines: 2 }
        );
    } else {
        // Feed 竖版三联神赐卡排版
        const cx = rect.x + rect.width / 2;
        drawEmblem(ctx, choice.data.icon, cx, rect.y + 34, 19);

        ctx.fillStyle = HADES.IVORY;
        app.drawFittedText(
            ctx,
            choice.data.name,
            cx,
            rect.y + 76,
            rect.width - 14,
            30,
            { fontSize: 21, minFontSize: 14, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
        );

        ctx.fillStyle = willEvolve ? HADES.CRIMSON_BRIGHT : (choice.type === 'weapon' ? HADES.GOLD_BRIGHT : HADES.JADE_BRIGHT);
        app.drawFittedText(
            ctx,
            tagText,
            cx,
            rect.y + 105,
            rect.width - 14,
            24,
            { fontSize: 17, minFontSize: 12, fontWeight: 'bold', fontFamily: font, maxLines: 1 }
        );

        ctx.fillStyle = synBadge ? synBadge.color : HADES.MUTED;
        app.drawFittedText(
            ctx,
            synBadge ? synBadge.text : (choice.type === 'weapon' ? '单击觉醒神兵' : '单击加持神力'),
            cx,
            rect.y + rect.height - 18,
            rect.width - 12,
            20,
            { fontSize: 14, minFontSize: 10, fontWeight: synBadge?.isSchoolMatch ? 'bold' : 'normal', fontFamily: font, maxLines: 1 }
        );
    }
}

// 顶部居中事件横幅（Boss 预警 / 神器觉醒 / 成就解锁，非遮罩浮层）
export function renderBanner(ctx, app, session, yCenter) {
    if (!session.bannerText || session.bannerTimer <= 0) return;
    const band = app.centeredBand(yCenter - 26, yCenter + 26);
    const w = Math.min(480, Math.max(220, band.width - 16));
    const h = 46;
    const x = band.cx - w / 2;
    const y = yCenter - h / 2;

    ctx.save();
    ctx.globalAlpha = Math.min(1, session.bannerTimer * 1.6);
    drawHadesPlaque(ctx, x, y, w, h, {
        cut: 10,
        shadowDx: 4,
        shadowDy: 4,
        bg: 'rgba(54, 12, 22, 0.92)',
        border: HADES.GOLD_BRIGHT
    });
    ctx.fillStyle = HADES.GOLD_BRIGHT;
    app.drawFittedText(ctx, session.bannerText, band.cx, yCenter, w - 20, 32, {
        fontSize: 21,
        minFontSize: 14,
        fontWeight: 'bold',
        fontFamily: app.font,
        maxLines: 1
    });
    ctx.restore();
}
