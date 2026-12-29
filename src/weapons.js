// 完整保留原版 10 大武器数值成长、满级形态进化与空间哈希查询，增加哈迪斯美漫刀光、神雷折线与受击击退反馈
import { Mine, OrbitShard, Projectile } from './entities.js';
import { HADES } from './hades-art.js';
import { hasSynergyPassive } from './roguelite.js';

const LEVEL_DMG_CURVE = [1.0, 1.28, 1.62, 2.05, 2.65];

export class Weapon {
    constructor(def) {
        this.def = def;
        this.id = def.id;
        this.name = def.name;
        this.icon = def.icon;
        this.level = 1;
        this.evolved = false;
        this.cooldown = 0.08;
        this._shards = null;
        this._dunkCooldown = 2.2;
    }

    levelUp(player = null) {
        this.level++;
        if (player) this.checkEvolution(player);
    }

    checkEvolution(player) {
        if (!this.def.evolveLevel || this.level < this.def.evolveLevel) return false;
        if (hasSynergyPassive(player, this.id)) {
            this.evolved = true;
            return true;
        }
        return false;
    }

    isEvolved() {
        return !!this.evolved;
    }

    update(dt, player, game) {
        if (this.def.type === 'orbit') {
            this._ensureShards(player);
            for (const s of this._shards) s.update(dt, player, game);
            if (this._shards.length >= 8) {
                this._dunkCooldown -= dt;
                if (this._dunkCooldown <= 0) {
                    this._dunkCooldown = 6.5;
                    this._triggerEightBallDunk(player, game);
                }
            }
            return;
        }
        this.cooldown -= dt;
        if (this.cooldown <= 0) {
            this.fire(player, game);
            this.cooldown = this.getCooldown(player);
        }
    }

    getDamage(player) {
        const lvMult = LEVEL_DMG_CURVE[Math.min(LEVEL_DMG_CURVE.length - 1, Math.max(0, this.level - 1))];
        let base = this.def.baseDamage * lvMult * player.getDamageMult() * player.getWeaponSchoolDamageMult(this.id);
        if (this.isEvolved()) base *= (this.def.evolveDamageMult || 1.35);
        return base;
    }

    _rollCrit(player, game, baseDamage, x, y, color) {
        let chance = player.getCritChance();
        if (this.isEvolved() && this.def.evolveBonusCrit) chance += this.def.evolveBonusCrit;
        if (chance > 0 && Math.random() < chance) {
            const dmg = baseDamage * player.getCritMultiplier();
            game.createFloatingText(`${Math.round(dmg)}!`, x, y, HADES.GOLD_BRIGHT, { crit: true });
            return dmg;
        }
        game.createFloatingText(Math.round(baseDamage), x, y, color);
        return baseDamage;
    }

    getCooldown(player) {
        let cd = this.def.baseCooldown * Math.pow(0.92, this.level - 1) * player.getCooldownMult() * player.getWeaponSchoolCooldownMult(this.id);
        if (this.isEvolved() && this.def.evolveCooldownMult) cd *= this.def.evolveCooldownMult;
        return cd;
    }

    getRange(player) {
        let r = this.def.baseRange * (1 + (this.level - 1) * 0.11) * player.getAreaMult();
        if (this.isEvolved() && this.id === 'garlic') r *= 1.35;
        return r;
    }

    getOrbitShardCount(player) {
        let n = 1 + Math.max(1, this.level);
        if (this.isEvolved()) n = 8;
        const extra = (player.resonance?.extraOrbitShards || 0) + Math.floor((player.passives?.cooldown?.count || 0) / 3);
        return Math.min(12, n + extra);
    }

    _ensureShards(player) {
        const count = this.getOrbitShardCount(player);
        const radius = this.getRange(player);
        const dmg = this.getDamage(player);
        if (!this._shards || this._shards.length !== count) {
            this._shards = [];
            for (let i = 0; i < count; i++) {
                this._shards.push(new OrbitShard(this, i, count, radius, dmg));
            }
        } else {
            for (const s of this._shards) {
                s.radius = radius;
                s.damage = dmg;
                s.total = count;
            }
        }
    }

