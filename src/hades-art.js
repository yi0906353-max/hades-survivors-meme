// 《哈迪斯 Hades》美漫重影厚涂（Heavy-Ink Comic Impasto）离屏美术与 UI 绘制模块
// 严格遵循移动端 2D 预算：零 shadowBlur、零每帧渐变、零 Emoji 字符、所有精灵与地砖一次烘焙永久复用

export const HADES = Object.freeze({
    INK: '#07060b',
    STONE_DARK: '#120f1a',
    STONE_MID: '#1b1627',
    STONE_LIGHT: '#272038',
    CRIMSON: '#e63946',
    CRIMSON_BRIGHT: '#ff4d5a',
    CRIMSON_DEEP: '#7a1220',
    GOLD: '#f4c44e',
    GOLD_BRIGHT: '#ffe38f',
    GOLD_DARK: '#8c6518',
    JADE: '#2ec4b6',
    JADE_BRIGHT: '#7bf6ea',
    JADE_DEEP: '#115e59',
    PURPLE: '#9d4edd',
    ICE: '#48cae4',
    IVORY: '#f5efe6',
    MUTED: '#b8aec8'
});

const FLOOR_CACHE = new Map();
const SPRITE_CACHE = new Map();
const EMBLEM_CACHE = new Map();
let HERO_LEFT = null;
let HERO_RIGHT = null;
let ORB_SMALL = null;
let ORB_LARGE = null;

// 全局共享单张 2048×2048 离屏图集画布，将所有地砖、角色、魔物与神徽打包在同一张纹理图集中，彻底消除多画布突发分配
let ATLAS = null;
let ATLAS_CTX = null;
let atlasX = 2;
let atlasY = 2;
let atlasRowH = 0;

function allocRegion(w, h) {
    if (!ATLAS) {
        ATLAS = document.createElement('canvas');
        ATLAS.width = 2048;
        ATLAS.height = 2048;
        ATLAS_CTX = ATLAS.getContext('2d');
    }
    if (atlasX + w + 2 > 2048) {
        atlasX = 2;
        atlasY += atlasRowH + 2;
        atlasRowH = 0;
    }
    if (atlasY + h + 2 > 2048) {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        return { canvas: c, ctx: c.getContext('2d'), sx: 0, sy: 0, width: w, height: h };
    }
    const region = { canvas: ATLAS, ctx: ATLAS_CTX, sx: atlasX, sy: atlasY, width: w, height: h };
    atlasX += w + 2;
    if (h > atlasRowH) atlasRowH = h;
    return region;
}

export function blitRegion(ctx, reg, dx, dy) {
    ctx.drawImage(reg.canvas, reg.sx, reg.sy, reg.width, reg.height, dx, dy, reg.width, reg.height);
}

export function chamferPath(ctx, x, y, w, h, cut = 12) {
    const c = Math.min(cut, w * 0.25, h * 0.25);
    ctx.beginPath();
    ctx.moveTo(x + c, y);
    ctx.lineTo(x + w - c, y);
    ctx.lineTo(x + w, y + c);
    ctx.lineTo(x + w, y + h - c);
    ctx.lineTo(x + w - c, y + h);
    ctx.lineTo(x + c, y + h);
    ctx.lineTo(x, y + h - c);
    ctx.lineTo(x, y + c);
    ctx.closePath();
}

