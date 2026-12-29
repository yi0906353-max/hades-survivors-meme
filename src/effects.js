// 战场特效层（尖端收窄美漫新月刀浪、天降能量光柱、三分叉奥林匹斯神雷、地面神纹法阵、主角疾行冥火足迹、视口环境浮尘、双股噬魂锁链、美漫贯穿斩痕与全屏闪光，零 Emoji / 零 clip / 零 shadowBlur）
import { HADES } from './hades-art.js';

function fillTaperedCrescent(ctx, cx, cy, r, startAng, sweepAng, thickness, fillStyle, strokeStyle = null, lineWidth = 0) {
    const steps = 14;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const ang = startAng + sweepAng * u;
        const x = cx + Math.cos(ang) * r;
        const y = cy + Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
        const u = i / steps;
        const ang = startAng + sweepAng * u;
        const t = Math.sin(u * Math.PI) * thickness;
        const ir = Math.max(4, r - t);
        ctx.lineTo(cx + Math.cos(ang) * ir, cy + Math.sin(ang) * ir);
    }
    ctx.closePath();
    if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
    }
    if (strokeStyle && lineWidth > 0) {
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
    }
}

export class ScreenFlash {
    constructor() {
        this.color = '255,255,255';
        this.alpha = 0;
        this.decay = 3;
    }
    flash(color = '255,255,255', intensity = 0.32, decay = 3.2) {
        this.color = color;
        this.alpha = Math.max(this.alpha, intensity);
        this.decay = decay;
    }
    update(dt) {
        if (this.alpha > 0) {
            this.alpha = Math.max(0, this.alpha - this.decay * dt);
        }
    }
    render(ctx, left, top, w, h) {
        if (this.alpha <= 0) return;
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = `rgb(${this.color})`;
        ctx.fillRect(left, top, w, h);
        ctx.restore();
    }
}

// 视口级战区环境浮尘（预分配 28 颗，零 GC，随战区切换绯红火星 / 翠绿冥魂 / 极寒冰晶）
export class AmbientEmbers {
    constructor() {
        this.items = [];
        for (let i = 0; i < 28; i++) {
            this.items.push({
                u: Math.random(),
                v: Math.random(),
                speedY: 0.045 + Math.random() * 0.075,
                driftX: (Math.random() - 0.35) * 0.032,
                size: 2.5 + Math.random() * 4.2,
                phase: Math.random() * Math.PI * 2,
                alt: i % 2 === 0
            });
        }
        this.clock = 0;
    }
    update(dt) {
        this.clock += dt;
        for (let i = 0; i < this.items.length; i++) {
            const it = this.items[i];
            it.v -= it.speedY * dt;
            it.u += (it.driftX + Math.sin(this.clock * 1.4 + it.phase) * 0.014) * dt;
            if (it.v < -0.04) {
                it.v = 1.04;
                it.u = Math.random();
            }
            if (it.u < -0.04) it.u = 1.04;
            else if (it.u > 1.04) it.u = -0.04;
        }
    }
    render(ctx, left, top, w, h, stageId = 'tartarus') {
        const colA = stageId === 'frost'
            ? HADES.ICE
            : stageId === 'asphodel'
            ? HADES.JADE_BRIGHT
            : HADES.CRIMSON_BRIGHT;
        const colB = stageId === 'frost'
            ? HADES.IVORY
            : HADES.GOLD_BRIGHT;
        ctx.save();
        for (let i = 0; i < this.items.length; i++) {
            const it = this.items[i];
            const x = left + it.u * w;
            const y = top + it.v * h;
            const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(this.clock * 3.8 + it.phase));
            const s = it.size;
            ctx.globalAlpha = twinkle;
            ctx.fillStyle = it.alt ? colA : colB;
            ctx.beginPath();
            ctx.moveTo(x, y - s);
            ctx.lineTo(x + s * 0.72, y);
            ctx.lineTo(x, y + s);
            ctx.lineTo(x - s * 0.72, y);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }
}