    renderExtras(ctx, player) {
        if (this.def.type === 'orbit' && this._shards) {
            if (player && this._shards.length > 0) {
                ctx.save();
                ctx.strokeStyle = 'rgba(244, 196, 78, 0.24)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(player.x, player.y, this._shards[0].radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
            for (const s of this._shards) s.render(ctx);
        }
    }

    fire(player, game) {
        switch (this.def.type) {
            case 'melee': return this._fireMelee(player, game);
            case 'projectile': return this._fireProjectile(player, game);
            case 'instant': return this._fireInstant(player, game);
            case 'aura': return this._fireAura(player, game);
            case 'mine': return this._fireMine(player, game);
            case 'nova': return this._fireNova(player, game);
            case 'drain': return this._fireDrain(player, game);
            case 'meteor': return this._fireMeteor(player, game);
        }
    }

    _triggerEightBallDunk(player, game) {
        const px = player.x;
        const py = player.y;
        const blastR = Math.max(260, this.getRange(player) * 2.55);
        const dunkDmg = this.getDamage(player) * 3.4;
        game.effects.weapons.addPillar(px, py, 64, 380, '#ff8c42');
        game.effects.pulses.emit(px, py, '255,140,66', blastR);
        game.effects.pulses.emit(px, py, '255,209,102', blastR * 0.72);
        game.effects.weapons.addSlash(px, py, blastR * 0.78, 0, Math.PI * 2, '#ff8c42', true);
        game.effects.ground.emit(px, py, blastR * 0.65, '#ff8c42', 'fire', 0.85);
        game.createParticles(px, py, '#ff8c42', 20);
        game.createParticles(px, py, '#ffd166', 16);
        for (const s of this._shards) {
            game.effects.weapons.addBeam(s.x, s.y, px, py, '#ffd166');
        }
        for (const e of game.spatial.queryRect(px, py, blastR)) {
            if (Math.hypot(e.x - px, e.y - py) <= blastR) {
                const dmg = this._rollCrit(player, game, dunkDmg, e.x, e.y - 24, '#ffd166');
                e.takeDamage(dmg, px, py);
                e.applyKnockback?.(px, py, 240);
                game.effects.hit(e.x, e.y, '#ff8c42', true);
            }
        }
        game.createFloatingText('★ 八球灌篮！', px, py - 58, '#ffd166', { crit: true });
        game.shake?.(0.42);
        game.audio?.explosion?.();
    }

    _fireMelee(player, game) {
        const range = this.getRange(player);
        const baseDmg = this.getDamage(player);
        const evolved = this.isEvolved();
        const dualSided = evolved || this.level >= 3;
        const nearest = game.spatial.findNearestEnemy(player.x, player.y, Math.max(range * 1.85, 280));
        const aimAngle = nearest
            ? Math.atan2(nearest.y - player.y, nearest.x - player.x)
            : (Number.isFinite(player.moveAngle) ? player.moveAngle : (player.facingRight ? 0 : Math.PI));
        const cosA = Math.cos(aimAngle);
        const sinA = Math.sin(aimAngle);

        const strikePass = (isSecond) => {
            if (!game.player || game.player.dead) return;
            const px = game.player.x;
            const py = game.player.y;
            const candidates = game.spatial.queryRect(px, py, Math.max(range, 64));
            if (evolved) {
                game.effects.weapons.addSlash(px, py, range * (isSecond ? 1.08 : 0.94), isSecond ? 0.9 : 0, Math.PI * 2, isSecond ? HADES.GOLD_BRIGHT : HADES.CRIMSON_BRIGHT, true);
                if (!isSecond) {
                    game.effects.pulses.emit(px, py, '230,57,70', range * 0.98);
                    game.effects.weapons.addPillar(px + cosA * 22, py + sinA * 22, 36, 260, HADES.CRIMSON_BRIGHT);
                }
            } else if (!dualSided) {
                game.effects.weapons.addSlash(px, py, range * 0.92, aimAngle - 0.78, 1.56, HADES.CRIMSON_BRIGHT, false);
            } else if (!isSecond) {
                game.effects.weapons.addSlash(px, py, range * 0.94, aimAngle - 0.82, 1.64, HADES.CRIMSON_BRIGHT, false);
                game.effects.weapons.addSlash(px, py, range * 0.94, aimAngle + Math.PI - 0.82, 1.64, HADES.GOLD, false);
            } else {
                game.effects.weapons.addSlash(px, py, range * 1.06, aimAngle - 0.45, 1.60, HADES.GOLD_BRIGHT, false);
                game.effects.weapons.addSlash(px, py, range * 1.06, aimAngle + Math.PI - 0.45, 1.60, HADES.CRIMSON_BRIGHT, false);
            }
            game.createParticles(px + cosA * range * 0.48, py + sinA * range * 0.48, HADES.CRIMSON_BRIGHT, 4);
            if (dualSided) game.createParticles(px - cosA * range * 0.48, py - sinA * range * 0.48, HADES.GOLD_BRIGHT, 4);

            let hitAny = false;
            for (const enemy of candidates) {
                const dx = enemy.x - px;
                const dy = enemy.y - py;
                if (evolved) {
                    if (Math.hypot(dx, dy) > range) continue;
                } else {
                    const along = dx * cosA + dy * sinA;
                    const perp = Math.abs(-dx * sinA + dy * cosA);
                    if (!dualSided) {
                        if (along < -18 || along > range || perp > 64) continue;
                    } else {
                        if (Math.abs(along) > range || perp > 68) continue;
                    }
                }
                const dmg = this._rollCrit(game.player, game, baseDmg, enemy.x, enemy.y - 22, isSecond ? HADES.GOLD_BRIGHT : HADES.CRIMSON_BRIGHT);
                enemy.takeDamage(dmg, px, py);
                game.effects.hit(enemy.x, enemy.y, isSecond ? HADES.CRIMSON_BRIGHT : HADES.GOLD_BRIGHT, isSecond);
                hitAny = true;
            }
            if (evolved && hitAny && !isSecond) game.player.heal(1.5);
        };

        strikePass(false);
        if (dualSided) game.effects.schedule(0.15, () => strikePass(true));
        game.audio.shoot();
    }

    _fireProjectile(player, game) {
        const evolved = this.isEvolved();
        let count = this.level >= 3 ? 2 : 1;
        if (evolved && this.id === 'knife') count = 5;
        else if (evolved && this.id === 'magic_wand') count = 5;
        else if (evolved && this.id === 'boomerang') count = 3;
        if ((this.id === 'knife' || this.id === 'magic_wand') && player.resonance?.extraProj) {
            count += player.resonance.extraProj;
        }
        const spreadDeg = count > 1 ? (evolved ? 22 : 14) : 0;
        const isNailong = (player.meta?.aspect?.id || 'zagreus') === 'zagreus';
        const target = game.spatial.findNearestEnemy(player.x, player.y, this.getRange(player));
        let base;
        if (target) {
            base = Math.atan2(target.y - player.y, target.x - player.x);
        } else if (isNailong) {
            base = Number.isFinite(player.moveAngle) ? player.moveAngle : (player.facingRight ? 0 : Math.PI);
        } else {
            return;
        }
        const muzzleX = player.x + Math.cos(base) * 24;
        const muzzleY = player.y + Math.sin(base) * 24;
        const muzzleColor = this.id === 'knife' ? HADES.GOLD_BRIGHT : (this.id === 'boomerang' ? HADES.CRIMSON_BRIGHT : HADES.JADE_BRIGHT);
        const pulseRgb = this.id === 'knife' ? '244,196,78' : (this.id === 'boomerang' ? '230,57,70' : '46,196,182');
        game.effects.pulses.emit(muzzleX, muzzleY, pulseRgb, 38);
        game.effects.hit(muzzleX, muzzleY, muzzleColor, false);
        game.createParticles(muzzleX, muzzleY, muzzleColor, 6);
        for (let i = 0; i < count; i++) {
            let offset = ((i - (count - 1) / 2) * spreadDeg * Math.PI) / 180;
            if (evolved && this.id === 'boomerang' && i === count - 1) {
                offset = Math.PI;
            }
            game.projectiles.push(
                new Projectile(player.x, player.y, base + offset, this.def, this.getDamage(player), this.level, player, evolved)
            );
        }
        game.audio.shoot();
    }

    _fireInstant(player, game) {
        const range = this.getRange(player);
        const baseDmg = this.getDamage(player);
        const targets = [];
        for (const e of game.spatial.queryRect(player.x, player.y, range)) {
            if (Math.hypot(e.x - player.x, e.y - player.y) < range) targets.push(e);
        }
        if (!targets.length) return;
        const evolved = this.isEvolved();
        const strikes = Math.min(targets.length, 1 + (evolved ? 2 : 0) + (player.resonance?.extraLightningStrikes || 0));
        const picked = new Set();
        for (let i = 0; i < strikes; i++) {
            let target = null;
            while (picked.size < targets.length) {
                const cand = targets[Math.floor(Math.random() * targets.length)];
                if (!picked.has(cand)) {
                    target = cand;
                    picked.add(cand);
                    break;
                }
            }
            if (!target) break;
            const dmg = this._rollCrit(player, game, baseDmg, target.x, target.y - 22, HADES.GOLD_BRIGHT);
            target.takeDamage(dmg, player.x, player.y);
            game.effects.weapons.addPillar(target.x, target.y, 44, 340, HADES.GOLD_BRIGHT);
            game.effects.weapons.addBolt(target.x + (Math.random() - 0.5) * 30, target.y - 240, target.x, target.y, HADES.GOLD_BRIGHT);
            game.effects.ground.emit(target.x, target.y, 58, HADES.GOLD_BRIGHT, 'bolt', 0.72);
            game.effects.pulses.emit(target.x, target.y, '244,196,78', 82);
            game.effects.hit(target.x, target.y, HADES.GOLD_BRIGHT, true);
            game.createParticles(target.x, target.y, HADES.GOLD_BRIGHT, 16);

            if (this.def.chain && this.level >= 2) {
                let current = target;
                const chained = new Set([current]);
                const chainCount = (this.level - 1) + (evolved ? 2 : 0) + (player.resonance?.extraChains || 0);
                for (let c = 0; c < chainCount; c++) {
                    let nearest = null;
                    let minD = Infinity;
                    for (const e of game.spatial.queryRect(current.x, current.y, 185)) {
                        if (chained.has(e)) continue;
                        const d = Math.hypot(e.x - current.x, e.y - current.y);
                        if (d < 185 && d < minD) {
                            minD = d;
                            nearest = e;
                        }
                    }
                    if (!nearest) break;
                    nearest.takeDamage(dmg * 0.74, current.x, current.y);
                    game.effects.weapons.addBolt(current.x, current.y, nearest.x, nearest.y, HADES.JADE_BRIGHT);
                    game.effects.hit(nearest.x, nearest.y, HADES.JADE_BRIGHT);
                    chained.add(nearest);
                    current = nearest;
                }
            }
        }
        game.audio.shoot();
    }

    _fireAura(player, game) {
        const range = this.getRange(player);
        const baseDmg = this.getDamage(player);
        const evolved = this.isEvolved();
        const canCrit = !!player.resonance?.fortressCanCrit;
        let hits = 0;
        for (const enemy of game.spatial.queryRect(player.x, player.y, range)) {
            if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < range) {
                const dmg = canCrit ? this._rollCrit(player, game, baseDmg, enemy.x, enemy.y - 14, HADES.JADE_BRIGHT) : baseDmg;
                enemy.takeDamage(dmg, player.x, player.y);
                if (evolved && (!enemy.slowTimer || enemy.slowTimer < 0.6)) {
                    enemy.slowTimer = 0.6;
                    enemy.slowPct = Math.max(enemy.slowPct || 0, 0.25);
                }
                if (hits < 4) {
                    game.effects.hit(enemy.x, enemy.y, HADES.JADE_BRIGHT);
                    game.createParticles(enemy.x, enemy.y, HADES.JADE_BRIGHT, 3);
                }
                hits++;
            }
        }
    }