// 绘制美漫硬黑块阴影 + 斜切金/红镶边石碑面板
export function drawHadesPlaque(ctx, x, y, w, h, opts = {}) {
    const cut = opts.cut ?? 14;
    const shadowDx = opts.shadowDx ?? 6;
    const shadowDy = opts.shadowDy ?? 7;
    const bg = opts.bg || 'rgba(14, 11, 22, 0.94)';
    const border = opts.border || HADES.GOLD;
    const innerBorder = opts.innerBorder || 'rgba(230, 57, 70, 0.45)';
    const pressed = !!opts.pressed;

    const ox = pressed ? x + 2 : x;
    const oy = pressed ? y + 3 : y;

    // 1) 纯黑硬切阴影块
    ctx.fillStyle = HADES.INK;
    chamferPath(ctx, ox + shadowDx, oy + shadowDy, w, h, cut);
    ctx.fill();

    // 2) 主体石板色块
    ctx.fillStyle = bg;
    chamferPath(ctx, ox, oy, w, h, cut);
    ctx.fill();

    // 3) 顶部硬边高光切面（漫画明暗阶）
    if (opts.highlightColor) {
        ctx.fillStyle = opts.highlightColor;
        chamferPath(ctx, ox + 3, oy + 3, w - 6, Math.min(22, h * 0.34), Math.max(4, cut - 3));
        ctx.fill();
    }

    // 4) 外层神殿金/冥焰红粗描边
    ctx.strokeStyle = border;
    ctx.lineWidth = opts.borderWidth ?? 3;
    chamferPath(ctx, ox, oy, w, h, cut);
    ctx.stroke();

    // 5) 内层暗纹线
    if (w > 48 && h > 40) {
        ctx.strokeStyle = innerBorder;
        ctx.lineWidth = 1.5;
        chamferPath(ctx, ox + 6, oy + 6, w - 12, h - 12, Math.max(4, cut - 4));
        ctx.stroke();
    }

    // 6) 左右菱形神殿铆钉
    if (opts.studs && w > 120) {
        ctx.fillStyle = border;
        const r = 5;
        for (const sx of [ox + 15, ox + w - 15]) {
            const sy = oy + h / 2;
            ctx.beginPath();
            ctx.moveTo(sx, sy - r);
            ctx.lineTo(sx + r, sy);
            ctx.lineTo(sx, sy + r);
            ctx.lineTo(sx - r, sy);
            ctx.closePath();
            ctx.fill();
        }
    }
}

// 绘制硬边斜切进度条（生命条 / 冥魂经验条）
export function drawHadesBar(ctx, x, y, w, h, ratio, fillColor, accentColor) {
    const pct = Math.max(0, Math.min(1, ratio || 0));
    ctx.fillStyle = HADES.INK;
    ctx.fillRect(x + 3, y + 3, w, h);
    ctx.fillStyle = '#191425';
    ctx.fillRect(x, y, w, h);
    if (pct > 0.005) {
        const fw = Math.max(4, (w - 4) * pct);
        ctx.fillStyle = fillColor;
        ctx.fillRect(x + 2, y + 2, fw, h - 4);
        ctx.fillStyle = accentColor;
        ctx.fillRect(x + 2, y + 2, fw, Math.max(2, (h - 4) * 0.35));
    }
    ctx.strokeStyle = HADES.GOLD;
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
}

// 240×240 无缝冥界黑曜石板 + 熔岩裂隙地砖（每个关卡仅烘焙 1 次）
export function getStageFloorTile(stageId = 'forest') {
    if (FLOOR_CACHE.has(stageId)) return FLOOR_CACHE.get(stageId);
    const S = 240;
    const reg = allocRegion(S, S);
    const g = reg.ctx;
    g.save();
    g.translate(reg.sx, reg.sy);

    const theme = stageId === 'tundra'
        ? { base: '#111927', slabA: '#182336', slabB: '#1d2b42', crack: '#48cae4', rune: 'rgba(123,246,234,0.16)' }
        : stageId === 'crypt'
        ? { base: '#0b0813', slabA: '#141022', slabB: '#1a142c', crack: '#2ec4b6', rune: 'rgba(157,78,221,0.18)' }
        : { base: '#0d0a14', slabA: '#171222', slabB: '#1e172c', crack: '#e63946', rune: 'rgba(244,196,78,0.15)' };

    g.fillStyle = theme.base;
    g.fillRect(0, 0, S, S);

    // 交错古希腊神殿石板与纯黑硬切砖缝
    const slabs = [
        [6, 6, 110, 108, theme.slabA],
        [124, 6, 110, 72, theme.slabB],
        [124, 86, 110, 148, theme.slabA],
        [6, 122, 110, 112, theme.slabB]
    ];
    for (const [x, y, w, h, col] of slabs) {
        g.fillStyle = HADES.INK;
        g.fillRect(x + 4, y + 4, w, h);
        g.fillStyle = col;
        g.fillRect(x, y, w, h);
        // 石板左上明暗硬切高光边
        g.fillStyle = 'rgba(255,255,255,0.045)';
        g.fillRect(x, y, w, 4);
        g.fillRect(x, y, 4, h);
    }

    // 神殿几何菱形暗纹
    g.strokeStyle = theme.rune;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(120, 88);
    g.lineTo(148, 120);
    g.lineTo(120, 152);
    g.lineTo(92, 120);
    g.closePath();
    g.stroke();

    // 冥焰/幽冥发光地裂纹
    g.strokeStyle = theme.crack;
    g.lineWidth = 2.2;
    g.globalAlpha = 0.42;
    g.beginPath();
    g.moveTo(22, 118);
    g.lineTo(54, 114);
    g.lineTo(78, 122);
    g.lineTo(106, 117);
    g.stroke();

    g.beginPath();
    g.moveTo(145, 82);
    g.lineTo(176, 78);
    g.lineTo(205, 85);
    g.stroke();
    g.globalAlpha = 1;
    g.restore();

    FLOOR_CACHE.set(stageId, reg);
    return reg;
}