// 主角疾行冥火足迹与披风残影圈（世界空间）
export class HeroTrail {
    constructor() {
        this.steps = [];
        this.max = 28;
    }
    emit(x, y, facingRight = true) {
        if (this.steps.length >= this.max) this.steps.shift();
        this.steps.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 6,
            facingRight,
            t: 0,
            dur: 0.34,
            r: 8 + Math.random() * 5,
            gold: Math.random() < 0.45
        });
    }
    update(dt) {
        for (let i = this.steps.length - 1; i >= 0; i--) {
            const s = this.steps[i];
            s.t += dt;
            s.y -= 14 * dt;
            if (s.t >= s.dur) this.steps.splice(i, 1);
        }
    }
    render(ctx) {
        for (const s of this.steps) {
            const p = s.t / s.dur;
            const a = Math.max(0, (1 - p) * 0.72);
            const r = s.r * (1 - p * 0.45);
            ctx.save();
            ctx.globalAlpha = a;
            // 脚下冥火菱形足迹
            ctx.fillStyle = s.gold ? HADES.GOLD_BRIGHT : HADES.CRIMSON_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y - r * 1.15);
            ctx.lineTo(s.x + r * 0.75, s.y);
            ctx.lineTo(s.x, s.y + r * 0.75);
            ctx.lineTo(s.x - r * 0.75, s.y);
            ctx.closePath();
            ctx.fill();

            // 中心白热火星点 + 渐隐绯红残影圈
            ctx.fillStyle = HADES.IVORY;
            ctx.fillRect(s.x - 2, s.y - 2, 4, 4);

            ctx.globalAlpha = a * 0.45;
            ctx.strokeStyle = HADES.CRIMSON_BRIGHT;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(s.x, s.y - 10, 14 + p * 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }
}

export class GroundRunes {
    constructor() {
        this.runes = [];
        this.max = 24;
    }
    emit(x, y, radius = 56, color = HADES.GOLD_BRIGHT, kind = 'bolt', dur = 0.72) {
        if (this.runes.length >= this.max) this.runes.shift();
        this.runes.push({
            x,
            y,
            radius,
            color,
            kind,
            t: 0,
            dur,
            rot: Math.random() * Math.PI
        });
    }
    update(dt) {
        for (let i = this.runes.length - 1; i >= 0; i--) {
            const g = this.runes[i];
            g.t += dt;
            g.rot += dt * (g.kind === 'wrath' ? 1.6 : 0.85);
            if (g.t >= g.dur) this.runes.splice(i, 1);
        }
    }
    render(ctx) {
        for (const g of this.runes) {
            const p = g.t / g.dur;
            const a = Math.max(0, (1 - p) * 0.88);
            const r = g.radius * (0.86 + p * 0.24);
            ctx.save();
            ctx.translate(g.x, g.y);
            ctx.rotate(g.rot);
            ctx.globalAlpha = a;

            if (g.kind === 'wrath') {
                ctx.fillStyle = 'rgba(230, 57, 70, 0.20)';
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 9;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = HADES.CRIMSON_BRIGHT;
                ctx.lineWidth = 4.5;
                ctx.stroke();

                ctx.strokeStyle = HADES.GOLD_BRIGHT;
                ctx.lineWidth = 2.8;
                ctx.beginPath();
                for (let k = 0; k < 8; k++) {
                    const ang = (k / 8) * Math.PI * 2;
                    const px = Math.cos(ang) * r * 0.88;
                    const py = Math.sin(ang) * r * 0.88;
                    if (k === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.stroke();

                ctx.beginPath();
                for (let k = 0; k < 8; k++) {
                    const ang = (k / 8) * Math.PI * 2;
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(ang) * r * 0.88, Math.sin(ang) * r * 0.88);
                }
                ctx.stroke();
            } else if (g.kind === 'frost') {
                ctx.fillStyle = 'rgba(72, 202, 228, 0.16)';
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = g.color;
                ctx.lineWidth = 3.2;
                ctx.beginPath();
                for (let k = 0; k < 12; k++) {
                    const ang = (k / 12) * Math.PI * 2;
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
                }
                ctx.stroke();
            } else if (g.kind === 'fire') {
                ctx.fillStyle = 'rgba(255, 107, 53, 0.22)';
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
                ctx.fill();

                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 6;
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = g.color;
                ctx.lineWidth = 3.2;
                ctx.stroke();

                ctx.strokeStyle = HADES.GOLD_BRIGHT;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const ang = (k / 6) * Math.PI * 2;
                    ctx.moveTo(0, 0);
                    ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
                }
                ctx.stroke();
            } else {
                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 6;
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = g.color;
                ctx.lineWidth = 3.2;
                ctx.stroke();
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const ang = (k / 6) * Math.PI * 2;
                    ctx.moveTo(Math.cos(ang) * r * 0.3, Math.sin(ang) * r * 0.3);
                    ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
                }
                ctx.stroke();
            }
            ctx.restore();
        }
    }
}