    _fireMine(player, game) {
        const radius = this.getRange(player);
        const dmg = this.getDamage(player);
        const fuse = this.def.fuse || 1.15;
        const evolved = this.isEvolved();
        game.mines.push(new Mine(player.x, player.y, radius, dmg, fuse));
        if (evolved) {
            const baseA = Math.random() * Math.PI * 2;
            for (let k = 0; k < 2; k++) {
                const a = baseA + k * ((Math.PI * 2) / 3);
                game.mines.push(new Mine(player.x + Math.cos(a) * 62, player.y + Math.sin(a) * 62, radius * 0.9, dmg, fuse));
            }
        } else if (this.level >= 3) {
            const a = Math.random() * Math.PI * 2;
            game.mines.push(new Mine(player.x + Math.cos(a) * 52, player.y + Math.sin(a) * 52, radius * 0.85, dmg * 0.85, fuse));
        }
        game.audio.shoot();
    }

    _fireNova(player, game) {
        const range = this.getRange(player);
        const baseDmg = this.getDamage(player);
        const slowPct = this.isEvolved() ? 0.72 : Math.min(0.60, (this.def.slowPct ?? 0.38) + (this.level - 1) * 0.05);
        const slowDur = (this.isEvolved() ? 2.1 : (this.def.slowDuration ?? 1.35)) + (player.resonance?.extraFrostSlow || 0);
        game.effects.ground.emit(player.x, player.y, range * 0.82, HADES.ICE, 'frost', 0.75);
        game.effects.pulses.emit(player.x, player.y, '72,202,228', range);
        game.effects.pulses.emit(player.x, player.y, '180,248,255', range * 0.65);
        game.effects.weapons.addSlash(player.x, player.y, range * 0.78, 0, Math.PI * 2, HADES.ICE, true);
        game.createParticles(player.x, player.y, HADES.ICE, 18);
        for (const enemy of game.spatial.queryRect(player.x, player.y, range)) {
            if (Math.hypot(enemy.x - player.x, enemy.y - player.y) < range) {
                const dmg = this._rollCrit(player, game, baseDmg, enemy.x, enemy.y - 20, HADES.ICE);
                enemy.takeDamage(dmg, player.x, player.y);
                if (!enemy.slowTimer || enemy.slowTimer < slowDur) {
                    enemy.slowTimer = slowDur;
                    enemy.slowPct = slowPct;
                }
            }
        }
        if (this.isEvolved()) {
            const r = range;
            const d2 = baseDmg * 0.85;
            game.effects.schedule(0.38, () => {
                if (!game.player || game.player.dead) return;
                game.effects.pulses.emit(player.x, player.y, '123,246,234', r);
                for (const e of game.spatial.queryRect(player.x, player.y, r)) {
                    if (Math.hypot(e.x - player.x, e.y - player.y) < r) e.takeDamage(d2, player.x, player.y);
                }
            });
        }
        game.audio.shoot();
    }