// 扎格列欧斯风冥界战士离屏精灵（硬黑斗篷阴影 + 冥焰红披肩 + 神殿金桂冠 + 红青异色双瞳）
export function getHeroSprite(facingRight = true) {
    if (facingRight && HERO_RIGHT) return HERO_RIGHT;
    if (!facingRight && HERO_LEFT) return HERO_LEFT;

    const S = 88;
    const reg = allocRegion(S, S);
    const g = reg.ctx;
    const cx = reg.sx + S / 2;
    const cy = reg.sy + S / 2;

    g.save();
    g.translate(cx, cy);
    if (!facingRight) g.scale(-1, 1);

    // 脚下幽冥青+神殿金法阵双环（无渐变，硬边漫画光环）
    g.fillStyle = 'rgba(46, 196, 182, 0.16)';
    g.beginPath();
    g.arc(0, 6, 32, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(244, 196, 78, 0.55)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 6, 26, 0, Math.PI * 2);
    g.stroke();

    // 纯黑硬切底影
    g.fillStyle = HADES.INK;
    g.beginPath();
    g.moveTo(-22, 22);
    g.lineTo(-14, -22);
    g.lineTo(16, -24);
    g.lineTo(24, 18);
    g.lineTo(4, 28);
    g.closePath();
    g.fill();

    // 冥焰红不对称战袍披风
    g.fillStyle = HADES.CRIMSON;
    g.beginPath();
    g.moveTo(-20, 18);
    g.lineTo(-10, -10);
    g.lineTo(14, -8);
    g.lineTo(18, 18);
    g.lineTo(-2, 24);
    g.closePath();
    g.fill();

    // 披风亮红硬切高光面
    g.fillStyle = HADES.CRIMSON_BRIGHT;
    g.beginPath();
    g.moveTo(-18, 16);
    g.lineTo(-10, -8);
    g.lineTo(0, -4);
    g.lineTo(-4, 20);
    g.closePath();
    g.fill();

    // 黑曜石护肩与金骷髅扣
    g.fillStyle = HADES.INK;
    g.beginPath();
    g.arc(-10, -6, 9, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = HADES.GOLD;
    g.lineWidth = 2.5;
    g.stroke();

    // 尖刺黑发头颅剪影
    g.fillStyle = HADES.INK;
    g.beginPath();
    g.moveTo(-12, -10);
    g.lineTo(-17, -20);
    g.lineTo(-7, -19);
    g.lineTo(-4, -29);
    g.lineTo(4, -21);
    g.lineTo(13, -25);
    g.lineTo(11, -12);
    g.arc(0, -11, 11, 0, Math.PI, false);
    g.closePath();
    g.fill();

    // 神殿金月桂冠
    g.strokeStyle = HADES.GOLD_BRIGHT;
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(0, -14, 11, Math.PI * 0.95, Math.PI * 1.95);
    g.stroke();

    // 异色发光双瞳（左冥焰红、右幽冥青）
    g.fillStyle = HADES.CRIMSON_BRIGHT;
    g.fillRect(-3, -13, 4, 3);
    g.fillStyle = HADES.JADE_BRIGHT;
    g.fillRect(4, -13, 4, 3);

    // 手持冥焰短刃
    g.fillStyle = HADES.GOLD;
    g.beginPath();
    g.moveTo(12, 2);
    g.lineTo(28, -8);
    g.lineTo(22, 6);
    g.closePath();
    g.fill();
    g.strokeStyle = HADES.INK;
    g.lineWidth = 2;
    g.stroke();

    g.restore();

    if (facingRight) HERO_RIGHT = reg;
    else HERO_LEFT = reg;
    return reg;
}

// 冥魂经验晶球精灵缓存
export function getOrbSprite(large = false) {
    if (large && ORB_LARGE) return ORB_LARGE;
    if (!large && ORB_SMALL) return ORB_SMALL;
    const S = large ? 34 : 26;
    const reg = allocRegion(S, S);
    const g = reg.ctx;
    const cx = reg.sx + S / 2;
    const cy = reg.sy + S / 2;
    const r = large ? 10 : 7;
    g.save();

    g.fillStyle = large ? 'rgba(244, 196, 78, 0.24)' : 'rgba(46, 196, 182, 0.24)';
    g.beginPath();
    g.arc(cx, cy, r + 5, 0, Math.PI * 2);
    g.fill();

    // 菱形硬黑底 + 幽冥青/神殿金晶核
    g.fillStyle = HADES.INK;
    g.beginPath();
    g.moveTo(cx, cy - r - 2);
    g.lineTo(cx + r + 2, cy);
    g.lineTo(cx, cy + r + 2);
    g.lineTo(cx - r - 2, cy);
    g.closePath();
    g.fill();

    g.fillStyle = large ? HADES.GOLD : HADES.JADE;
    g.beginPath();
    g.moveTo(cx, cy - r);
    g.lineTo(cx + r * 0.82, cy);
    g.lineTo(cx, cy + r);
    g.lineTo(cx - r * 0.82, cy);
    g.closePath();
    g.fill();

    g.fillStyle = '#ffffff';
    g.fillRect(cx - 2, cy - r * 0.45, 3, 3);
    g.restore();

    if (large) ORB_LARGE = reg;
    else ORB_SMALL = reg;
    return reg;
}

// 11 类魔物与 5 大 Boss 的美漫硬黑切影精灵（含受击纯白闪帧缓存，零每帧重绘路径）
export function getEnemyComicSprite(def, mode = 'normal') {
    const r = Math.max(10, Math.round(def.size || 16));
    const key = `${def.id}@${r}:${mode}`;
    if (SPRITE_CACHE.has(key)) return SPRITE_CACHE.get(key);

    const pad = def.boss ? 22 : 12;
    const S = (r + pad) * 2;
    const reg = allocRegion(S, S);
    const g = reg.ctx;
    const cx = reg.sx + S / 2;
    const cy = reg.sy + S / 2;

    const isFlash = mode === 'flash';
    const isSlow = mode === 'slow';
    const mainCol = isFlash ? '#ffffff' : isSlow ? HADES.ICE : (def.color || HADES.CRIMSON);
    const accCol = isFlash ? HADES.GOLD_BRIGHT : (def.accent || HADES.GOLD);

    g.save();
    g.translate(cx, cy);

    // Boss 脚下威压法阵
    if (def.boss) {
        g.strokeStyle = isFlash ? '#ffffff' : HADES.CRIMSON;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 4, r + 10, 0, Math.PI * 2);
        g.stroke();
        g.strokeStyle = accCol;
        g.lineWidth = 1.8;
        g.beginPath();
        g.arc(0, 4, r + 4, 0, Math.PI * 2);
        g.stroke();
    }

    // 1) 硬黑漫画偏移底影
    g.fillStyle = HADES.INK;
    drawMonsterSilhouette(g, def.id, r + 3.5, !!def.boss, 3, 4);
    g.fill();

    // 2) 纯黑粗墨边外廓
    g.fillStyle = HADES.INK;
    drawMonsterSilhouette(g, def.id, r + 3, !!def.boss, 0, 0);
    g.fill();

    // 3) 高饱和主色块面
    g.fillStyle = mainCol;
    drawMonsterSilhouette(g, def.id, r, !!def.boss, 0, 0);
    g.fill();

    if (!isFlash) {
        // 4) 右下深渊黑硬阴影切面（Mignola 重黑块面雕塑感）
        g.fillStyle = 'rgba(7, 6, 11, 0.48)';
        g.beginPath();
        g.arc(r * 0.22, r * 0.24, r * 0.78, -0.2, Math.PI * 1.15);
        g.closePath();
        g.fill();

        // 5) 眼窝浓黑块 + 霓虹凶光双瞳
        g.fillStyle = HADES.INK;
        g.fillRect(-r * 0.55, -r * 0.22, r * 1.1, r * 0.36);
        g.fillStyle = accCol;
        const ew = Math.max(3, r * 0.24);
        const eh = Math.max(2.5, r * 0.16);
        g.fillRect(-r * 0.38, -r * 0.12, ew, eh);
        g.fillRect(r * 0.14, -r * 0.12, ew, eh);

        // Boss 皇冠尖角
        if (def.boss) {
            g.fillStyle = HADES.GOLD;
            g.strokeStyle = HADES.INK;
            g.lineWidth = 2.5;
            g.beginPath();
            g.moveTo(-r * 0.55, -r * 0.72);
            g.lineTo(-r * 0.35, -r * 1.22);
            g.lineTo(-r * 0.1, -r * 0.82);
            g.lineTo(0, -r * 1.32);
            g.lineTo(r * 0.1, -r * 0.82);
            g.lineTo(r * 0.35, -r * 1.22);
            g.lineTo(r * 0.55, -r * 0.72);
            g.closePath();
            g.fill();
            g.stroke();
        }
    }

    g.restore();
    SPRITE_CACHE.set(key, reg);
    return reg;
}