export class RingPulse {
    constructor() {
        this.pulses = [];
    }
    emit(x, y, color = '244,196,78', maxR = 160) {
        if (this.pulses.length >= 32) this.pulses.shift();
        this.pulses.push({ x, y, color, r: 16, maxR, life: 1 });
    }
    update(dt) {
        for (let i = this.pulses.length - 1; i >= 0; i--) {
            const p = this.pulses[i];
            p.r += (p.maxR * 2.2) * dt;
            p.life -= 2.0 * dt;
            if (p.life <= 0) this.pulses.splice(i, 1);
        }
    }
    render(ctx) {
        for (const p of this.pulses) {
            const a = Math.max(0, p.life);
            ctx.save();
            ctx.globalAlpha = a;
            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 8.5;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = `rgb(${p.color})`;
            ctx.lineWidth = 4.2;
            ctx.stroke();

            if (p.r > 26) {
                ctx.globalAlpha = a * 0.72;
                ctx.strokeStyle = HADES.GOLD_BRIGHT;
                ctx.lineWidth = 2.4;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 0.78, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = HADES.IVORY;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 0.62, 0, Math.PI * 2);
                ctx.stroke();
            }

            if (p.maxR >= 70) {
                ctx.globalAlpha = a * 0.85;
                ctx.strokeStyle = `rgb(${p.color})`;
                ctx.lineWidth = 2.6;
                ctx.beginPath();
                for (let k = 0; k < 12; k++) {
                    const ang = (k / 12) * Math.PI * 2 + (1 - a) * 0.45;
                    const r1 = p.r * 0.82;
                    const r2 = p.r * 1.15;
                    ctx.moveTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1);
                    ctx.lineTo(p.x + Math.cos(ang) * r2, p.y + Math.sin(ang) * r2);
                }
                ctx.stroke();
            }
            ctx.restore();
        }
    }
}