    _fireDrain(player, game) {
        const range = this.getRange(player);
        const baseDmg = this.getDamage(player);
        const steal = (this.def.lifestealPct ?? 0.10) * (this.isEvolved() ? 2.2 : 1);
        const targetCount = this.isEvolved() ? 4 : (this.level >= 3 ? 2 : 1);
        const nearby = game.spatial
            .queryRect(player.x, player.y, range)
            .filter((e) => Math.hypot(e.x - player.x, e.y - player.y) < range)
            .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y));
        const targets = nearby.slice(0, targetCount);
        if (!targets.length) return;
        let totalDmg = 0;
        for (const e of targets) {
            const dmg = this._rollCrit(player, game, baseDmg, e.x, e.y - 16, HADES.CRIMSON_BRIGHT);
            e.takeDamage(dmg);
            totalDmg += dmg;
            game.effects.weapons.addBeam(player.x, player.y - 6, e.x, e.y, HADES.CRIMSON_BRIGHT);
            game.effects.hit(e.x, e.y, HADES.CRIMSON_BRIGHT);
        }
        game.effects.pulses.emit(player.x, player.y, '46,196,182', 42);
        player.heal(totalDmg * steal);
    }

    _fireMeteor(player, game) {
        const range = this.getRange(player);
        const blastR = (this.def.blastRadius || 96) * (1 + (this.level - 1) * 0.10) * player.getAreaMult();
        const baseDmg = this.getDamage(player);
        const evolved = this.isEvolved();
        const count = (evolved ? 3 : (this.level >= 3 ? 2 : 1)) + (player.resonance?.infernoExtraMeteors || 0);
        const candidates = game.spatial
            .queryRect(player.x, player.y, range)
            .filter((e) => Math.hypot(e.x - player.x, e.y - player.y) < range);
        for (let i = 0; i < count; i++) {
            const target = candidates.length > 0
                ? candidates[Math.floor(Math.random() * candidates.length)]
                : { x: player.x + (Math.random() - 0.5) * 220, y: player.y + (Math.random() - 0.5) * 220 };
            const tx = target.x;
            const ty = target.y;
            const sx = tx + (Math.random() > 0.5 ? 115 : -115);
            const sy = ty - 310;

            // 斜坠灼烧彗星拖尾（三层火线 + 碎星粒子）
            game.effects.weapons.addBeam(sx, sy, tx, ty, HADES.CRIMSON_BRIGHT);
            game.effects.weapons.addBeam(sx - 8, sy + 6, tx, ty, '#ff6b35');
            game.effects.weapons.addBeam(sx + 6, sy - 4, tx, ty, HADES.GOLD_BRIGHT);
            game.effects.weapons.addBolt(sx, sy, tx, ty, '#ff6b35');
            game.effects.weapons.addPillar(tx, ty, evolved ? 60 : 46, 360, '#ff6b35');
            game.effects.ground.emit(tx, ty, blastR * 0.92, '#ff6b35', 'fire', 0.9);
            game.effects.pulses.emit(tx, ty, '255,107,53', blastR);
            game.effects.pulses.emit(tx, ty, '244,196,78', blastR * 0.68);
            game.effects.weapons.addSlash(tx, ty, blastR * 0.78, 0, Math.PI * 2, '#ff6b35', true);
            game.createParticles(tx, ty, '#ff6b35', 16);
            game.createParticles(tx, ty, HADES.GOLD_BRIGHT, 10);
            game.createParticles(tx, ty, HADES.CRIMSON_BRIGHT, 8);

            for (const e of game.spatial.queryRect(tx, ty, blastR)) {
                if (Math.hypot(e.x - tx, e.y - ty) <= blastR) {
                    const dmg = this._rollCrit(player, game, baseDmg, e.x, e.y - 20, '#ff6b35');
                    e.takeDamage(dmg, tx, ty);
                    game.effects.hit(e.x, e.y, '#ff6b35', true);
                }
            }

            // 延时余烬二段灼烧爆裂
            const burnR = blastR * 0.85;
            const burnDmg = baseDmg * (evolved ? 0.42 : 0.30);
            game.effects.schedule(0.24, () => {
                if (!game.player || game.player.dead) return;
                game.effects.pulses.emit(tx, ty, '230,57,70', burnR);
                game.createParticles(tx, ty, '#ff6b35', 6);
                for (const e of game.spatial.queryRect(tx, ty, burnR)) {
                    if (Math.hypot(e.x - tx, e.y - ty) <= burnR) {
                        e.takeDamage(burnDmg, tx, ty);
                    }
                }
            });
        }
        game.shake?.(evolved ? 0.32 : 0.20);
        game.audio.explosion();
    }
}