function drawMonsterSilhouette(g, id, r, isBoss, ox, oy) {
    g.beginPath();
    if (id === 'bat') {
        // 尖翼血蝠
        g.moveTo(ox, oy - r * 0.75);
        g.lineTo(ox + r * 1.25, oy - r * 0.45);
        g.lineTo(ox + r * 0.85, oy + r * 0.55);
        g.lineTo(ox, oy + r * 0.85);
        g.lineTo(ox - r * 0.85, oy + r * 0.55);
        g.lineTo(ox - r * 1.25, oy - r * 0.45);
    } else if (id === 'wolf') {
        // 棱角冥犬
        g.moveTo(ox, oy - r * 1.1);
        g.lineTo(ox + r * 0.85, oy - r * 0.95);
        g.lineTo(ox + r * 0.95, oy + r * 0.35);
        g.lineTo(ox + r * 0.35, oy + r * 1.05);
        g.lineTo(ox - r * 0.35, oy + r * 1.05);
        g.lineTo(ox - r * 0.95, oy + r * 0.35);
        g.lineTo(ox - r * 0.85, oy - r * 0.95);
    } else if (id === 'golem' || isBoss) {
        // 八角黑曜重甲巨像 / 冥王领主
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2 - Math.PI / 8;
            const rad = i % 2 === 0 ? r * 1.06 : r * 0.92;
            const px = ox + Math.cos(a) * rad;
            const py = oy + Math.sin(a) * rad;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
    } else if (id === 'mage' || id === 'illusionist' || id === 'ghost') {
        // 尖帽兜帽幽影
        g.moveTo(ox, oy - r * 1.2);
        g.lineTo(ox + r * 0.92, oy - r * 0.1);
        g.lineTo(ox + r * 0.78, oy + r * 1.02);
        g.lineTo(ox + r * 0.25, oy + r * 0.72);
        g.lineTo(ox, oy + r * 1.08);
        g.lineTo(ox - r * 0.25, oy + r * 0.72);
        g.lineTo(ox - r * 0.78, oy + r * 1.02);
        g.lineTo(ox - r * 0.92, oy - r * 0.1);
    } else {
        // 六角硬切骷髅/冥沼多面体
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
            const px = ox + Math.cos(a) * r;
            const py = oy + Math.sin(a) * r;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
    }
    g.closePath();
}