export class HitBursts {
    constructor() {
        this.bursts = [];
        this.max = 72;
    }
    emit(x, y, color = HADES.GOLD_BRIGHT, big = false) {
        if (this.bursts.length >= this.max) this.bursts.shift();
        this.bursts.push({
            x,
            y,
            color,
            big,
            r: big ? 12 : 8,
            life: 0.30,
            dur: 0.30,
            angle: Math.random() * Math.PI
        });
    }
    update(dt) {
        for (let i = this.bursts.length - 1; i >= 0; i--) {
            const b = this.bursts[i];
            b.r += (b.big ? 190 : 155) * dt;
            b.life -= dt;
            if (b.life <= 0) this.bursts.splice(i, 1);
        }
    }
    _drawCutNeedle(ctx, len, halfW, color) {
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.moveTo(-len - 2, 0);
        ctx.lineTo(0, -halfW - 2);
        ctx.lineTo(len + 2, 0);
        ctx.lineTo(0, halfW + 2);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-len, 0);
        ctx.lineTo(0, -halfW);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, halfW);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = HADES.IVORY;
        ctx.beginPath();
        ctx.moveTo(-len * 0.72, 0);
        ctx.lineTo(0, -halfW * 0.42);
        ctx.lineTo(len * 0.72, 0);
        ctx.lineTo(0, halfW * 0.42);
        ctx.closePath();
        ctx.fill();
    }
    render(ctx) {
        for (const b of this.bursts) {
            const p = 1 - b.life / b.dur;
            const a = Math.max(0, Math.min(1, (1 - p) * 1.35));
            const s = b.r;
            const inner = s * 0.28;
            ctx.save();
            ctx.globalAlpha = a;
            ctx.translate(b.x, b.y);
            ctx.rotate(b.angle);

            // 长锋贯穿美漫刀痕（单锋或十字双锋）
            const needleLen = (b.big ? 58 : 38) * (0.75 + p * 0.45);
            const needleW = (b.big ? 6.5 : 4.2) * (1 - p * 0.55);
            this._drawCutNeedle(ctx, needleLen, needleW, b.color);
            if (b.big) {
                ctx.rotate(Math.PI * 0.5);
                this._drawCutNeedle(ctx, needleLen * 0.85, needleW * 0.85, HADES.GOLD_BRIGHT);
                ctx.rotate(-Math.PI * 0.5);
            }

            // 黑墨描边四角星爆核心
            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.moveTo(0, -s - 2);
            ctx.lineTo(inner + 1, -inner - 1);
            ctx.lineTo(s + 2, 0);
            ctx.lineTo(inner + 1, inner + 1);
            ctx.lineTo(0, s + 2);
            ctx.lineTo(-inner - 1, inner + 1);
            ctx.lineTo(-s - 2, 0);
            ctx.lineTo(-inner - 1, -inner - 1);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = b.color;
            ctx.beginPath();
            ctx.moveTo(0, -s);
            ctx.lineTo(inner, -inner);
            ctx.lineTo(s, 0);
            ctx.lineTo(inner, inner);
            ctx.lineTo(0, s);
            ctx.lineTo(-inner, inner);
            ctx.lineTo(-s, 0);
            ctx.lineTo(-inner, -inner);
            ctx.closePath();
            ctx.fill();

            ctx.restore();
        }
    }
}

// 哈迪斯尖端收窄新月刀浪 + 天降能量光柱 + 三分叉神雷 + 双股锯齿噬魂锁链
export class WeaponVisuals {
    constructor() {
        this.slashes = [];
        this.pillars = [];
        this.bolts = [];
        this.beams = [];
    }

    addSlash(x, y, radius, startAngle, sweepAngle, color = HADES.CRIMSON_BRIGHT, fullCircle = false) {
        if (this.slashes.length >= 28) this.slashes.shift();
        const sparks = [];
        const sparkCount = fullCircle ? 8 : 6;
        const span = fullCircle ? Math.PI * 2 : sweepAngle;
        for (let i = 0; i < sparkCount; i++) {
            const frac = (i + 0.5) / sparkCount;
            sparks.push({
                ang: startAngle + span * frac + (Math.random() - 0.5) * 0.14,
                out: 18 + Math.random() * 32,
                size: 5.5 + Math.random() * 5
            });
        }
        this.slashes.push({ x, y, radius, startAngle, sweepAngle, color, fullCircle, sparks, t: 0, dur: 0.38 });
    }

    addPillar(x, y, width = 46, height = 340, color = HADES.GOLD_BRIGHT) {
        if (this.pillars.length >= 16) this.pillars.shift();
        this.pillars.push({ x, y, width, height, color, t: 0, dur: 0.38 });
    }