// 武器与被动神赐矢量纹章（彻底杜绝 Emoji 方框）
export function drawEmblem(ctx, iconId, cx, cy, radius = 22) {
    const r = Math.max(12, Math.round(radius));
    const key = `${iconId}@${r}`;
    let sprite = EMBLEM_CACHE.get(key);
    if (!sprite) {
        const S = r * 2 + 8;
        sprite = allocRegion(S, S);
        const g = sprite.ctx;
        const mX = sprite.sx + S / 2;
        const mY = sprite.sy + S / 2;

        g.save();

        // 菱形黑底金边神徽底座
        g.fillStyle = HADES.INK;
        g.beginPath();
        g.moveTo(mX, mY - r);
        g.lineTo(mX + r, mY);
        g.lineTo(mX, mY + r);
        g.lineTo(mX - r, mY);
        g.closePath();
        g.fill();
        g.strokeStyle = HADES.GOLD;
        g.lineWidth = 2.2;
        g.stroke();

        g.translate(mX, mY);
        const s = r * 0.56;
        g.lineWidth = 2.5;
        g.lineCap = 'round';
        g.lineJoin = 'round';

        switch (iconId) {
            case 'whip':
            case 'knife':
            case 'might': {
                g.fillStyle = iconId === 'knife' ? HADES.GOLD_BRIGHT : HADES.CRIMSON_BRIGHT;
                g.beginPath();
                g.moveTo(-s, s * 0.8);
                g.lineTo(s * 0.9, -s * 0.9);
                g.lineTo(s * 0.3, s * 0.2);
                g.closePath();
                g.fill();
                break;
            }
            case 'magic_wand':
            case 'soul_drain':
            case 'growth': {
                g.fillStyle = iconId === 'soul_drain' ? HADES.CRIMSON_BRIGHT : HADES.JADE_BRIGHT;
                g.beginPath();
                g.arc(0, 0, s * 0.65, 0, Math.PI * 2);
                g.fill();
                g.strokeStyle = '#ffffff';
                g.beginPath();
                g.arc(0, 0, s * 0.95, 0.3, 2.5);
                g.stroke();
                break;
            }
            case 'lightning':
            case 'cooldown':
            case 'movespeed': {
                g.fillStyle = HADES.GOLD_BRIGHT;
                g.beginPath();
                g.moveTo(s * 0.2, -s);
                g.lineTo(-s * 0.55, s * 0.08);
                g.lineTo(0, s * 0.08);
                g.lineTo(-s * 0.25, s);
                g.lineTo(s * 0.6, -s * 0.12);
                g.lineTo(s * 0.05, -s * 0.12);
                g.closePath();
                g.fill();
                break;
            }
            case 'orbit': {
                const br = s * 0.82;
                g.fillStyle = '#e86a17';
                g.beginPath();
                g.arc(0, 0, br, 0, Math.PI * 2);
                g.fill();
                g.strokeStyle = '#1d1215';
                g.lineWidth = 2.2;
                g.beginPath();
                g.arc(0, 0, br, 0, Math.PI * 2);
                g.stroke();
                g.beginPath();
                g.moveTo(-br + 1, 0);
                g.lineTo(br - 1, 0);
                g.moveTo(0, -br + 1);
                g.lineTo(0, br - 1);
                g.stroke();
                g.beginPath();
                g.arc(-br * 0.9, 0, br * 0.72, -0.88, 0.88);
                g.stroke();
                g.beginPath();
                g.arc(br * 0.9, 0, br * 0.72, Math.PI - 0.88, Math.PI + 0.88);
                g.stroke();
                break;
            }
            case 'garlic':
            case 'area':
            case 'magnet': {
                g.strokeStyle = iconId === 'garlic' ? HADES.JADE_BRIGHT : HADES.GOLD_BRIGHT;
                g.beginPath();
                g.arc(0, 0, s * 0.78, 0, Math.PI * 2);
                g.stroke();
                g.fillStyle = HADES.CRIMSON_BRIGHT;
                g.beginPath();
                g.arc(0, -s * 0.78, s * 0.26, 0, Math.PI * 2);
                g.arc(0, s * 0.78, s * 0.26, 0, Math.PI * 2);
                g.fill();
                break;
            }
            case 'frost_nova': {
                g.strokeStyle = HADES.ICE;
                for (let i = 0; i < 3; i++) {
                    const a = (i * Math.PI) / 3;
                    g.beginPath();
                    g.moveTo(Math.cos(a) * -s, Math.sin(a) * -s);
                    g.lineTo(Math.cos(a) * s, Math.sin(a) * s);
                    g.stroke();
                }
                break;
            }
            case 'mine':
            case 'boomerang': {
                g.fillStyle = '#ff6b35';
                g.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2;
                    const rad = i % 2 === 0 ? s : s * 0.45;
                    if (i === 0) g.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
                    else g.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
                }
                g.closePath();
                g.fill();
                break;
            }
            default: {
                // 护盾 / 生命 / 暴击星徽
                g.fillStyle = iconId === 'max_hp' || iconId === 'recovery' ? HADES.CRIMSON_BRIGHT : HADES.JADE_BRIGHT;
                g.beginPath();
                g.moveTo(0, -s * 0.9);
                g.lineTo(s * 0.75, -s * 0.45);
                g.lineTo(s * 0.55, s * 0.45);
                g.lineTo(0, s * 0.95);
                g.lineTo(-s * 0.55, s * 0.45);
                g.lineTo(-s * 0.75, -s * 0.45);
                g.closePath();
                g.fill();
                break;
            }
        }
        g.restore();
        EMBLEM_CACHE.set(key, sprite);
    }
    if (ctx) blitRegion(ctx, sprite, cx - sprite.width / 2, cy - sprite.height / 2);
}

// 启动阶段一次性在共享单张 2048×2048 图集内预烘焙精灵与纹章（仅创建 1 张离屏 Canvas）
export function prewarmHadesSprites(enemies, bosses, weapons, passives) {
    if (typeof document === 'undefined') return;
    getStageFloorTile('forest');
    getStageFloorTile('crypt');
    getStageFloorTile('tundra');
    getHeroSprite(true);
    getHeroSprite(false);
    getOrbSprite(false);
    getOrbSprite(true);
    for (const def of Object.values(enemies || {})) {
        getEnemyComicSprite(def, 'normal');
        getEnemyComicSprite(def, 'flash');
        getEnemyComicSprite(def, 'slow');
    }
    for (const def of Object.values(bosses || {})) {
        getEnemyComicSprite(def, 'normal');
        getEnemyComicSprite(def, 'flash');
    }
    for (const w of Object.values(weapons || {})) {
        drawEmblem(null, w.icon, 0, 0, 17);
        drawEmblem(null, w.icon, 0, 0, 19);
        drawEmblem(null, w.icon, 0, 0, 24);
    }
    for (const p of Object.values(passives || {})) {
        drawEmblem(null, p.icon, 0, 0, 19);
        drawEmblem(null, p.icon, 0, 0, 24);
    }
    for (const key of Object.keys(AVATAR_FILES)) {
        getAvatarImage(key);
    }
}