    addBolt(x1, y1, x2, y2, color = HADES.GOLD_BRIGHT) {
        if (this.bolts.length >= 28) this.bolts.shift();
        const segs = [];
        const steps = 7;
        for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            const jx = (i === 0 || i === steps) ? 0 : (Math.random() - 0.5) * 36;
            const jy = (i === 0 || i === steps) ? 0 : (Math.random() - 0.5) * 36;
            segs.push({ x: x1 + (x2 - x1) * k + jx, y: y1 + (y2 - y1) * k + jy });
        }
        // 3 条分叉侧雷枝 + 落点 4 向地面爬行电弧
        const forks = [];
        for (let f = 0; f < 3; f++) {
            const anchor = segs[1 + f * 2];
            const side = f % 2 === 0 ? 1 : -1;
            const ang = Math.atan2(y2 - y1, x2 - x1) + side * (0.48 + Math.random() * 0.28);
            const len = 42 + Math.random() * 34;
            const midX = anchor.x + Math.cos(ang) * len * 0.55 + (Math.random() - 0.5) * 16;
            const midY = anchor.y + Math.sin(ang) * len * 0.55 + (Math.random() - 0.5) * 16;
            forks.push([anchor, { x: midX, y: midY }, { x: anchor.x + Math.cos(ang) * len, y: anchor.y + Math.sin(ang) * len }]);
        }
        const groundArcs = [];
        for (let g = 0; g < 4; g++) {
            const ang = (g / 4) * Math.PI * 2 + Math.random() * 0.5;
            const len = 28 + Math.random() * 24;
            groundArcs.push([
                { x: x2, y: y2 },
                { x: x2 + Math.cos(ang + 0.25) * len * 0.55, y: y2 + Math.sin(ang + 0.25) * len * 0.55 },
                { x: x2 + Math.cos(ang) * len, y: y2 + Math.sin(ang) * len }
            ]);
        }
        this.bolts.push({ segs, forks, groundArcs, x2, y2, color, t: 0, dur: 0.36 });
    }

    addBeam(x1, y1, x2, y2, color = HADES.CRIMSON_BRIGHT) {
        if (this.beams.length >= 16) this.beams.shift();
        const steps = 7;
        const segsA = [];
        const segsB = [];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        for (let i = 0; i <= steps; i++) {
            const k = i / steps;
            const env = Math.sin(k * Math.PI);
            const wave = Math.sin(k * Math.PI * 3.5) * 13 * env;
            const bx = x1 + dx * k;
            const by = y1 + dy * k;
            segsA.push({ x: bx + nx * wave, y: by + ny * wave });
            segsB.push({ x: bx - nx * wave * 0.9, y: by - ny * wave * 0.9 });
        }
        this.beams.push({ x1, y1, x2, y2, segsA, segsB, color, t: 0, dur: 0.30 });
    }

    update(dt) {
        for (let i = this.slashes.length - 1; i >= 0; i--) {
            this.slashes[i].t += dt;
            if (this.slashes[i].t >= this.slashes[i].dur) this.slashes.splice(i, 1);
        }
        for (let i = this.pillars.length - 1; i >= 0; i--) {
            this.pillars[i].t += dt;
            if (this.pillars[i].t >= this.pillars[i].dur) this.pillars.splice(i, 1);
        }
        for (let i = this.bolts.length - 1; i >= 0; i--) {
            this.bolts[i].t += dt;
            if (this.bolts[i].t >= this.bolts[i].dur) this.bolts.splice(i, 1);
        }
        for (let i = this.beams.length - 1; i >= 0; i--) {
            this.beams[i].t += dt;
            if (this.beams[i].t >= this.beams[i].dur) this.beams.splice(i, 1);
        }
    }

    render(ctx) {
        // 1) 天降能量光柱 / 熔岩火柱
        for (const pl of this.pillars) {
            const p = pl.t / pl.dur;
            const a = Math.max(0, 1 - p * p);
            const curW = pl.width * (1 - p * 0.65);
            const halfW = curW * 0.5;
            const topY = pl.y - pl.height;
            ctx.save();
            // 外层光晕柱
            ctx.globalAlpha = a * 0.34;
            ctx.fillStyle = pl.color;
            ctx.fillRect(pl.x - halfW * 1.45, topY, curW * 1.45, pl.height);
            // 中层主光束
            ctx.globalAlpha = a * 0.85;
            ctx.fillStyle = pl.color;
            ctx.fillRect(pl.x - halfW, topY, curW, pl.height);
            // 黑墨边线增强美漫重影轮廓
            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(pl.x - halfW, topY);
            ctx.lineTo(pl.x - halfW, pl.y);
            ctx.moveTo(pl.x + halfW, topY);
            ctx.lineTo(pl.x + halfW, pl.y);
            ctx.stroke();
            // 象牙白核心激光芯
            ctx.fillStyle = HADES.IVORY;
            ctx.fillRect(pl.x - halfW * 0.38, topY, curW * 0.38, pl.height);
            // 底部爆发爆环
            const br = pl.width * (0.65 + p * 0.9);
            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, br, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = pl.color;
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.restore();
        }

        // 2) 双股锯齿噬魂锁链 + 双汲魂光珠
        for (const bm of this.beams) {
            const p = bm.t / bm.dur;
            const a = Math.max(0, 1 - p);
            ctx.save();
            ctx.globalAlpha = a;
            ctx.lineJoin = 'round';

            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 10;
            ctx.beginPath();
            bm.segsA.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
            ctx.stroke();

            ctx.strokeStyle = bm.color;
            ctx.lineWidth = 5;
            ctx.stroke();

            ctx.strokeStyle = HADES.GOLD_BRIGHT;
            ctx.lineWidth = 2.8;
            ctx.beginPath();
            bm.segsB.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
            ctx.stroke();

            for (let k = 0; k < 2; k++) {
                const f = Math.min(1, p + k * 0.35);
                const orbX = bm.x2 + (bm.x1 - bm.x2) * f;
                const orbY = bm.y2 + (bm.y1 - bm.y2) * f;
                ctx.fillStyle = HADES.INK;
                ctx.beginPath();
                ctx.arc(orbX, orbY, 7.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = k === 0 ? HADES.IVORY : HADES.GOLD_BRIGHT;
                ctx.beginPath();
                ctx.arc(orbX, orbY, 4.5, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        // 3) 真·尖端收窄三层美漫新月刀浪 + 飞散菱形火羽
        for (const sl of this.slashes) {
            const p = sl.t / sl.dur;
            const a = Math.max(0, 1 - p * p);
            const r = sl.radius * (0.80 + p * 0.30);
            const thick = (sl.fullCircle ? 30 : 34) * (1 - p * 0.42);
            ctx.save();
            ctx.globalAlpha = a;

            if (sl.fullCircle) {
                const rot = p * 1.65;
                for (let k = 0; k < 2; k++) {
                    const sa = sl.startAngle + rot + k * Math.PI;
                    fillTaperedCrescent(ctx, sl.x, sl.y, r, sa, 3.6, thick, sl.color, HADES.INK, 4.5);
                    fillTaperedCrescent(ctx, sl.x, sl.y, r - 3, sa + 0.14, 3.3, thick * 0.54, HADES.GOLD_BRIGHT);
                    fillTaperedCrescent(ctx, sl.x, sl.y, r - 5, sa + 0.28, 3.0, thick * 0.22, HADES.IVORY);
                }
            } else {
                const sa = sl.startAngle + p * 0.12;
                fillTaperedCrescent(ctx, sl.x, sl.y, r, sa, sl.sweepAngle, thick, sl.color, HADES.INK, 4.5);
                fillTaperedCrescent(ctx, sl.x, sl.y, r - 3, sa + 0.06, sl.sweepAngle - 0.12, thick * 0.56, HADES.GOLD_BRIGHT);
                fillTaperedCrescent(ctx, sl.x, sl.y, r - 5, sa + 0.12, sl.sweepAngle - 0.24, thick * 0.24, HADES.IVORY);
            }

            // 沿刀弧飞散的菱形火羽星屑
            for (const sp of sl.sparks) {
                const sr = r + sp.out * p;
                const sx = sl.x + Math.cos(sp.ang) * sr;
                const sy = sl.y + Math.sin(sp.ang) * sr;
                const sz = sp.size * (1 - p * 0.48);
                ctx.fillStyle = HADES.INK;
                ctx.beginPath();
                ctx.moveTo(sx, sy - sz - 1.5);
                ctx.lineTo(sx + sz + 1.5, sy);
                ctx.lineTo(sx, sy + sz + 1.5);
                ctx.lineTo(sx - sz - 1.5, sy);
                ctx.closePath();
                ctx.fill();
                ctx.fillStyle = HADES.GOLD_BRIGHT;
                ctx.beginPath();
                ctx.moveTo(sx, sy - sz);
                ctx.lineTo(sx + sz, sy);
                ctx.lineTo(sx, sy + sz);
                ctx.lineTo(sx - sz, sy);
                ctx.closePath();
                ctx.fill();
            }
            ctx.restore();
        }

        // 4) 奥林匹斯三分叉神雷 + 地面爬行电弧
        for (const bt of this.bolts) {
            const p = bt.t / bt.dur;
            const a = Math.max(0, 1 - p);
            ctx.save();
            ctx.globalAlpha = a;
            ctx.lineJoin = 'miter';

            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 11;
            ctx.beginPath();
            bt.segs.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
            ctx.stroke();

            ctx.strokeStyle = bt.color;
            ctx.lineWidth = 5.5;
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2.2;
            ctx.stroke();

            for (const fk of bt.forks) {
                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 5.5;
                ctx.beginPath();
                fk.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                ctx.stroke();
                ctx.strokeStyle = bt.color;
                ctx.lineWidth = 2.8;
                ctx.stroke();
            }

            for (const ga of bt.groundArcs) {
                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 4;
                ctx.beginPath();
                ga.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                ctx.stroke();
                ctx.strokeStyle = HADES.IVORY;
                ctx.lineWidth = 2;
                ctx.stroke();
            }

            const er = 16 + p * 28;
            ctx.strokeStyle = bt.color;
            ctx.lineWidth = 3.2;
            ctx.beginPath();
            ctx.arc(bt.x2, bt.y2, er, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }
}

export class EffectLayer {
    constructor() {
        this.flash = new ScreenFlash();
        this.ambient = new AmbientEmbers();
        this.heroTrail = new HeroTrail();
        this.ground = new GroundRunes();
        this.pulses = new RingPulse();
        this.hits = new HitBursts();
        this.weapons = new WeaponVisuals();
        this.delays = [];
    }

    levelUp(x, y) {
        this.weapons.addPillar(x, y, 58, 380, HADES.GOLD_BRIGHT);
        this.ground.emit(x, y, 88, HADES.GOLD_BRIGHT, 'bolt', 0.85);
        this.pulses.emit(x, y, '244,196,78', 210);
        this.pulses.emit(x, y, '255,248,231', 140);
        this.flash.flash('244,196,78', 0.24, 2.8);
    }

    hit(x, y, color = HADES.GOLD_BRIGHT, big = false) {
        this.hits.emit(x, y, color, big);
    }

    bossSpawn() {
        this.flash.flash('230,57,70', 0.42, 1.8);
    }

    achievement() {
        this.flash.flash('46,196,182', 0.18, 2.4);
    }

    criticalHit() {
        this.flash.flash('244,196,78', 0.16, 6.2);
    }

    schedule(seconds, fn) {
        const entry = { t: seconds, fn, cancelled: false };
        this.delays.push(entry);
        return entry;
    }

    update(dt) {
        this.flash.update(dt);
        this.ambient.update(dt);
        this.heroTrail.update(dt);
        this.ground.update(dt);
        this.pulses.update(dt);
        this.hits.update(dt);
        this.weapons.update(dt);
        if (this.delays.length) {
            for (let i = this.delays.length - 1; i >= 0; i--) {
                const d = this.delays[i];
                d.t -= dt;
                if (d.t <= 0) {
                    this.delays.splice(i, 1);
                    if (!d.cancelled) {
                        try {
                            d.fn();
                        } catch (err) {
                            console.warn('[effects] scheduled callback error', err);
                        }
                    }
                }
            }
        }
    }

    renderWorld(ctx) {
        this.ground.render(ctx);
        this.heroTrail.render(ctx);
        this.weapons.render(ctx);
        this.pulses.render(ctx);
        this.hits.render(ctx);
    }

    renderScreen(ctx, left, top, w, h, stageId = 'tartarus') {
        this.ambient.render(ctx, left, top, w, h, stageId);
        this.flash.render(ctx, left, top, w, h);
    }
}