// 五大流派角色头像加载与无裁剪漫画边框绘制（零 ctx.clip，兼容抖音移动端 Canvas2D）
const AVATAR_FILES = Object.freeze({
    nailong: 'assets/avatars/nailong.png',
    pigman: 'assets/avatars/pigman.png',
    orangutan: 'assets/avatars/orangutan.png',
    basketball: 'assets/avatars/basketball.png',
    gunpig: 'assets/avatars/gunpig.png'
});

const AVATAR_CACHE = Object.create(null);

export function getAvatarImage(key) {
    const src = AVATAR_FILES[key];
    if (!src || typeof Image === 'undefined') return null;
    let entry = AVATAR_CACHE[key];
    if (!entry) {
        try {
            const img = new Image();
            entry = { img, loaded: false, failed: false };
            img.onload = () => { entry.loaded = true; };
            img.onerror = () => { entry.failed = true; };
            img.src = src;
            AVATAR_CACHE[key] = entry;
        } catch {
            return null;
        }
    }
    return entry.loaded && !entry.failed ? entry.img : null;
}

export function drawAvatarFrame(ctx, key, cx, cy, size, borderColor = HADES.GOLD_BRIGHT, facingRight = true) {
    const img = getAvatarImage(key);
    if (!img) return false;
    const half = size / 2;
    ctx.save();
    ctx.translate(cx, cy);
    // 重影黑底框
    ctx.fillStyle = HADES.INK;
    ctx.fillRect(-half - 2, -half - 2, size + 8, size + 8);
    // 深色衬底（兼容透明 PNG 如奶龙）
    ctx.fillStyle = '#1b1428';
    ctx.fillRect(-half, -half, size, size);
    if (!facingRight) ctx.scale(-1, 1);
    ctx.drawImage(img, -half, -half, size, size);
    if (!facingRight) ctx.scale(-1, 1);
    ctx.strokeStyle = HADES.INK;
    ctx.lineWidth = 5;
    ctx.strokeRect(-half, -half, size, size);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.6;
    ctx.strokeRect(-half, -half, size, size);
    ctx.restore();
    return true;
}

// 伪 3D 立体角色渲染（地面透视阴影 + 3D 圆柱底座 + 多层挤出厚壁 + 移动弹跳倾斜 + 球面高光暗影 + 前向瞄准箭标）
// 严禁 ctx.clip()、零 shadowBlur、零每帧渐变分配，兼容抖音移动端 Canvas2D
export function drawAvatar3D(ctx, key, cx, cy, size, opts = {}) {
    const img = getAvatarImage(key);
    if (!img) return false;
    const borderColor = opts.borderColor || HADES.GOLD_BRIGHT;
    const facingRight = opts.facingRight !== false;
    const moveAngle = Number.isFinite(opts.moveAngle) ? opts.moveAngle : (facingRight ? 0 : Math.PI);
    const isMoving = !!opts.isMoving;
    const phase = opts.phase || 0;
    const showAimArrow = !!opts.showAimArrow;
    const now = performance.now();

    // 运动呼吸与 3D 挤压拉伸
    const bobY = isMoving
        ? -Math.abs(Math.sin(phase)) * 8.5 - 2
        : Math.sin(now * 0.0042) * 2.8 - 2;
    const squash = isMoving ? Math.sin(phase * 2) * 0.07 : Math.sin(now * 0.0042) * 0.02;
    const sx = 1 - squash * 0.65;
    const sy = 1 + squash;
    const tilt = isMoving
        ? Math.max(-0.18, Math.min(0.18, Math.cos(moveAngle) * 0.14))
        : Math.sin(now * 0.0024) * 0.028;
    const dirX = Math.cos(moveAngle);
    const dirY = Math.sin(moveAngle);
    // 挤出方向随朝向产生微弱 3D 透视偏角
    const extX = -Math.sign(dirX || 1) * 4;
    const extY = 6;

    const half = size * 0.5;
    const baseY = cy + half * 0.48;
    const baseRx = half * 0.96;
    const baseRy = half * 0.36;

    ctx.save();

    // 1) 地面透视椭圆阴影（角色跳起时影子微缩）
    const shadowScale = Math.max(0.76, 1 + bobY * 0.022);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.beginPath();
    ctx.ellipse(cx + 3, baseY + 7, baseRx * 1.06 * shadowScale, baseRy * 1.12 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) 3D 立体圆柱底座（侧面厚度 + 顶面亮环）
    ctx.fillStyle = HADES.INK;
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 6, baseRx + 2, baseRy + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#251d36';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 3, baseRx, baseRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#33284a';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 1, baseRx * 0.92, baseRy * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 1, baseRx * 0.92, baseRy * 0.88, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3) 跟随移动方向旋转的前向瞄准小尖角（奶龙尤为醒目）
    if (showAimArrow) {
        const ax = cx + dirX * (half + 14);
        const ay = cy + 6 + dirY * (half * 0.72 + 12);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(moveAngle);
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-6, -8);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-6, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = borderColor;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-4, -5.5);
        ctx.lineTo(-1, 0);
        ctx.lineTo(-4, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    // 4) 3D 立牌/手办主体（从底到顶多层挤出立体厚度）
    ctx.save();
    ctx.translate(cx, cy + bobY - 4);
    ctx.rotate(tilt);
    ctx.scale(sx, sy);

    const w = size;
    const h = size;
    const r = Math.max(8, size * 0.22);
    const drawRoundBox = (ox, oy, rw, rh, rad) => {
        const x0 = -rw / 2 + ox;
        const y0 = -rh / 2 + oy;
        const rr = Math.min(rad, rw / 2, rh / 2);
        ctx.beginPath();
        ctx.moveTo(x0 + rr, y0);
        ctx.lineTo(x0 + rw - rr, y0);
        ctx.quadraticCurveTo(x0 + rw, y0, x0 + rw, y0 + rr);
        ctx.lineTo(x0 + rw, y0 + rh - rr);
        ctx.quadraticCurveTo(x0 + rw, y0 + rh, x0 + rw - rr, y0 + rh);
        ctx.lineTo(x0 + rr, y0 + rh);
        ctx.quadraticCurveTo(x0, y0 + rh, x0, y0 + rh - rr);
        ctx.lineTo(x0, y0 + rr);
        ctx.quadraticCurveTo(x0, y0, x0 + rr, y0);
        ctx.closePath();
    };

    // 4 层挤出侧壁（制造真实 3D 厚度）
    const layers = 4;
    for (let i = layers; i >= 1; i--) {
        const t = i / layers;
        ctx.fillStyle = i === layers ? HADES.INK : (i >= 2 ? '#161022' : '#2a1f3d');
        drawRoundBox(extX * t, extY * t, w + 4, h + 4, r);
        ctx.fill();
    }

    // 主体背板深色底衬（保证透明 PNG 如奶龙立体饱满）
    ctx.fillStyle = '#201830';
    drawRoundBox(0, 0, w, h, r);
    ctx.fill();

    // 底部微暗面（3D 受光下阴影）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    drawRoundBox(0, h * 0.22, w * 0.96, h * 0.56, r * 0.7);
    ctx.fill();

    // 绘制角色贴图（朝左镜像）
    ctx.save();
    if (!facingRight) ctx.scale(-1, 1);
    ctx.drawImage(img, -half * 0.96, -half * 0.96, w * 0.96, h * 0.96);
    ctx.restore();

    // 球面左上角斜向高光片（模拟 3D 黏土/手办反光质感）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-w * 0.22, -h * 0.28, w * 0.22, h * 0.11, -0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(-w * 0.02, -h * 0.34, w * 0.055, 0, Math.PI * 2);
    ctx.fill();

    // 外描边与高光棱边
    ctx.strokeStyle = HADES.INK;
    ctx.lineWidth = 4.6;
    drawRoundBox(0, 0, w, h, r);
    ctx.stroke();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.6;
    drawRoundBox(0, 0, w, h, r);
    ctx.stroke();

    // 顶部亮边棱线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.44);
    ctx.lineTo(w * 0.34, -h * 0.44);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
    return true;
}

