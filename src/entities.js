// 核心实体系统（完整保留原版属性倍率、闪避、护甲、敌人原型行为与 Boss 技能，全面接入哈迪斯离屏重影美术）
import { CONFIG } from './config.js';
import { ENEMIES } from './data.js';
import { HADES, blitRegion, drawAvatar3D, drawAvatarFrame, getEnemyComicSprite, getHeroSprite, getOrbSprite } from './hades-art.js';
import { computeSchoolResonance, getWeaponSchoolCooldownMult, getWeaponSchoolDamageMult } from './roguelite.js';

export class Player {
    constructor(x, y, bonuses = null) {
        this.x = x;
        this.y = y;
        this.size = CONFIG.PLAYER_SIZE;
        this.meta = bonuses || {
            flatHp: 0,
            maxHpMult: 1,
            damageMult: 1,
            speedMult: 1,
            areaMult: 1,
            cooldownMult: 1,
            critBonus: 0,
            armorBonus: 0,
            regenBonus: 0,
            deathDefiance: 0,
            expMult: 1,
            aspectColor: HADES.CRIMSON_BRIGHT
        };
        this.baseMaxHp = Math.round((90 + (this.meta.flatHp || 0)) * (this.meta.maxHpMult || 1));
        this.maxHp = this.baseMaxHp;
        this.hp = this.baseMaxHp;
        this.deathDefiance = this.meta.deathDefiance || 0;
        this.aspectColor = this.meta.aspectColor || HADES.CRIMSON_BRIGHT;
        this.chaosDamageMult = 1;
        this.chaosCooldownMult = 1;
        this.permChaosDmgMult = 1;
        this.chaosMaxHpMult = 1;
        this.chaosFlatHp = 0;
        this.chaosSpeedMult = 1;
        this.chaosArmor = 0;
        this.overdriveSpeedMult = 1;
        this.overdriveCooldownMult = 1;
        this.comboDmgMult = 1;
        this.comboSpeedMult = 1;
        this.comboCooldownMult = 1;
        this.level = 1;
        this.exp = 0;
        this.expToNext = 135;
        this.weapons = [];
        this.passives = Object.create(null);
        this.invincible = false;
        this.invincibleTimer = 0;
        this.dead = false;
        this.unhitTimer = 0;
        this.facingRight = true;
        this.moveAngle = 0;
        this.isMoving = false;
        this.moveSpeedRatio = 0;
        this.movePhase = 0;
        this._trailAccum = 0;
        this.resonance = computeSchoolResonance(this);
    }

    applyMetaBonuses(bonuses) {
        if (!bonuses) return;
        const prevMax = this.maxHp;
        const prevDD = this.meta?.deathDefiance || 0;
        this.meta = bonuses;
        this.aspectColor = bonuses.aspectColor || HADES.CRIMSON_BRIGHT;
        this.baseMaxHp = Math.round((90 + (bonuses.flatHp || 0)) * (bonuses.maxHpMult || 1));
        this.recalculateStats();
        if (this.maxHp > prevMax) {
            this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
        }
        const addedDD = Math.max(0, (bonuses.deathDefiance || 0) - prevDD);
        if (addedDD > 0) this.deathDefiance += addedDD;
    }

    update(dt, game, moveVec) {
        const v = moveVec || { x: 0, y: 0 };
        const moveMag = Math.hypot(v.x, v.y);
        if (moveMag > 0.08) {
            this.moveAngle = Math.atan2(v.y, v.x);
            this.isMoving = true;
            this.moveSpeedRatio = Math.min(1, moveMag);
            this.movePhase += dt * (8 + 5 * this.moveSpeedRatio);
        } else {
            this.isMoving = false;
            this.moveSpeedRatio = 0;
        }
        if (Math.abs(v.x) > 0.05) this.facingRight = v.x >= 0;
        const stageSpeedMult = game.stageMods?.playerSpeedMult ?? 1;
        const speed = CONFIG.PLAYER_SPEED * this.getSpeedMult() * stageSpeedMult;
        this.x += v.x * speed * dt;
        this.y += v.y * speed * dt;

        // 疾行冥火足迹与零星火星
        if (Math.hypot(v.x, v.y) > 0.12) {
            this._trailAccum += dt;
            if (this._trailAccum >= 0.042) {
                this._trailAccum = 0;
                game.effects?.heroTrail?.emit(this.x, this.y + 16, this.facingRight);
                if (Math.random() < 0.35) {
                    game.createParticles(this.x, this.y + 14, HADES.GOLD_BRIGHT, 1);
                }
            }
        }

        for (const w of this.weapons) w.update(dt, this, game);

        if (this.invincible) {
            this.invincibleTimer -= dt;
            if (this.invincibleTimer <= 0) this.invincible = false;
        }

        const regen = this._passiveSum('hpRegen') + (this.meta?.regenBonus || 0) + (this.resonance?.regenBonus || 0);
        if (regen) this.heal(regen * dt);

        this.unhitTimer += dt;
        if (game.run && this.unhitTimer > (game.run.longestUnhit || 0)) {
            game.run.longestUnhit = this.unhitTimer;
        }
    }

    addPassive(def) {
        this.passives[def.id] ??= { def, count: 0 };
        if (this.passives[def.id].count >= CONFIG.PASSIVE_MAX_STACK) return;
        this.passives[def.id].count++;
        this.recalculateStats();
    }

    _passiveSum(key) {
        let total = 0;
        for (const id in this.passives) {
            const p = this.passives[id];
            if (p.def.effect[key] !== undefined) total += p.def.effect[key] * p.count;
        }
        return total;
    }

    _passiveMult(key) {
        let mult = 1;
        for (const id in this.passives) {
            const p = this.passives[id];
            if (p.def.effect[key] !== undefined) mult *= Math.pow(1 + p.def.effect[key], p.count);
        }
        return mult;
    }

    recalculateStats() {
        const prevMaxHp = this.maxHp;
        this.resonance = computeSchoolResonance(this);
        this.maxHp = Math.max(
            25,
            Math.round((this.baseMaxHp + (this.chaosFlatHp || 0)) * this._passiveMult('maxHpMult') * (this.chaosMaxHpMult || 1))
        );
        if (this.maxHp > prevMaxHp) {
            this.hp += this.maxHp - prevMaxHp;
        }
        this.hp = Math.min(this.hp, this.maxHp);
    }

    getDamageMult() { return this._passiveMult('damageMult') * (this.meta?.damageMult || 1) * (this.chaosDamageMult || 1) * (this.permChaosDmgMult || 1) * (this.comboDmgMult || 1); }
    getWeaponSchoolDamageMult(weaponId) { return getWeaponSchoolDamageMult(this, weaponId); }
    getWeaponSchoolCooldownMult(weaponId) { return getWeaponSchoolCooldownMult(this, weaponId); }
    getAreaMult() { return this._passiveMult('areaMult') * (this.meta?.areaMult || 1) * (1 + (this.resonance?.areaBonus || 0)); }
    getCooldownMult() {
        let mult = (this.meta?.cooldownMult || 1) * (this.chaosCooldownMult || 1) * (this.overdriveCooldownMult || 1) * (this.comboCooldownMult || 1);
        for (const id in this.passives) {
            const p = this.passives[id];
            const v = p.def.effect.cooldownMult;
            if (v !== undefined) mult *= Math.pow(1 + v, p.count);
        }
        return Math.max(0.22, mult);
    }
    getSpeedMult() { return this._passiveMult('speedMult') * (this.meta?.speedMult || 1) * (this.chaosSpeedMult || 1) * (this.overdriveSpeedMult || 1) * (this.comboSpeedMult || 1); }
    getExpMult() { return this._passiveMult('expMult') * (this.meta?.expMult || 1); }
    getMagnetRange() {
        let mult = 1;
        for (const id in this.passives) {
            const p = this.passives[id];
            const v = p.def.effect.magnetMult;
            if (v !== undefined) mult *= Math.pow(1 + v, p.count);
        }
        return CONFIG.MAGNET_BASE * mult;
    }
    getArmor() { return this._passiveSum('armor') + (this.meta?.armorBonus || 0) + (this.resonance?.armorBonus || 0) + (this.chaosArmor || 0); }
    getCritChance() { return 0.03 + (this.meta?.critBonus || 0) + (this.resonance?.critBonus || 0) + this._passiveSum('critChance'); }
    getCritMultiplier() { return 1.55 + (this.meta?.critDmgBonus || 0) + (this.resonance?.critDmgBonus || 0); }
    getDodgeChance() { return Math.min(0.35, this._passiveSum('dodgeChance')); }
    getDamageReduction() { return Math.min(0.55, this._passiveSum('damageReduction') + (this.resonance?.damageReductionBonus || 0)); }

    gainExp(amount, game) {
        this.exp += amount * 0.78 * this.getExpMult();
        let count = 0;
        while (this.exp >= this.expToNext) {
            this.exp -= this.expToNext;
            this.level++;
            this.expToNext = Math.floor(this.expToNext * 1.38 + 45);
            this.hp = Math.min(this.hp + 4, this.maxHp);
            count++;
        }
        if (count > 0 && game) {
            game.onPlayerLevelUp(count);
        }
        return count;
    }

    takeDamage(damage, game) {
        if (this.invincible || this.dead) return;
        const dodge = this.getDodgeChance();
        if (dodge > 0 && Math.random() < dodge) {
            game?.createFloatingText?.('闪避!', this.x, this.y - 34, HADES.JADE_BRIGHT);
            return;
        }
        const afterArmor = Math.max(1, damage - this.getArmor());
        const taken = Math.max(1, afterArmor * (1 - this.getDamageReduction()));
        this.hp -= taken;
        this.invincible = true;
        this.invincibleTimer = CONFIG.INVINCIBILITY_TIME;
        this.unhitTimer = 0;
        if (game?.run) game.run.tookAnyDamage = true;
        game?.onPlayerHurt?.(taken);
        if (this.hp <= 0) {
            if (this.deathDefiance > 0) {
                this.deathDefiance--;
                this.hp = Math.max(1, Math.round(this.maxHp * 0.42));
                this.invincible = true;
                this.invincibleTimer = 1.4;
                game?.onDeathDefiance?.();
                return;
            }
            this.hp = 0;
            this.dead = true;
        }
    }

    heal(amount) {
        this.hp = Math.min(this.hp + amount, this.maxHp);
    }

    render(ctx) {
        const strobe = this.invincible && Math.floor(performance.now() / 60) % 2 === 0 ? 0.45 : 1;
        ctx.save();
        if (strobe < 1) ctx.globalAlpha = strobe;

        const now = performance.now();
        // 主角脚下双层旋转奥林匹斯战纹微环（随英雄化身切换主题色）
        const auraR = 27 + Math.sin(now / 200) * 3;
        const spin = now * 0.0022;
        ctx.strokeStyle = this.aspectColor || HADES.CRIMSON_BRIGHT;
        ctx.globalAlpha = strobe * 0.52;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(this.x, this.y + 4, auraR + 4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(244, 196, 78, 0.58)';
        ctx.globalAlpha = strobe;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(this.x, this.y + 4, auraR - 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = HADES.GOLD_BRIGHT;
        for (let k = 0; k < 4; k++) {
            const a = spin + (k / 4) * Math.PI * 2;
            const px = this.x + Math.cos(a) * (auraR + 4);
            const py = this.y + 4 + Math.sin(a) * (auraR + 4);
            ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
        }

        // 冥翠毒瘴双层反向旋转八角法阵 + 4 团环绕冥火球
        const garlic = this.weapons.find((w) => w.id === 'garlic');
        if (garlic) {
            const range = garlic.getRange(this);
            const pulse = 0.48 + Math.sin(now / 220) * 0.16;
            const rot = now * 0.0014;
            ctx.fillStyle = 'rgba(46, 196, 182, 0.12)';
            ctx.beginPath();
            ctx.arc(this.x, this.y, range, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = HADES.INK;
            ctx.lineWidth = 6.5;
            ctx.beginPath();
            ctx.arc(this.x, this.y, range, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = `rgba(46, 196, 182, ${pulse.toFixed(2)})`;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            ctx.strokeStyle = 'rgba(123, 246, 234, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
                const a = rot + (k / 8) * Math.PI * 2;
                ctx.moveTo(this.x + Math.cos(a) * (range * 0.68), this.y + Math.sin(a) * (range * 0.68));
                ctx.lineTo(this.x + Math.cos(a) * (range * 0.98), this.y + Math.sin(a) * (range * 0.98));
            }
            ctx.stroke();

            // 4 团反向旋转翡翠冥火球
            for (let k = 0; k < 4; k++) {
                const a = -rot * 1.5 + (k / 4) * Math.PI * 2;
                const fx = this.x + Math.cos(a) * (range * 0.86);
                const fy = this.y + Math.sin(a) * (range * 0.86);
                ctx.fillStyle = HADES.INK;
                ctx.beginPath();
                ctx.arc(fx, fy, 7, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = HADES.JADE_BRIGHT;
                ctx.beginPath();
                ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        const avatarKey = this.meta?.aspect?.avatar || 'nailong';
        const isNailong = (this.meta?.aspect?.id || 'zagreus') === 'zagreus';
        if (!drawAvatar3D(ctx, avatarKey, this.x, this.y, 52, {
            borderColor: this.aspectColor || HADES.GOLD_BRIGHT,
            facingRight: this.facingRight,
            moveAngle: this.moveAngle,
            isMoving: this.isMoving,
            phase: this.movePhase,
            showAimArrow: isNailong
        })) {
            const sprite = getHeroSprite(this.facingRight);
            blitRegion(ctx, sprite, this.x - sprite.width / 2, this.y - sprite.height / 2);
        }

        // 角色脚下紧凑血条（一眼锁定自身位置与血量，下移避开 3D 底座厚度）
        const bw = 50;
        const bh = 6;
        const barY = this.y + 39;
        const pct = Math.max(0, Math.min(1, this.hp / Math.max(1, this.maxHp)));
        ctx.fillStyle = HADES.INK;
        ctx.fillRect(this.x - bw / 2 - 1, barY - 1, bw + 2, bh + 2);
        ctx.fillStyle = pct > 0.35 ? HADES.CRIMSON_BRIGHT : '#ff9f1c';
        ctx.fillRect(this.x - bw / 2, barY, bw * pct, bh);
        // 死里逃生免死菱形符印
        for (let d = 0; d < (this.deathDefiance || 0); d++) {
            const dx = this.x - bw / 2 + 6 + d * 12;
            const dy = barY + 13;
            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.moveTo(dx, dy - 5);
            ctx.lineTo(dx + 5, dy);
            ctx.lineTo(dx, dy + 5);
            ctx.lineTo(dx - 5, dy);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = HADES.GOLD_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(dx, dy - 3.5);
            ctx.lineTo(dx + 3.5, dy);
            ctx.lineTo(dx, dy + 3.5);
            ctx.lineTo(dx - 3.5, dy);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }
}

export class Enemy {
    constructor(x, y, type, hpMult, dmgMult, opts = null) {
        this.x = x;
        this.y = y;
        this.type = type;
        this.isElite = !!(opts && opts.elite && !type.boss);
        this.size = this.isElite ? Math.round(type.size * 1.35) : type.size;
        this.maxHp = type.hp * hpMult * (this.isElite ? 2.8 : 1);
        this.hp = this.maxHp;
        this.speed = type.speed * (this.isElite ? 1.08 : 1);
        this.damage = type.damage * dmgMult * (this.isElite ? 1.25 : 1);
        this.expValue = type.exp * (this.isElite ? 3 : 1);
        this.color = type.color;
        this.id = type.id;
        this.boss = !!type.boss;
        this.flashTimer = 0;
        this.ability = type.ability;
        this.abilityTimer = 3.2;

        this.archetype = type.archetype || 'chaser';
        this.ranged = !!type.ranged;
        this.splitter = !!type.splitter;
        this.dasher = !!type.dasher;
        this.shielded = !!type.shielded;
        this.bomber = !!type.bomber;
        this.illusionist = !!type.illusionist;

        this.fireTimer = type.fireCooldown ? type.fireCooldown * (0.5 + Math.random() * 0.5) : 0;
        this.dashTimer = type.dashInterval ? type.dashInterval * (0.3 + Math.random() * 0.7) : 0;
        this.dashActive = 0;
        this.dashAngle = 0;
        this.shieldHp = type.shieldHp ? type.shieldHp * hpMult : 0;
        this.fuseTimer = 0;
        this.fuseArmed = false;
        this.cloneTimer = type.cloneCooldown ? type.cloneCooldown * (0.6 + Math.random() * 0.8) : 0;
        this.slowTimer = 0;
        this.slowPct = 0;
        this._slowVuln = 0;
        this.isClone = false;
        this.kx = 0;
        this.ky = 0;
    }

    applyKnockback(fromX, fromY, force = 95) {
        if (this.boss) force *= 0.14;
        else if (this.isElite) force *= 0.42;
        const dx = this.x - fromX;
        const dy = this.y - fromY;
        const d = Math.hypot(dx, dy) || 1;
        this.kx = (dx / d) * force;
        this.ky = (dy / d) * force;
    }

    update(dt, game) {
        const dx = game.player.x - this.x;
        const dy = game.player.y - this.y;
        const d = Math.hypot(dx, dy);
        let vx = 0;
        let vy = 0;
        const tx = d > 0.01 ? dx / d : 0;
        const ty = d > 0.01 ? dy / d : 0;

        if (this.slowTimer > 0) this.slowTimer -= dt;
        this._slowVuln = game.player?.resonance?.slowVulnBonus || 0;
        const slowMult = this.slowTimer > 0 ? 1 - (this.slowPct || 0) : 1;

        if (Math.abs(this.kx) > 0.5 || Math.abs(this.ky) > 0.5) {
            this.x += this.kx * dt;
            this.y += this.ky * dt;
            const damp = Math.pow(0.015, dt);
            this.kx *= damp;
            this.ky *= damp;
        }

        if (this.bomber) {
            const fuseRange = this.type.fuseRange || 80;
            if (d < fuseRange) this.fuseArmed = true;
            if (this.fuseArmed) {
                this.fuseTimer += dt;
                if (this.fuseTimer >= (this.type.fuseTime || 1.4)) {
                    const br = this.type.blastRadius || 115;
                    const bd = (this.type.blastDamage || 32) * (game.enemyDmgMult || 1);
                    const pd = Math.hypot(game.player.x - this.x, game.player.y - this.y);
                    if (pd < br && !game.player.invincible) {
                        game.player.takeDamage(bd, game);
                        game.createFloatingText(Math.round(bd), game.player.x, game.player.y - 28, HADES.CRIMSON_BRIGHT);
                    }
                    game.createParticles(this.x, this.y, '#ff6b35', 18);
                    game.effects.pulses.emit(this.x, this.y, '255,107,53', br);
                    game.shake?.(0.25);
                    game.audio?.explosion?.();
                    this.hp = 0;
                    return;
                }
            }
            this.x += tx * this.speed * slowMult * dt;
            this.y += ty * this.speed * slowMult * dt;
            if (this.flashTimer > 0) this.flashTimer -= dt;
            return;
        }

        if (this.illusionist && !this.isClone) {
            this.cloneTimer -= dt;
            if (this.cloneTimer <= 0 && game.enemies.length < CONFIG.MAX_ENEMIES) {
                this.cloneTimer = this.type.cloneCooldown || 5.5;
                const n = this.type.cloneCount || 2;
                for (let i = 0; i < n; i++) {
                    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
                    const clone = new Enemy(
                        this.x + Math.cos(a) * 24,
                        this.y + Math.sin(a) * 24,
                        this.type,
                        this.maxHp / Math.max(1, this.type.hp),
                        (game.enemyDmgMult || 1) * 0.6
                    );
                    clone.isClone = true;
                    clone.hp = Math.max(8, this.type.hp * 0.4);
                    clone.maxHp = clone.hp;
                    game.enemies.push(clone);
                }
                game.createParticles(this.x, this.y, HADES.PURPLE, 10);
            }
        }

        if (this.ranged && this.type.keepDistance) {
            const keep = this.type.keepDistance;
            const dir = d > keep + 30 ? 1 : d < keep - 30 ? -1 : 0;
            vx = tx * this.speed * dir * slowMult;
            vy = ty * this.speed * dir * slowMult;
            this.fireTimer -= dt;
            if (this.fireTimer <= 0 && d < this.type.firingRange) {
                const ang = Math.atan2(dy, dx);
                game.enemyProjectiles.push(
                    new EnemyProjectile(
                        this.x,
                        this.y,
                        ang,
                        this.type.projectileSpeed || 215,
                        this.type.projectileDamage * (game.enemyDmgMult || 1)
                    )
                );
                this.fireTimer = this.type.fireCooldown || 2.2;
            }
        } else if (this.dasher) {
            this.dashTimer -= dt;
            if (this.dashActive > 0) {
                this.dashActive -= dt;
                vx = Math.cos(this.dashAngle) * (this.type.dashSpeed || 310) * slowMult;
                vy = Math.sin(this.dashAngle) * (this.type.dashSpeed || 310) * slowMult;
            } else if (this.dashTimer <= 0) {
                this.dashAngle = Math.atan2(dy, dx);
                this.dashActive = this.type.dashDuration || 0.55;
                this.dashTimer = this.type.dashInterval || 3.5;
            } else {
                vx = tx * this.speed * slowMult;
                vy = ty * this.speed * slowMult;
            }
        } else {
            vx = tx * this.speed * slowMult;
            vy = ty * this.speed * slowMult;
        }

        this.x += vx * dt;
        this.y += vy * dt;

        if (this.flashTimer > 0) this.flashTimer -= dt;

        if (this.boss) {
            this.abilityTimer -= dt;
            if (this.abilityTimer <= 0) {
                this.abilityTimer = this.ability === 'summon' ? 5.8 : 4.4;
                game.onBossAbility?.(this);
            }
        }
    }

    takeDamage(damage, fromX, fromY) {
        let dmg = damage;
        if (this.slowTimer > 0 && this._slowVuln > 0) {
            dmg *= 1 + this._slowVuln;
        }
        if (this.shielded && this.shieldHp > 0) {
            const reduction = this.type.damageReduction ?? 0.5;
            dmg = damage * (1 - reduction);
            this.shieldHp -= damage * reduction;
            if (this.shieldHp <= 0) {
                this.shieldHp = 0;
                this.shielded = false;
            }
        }
        this.hp -= dmg;
        this.flashTimer = 0.085;
        if (Number.isFinite(fromX) && Number.isFinite(fromY)) {
            this.applyKnockback(fromX, fromY, 52);
        }
    }

    render(ctx) {
        if (this.isElite) {
            ctx.save();
            ctx.strokeStyle = HADES.PURPLE;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size + 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
        const blink = this.bomber && this.fuseArmed && Math.floor(performance.now() / 110) % 2 === 0;
        const mode = (this.flashTimer > 0 || blink) ? 'flash' : (this.slowTimer > 0 ? 'slow' : 'normal');
        const sprite = getEnemyComicSprite(this.type, mode);
        blitRegion(ctx, sprite, this.x - sprite.width / 2, this.y - sprite.height / 2);

        if (this.isElite) {
            // 头顶重影三尖紫金皇冠
            const cy = this.y - this.size - 16;
            ctx.save();
            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.moveTo(this.x - 13, cy + 7);
            ctx.lineTo(this.x - 11, cy - 6);
            ctx.lineTo(this.x - 4, cy + 1);
            ctx.lineTo(this.x, cy - 9);
            ctx.lineTo(this.x + 4, cy + 1);
            ctx.lineTo(this.x + 11, cy - 6);
            ctx.lineTo(this.x + 13, cy + 7);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = HADES.GOLD_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(this.x - 10, cy + 5);
            ctx.lineTo(this.x - 9, cy - 3);
            ctx.lineTo(this.x - 3, cy + 2);
            ctx.lineTo(this.x, cy - 6);
            ctx.lineTo(this.x + 3, cy + 2);
            ctx.lineTo(this.x + 9, cy - 3);
            ctx.lineTo(this.x + 10, cy + 5);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }

        if (this.shielded && this.shieldHp > 0) {
            ctx.strokeStyle = HADES.GOLD_BRIGHT;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size + 5, 0, Math.PI * 2);
            ctx.stroke();
        }

        const pct = Math.max(0, this.hp / Math.max(1, this.maxHp));
        if (this.boss || pct < 0.995) {
            const w = this.boss ? 92 : 32;
            const h = this.boss ? 7 : 4;
            const by = this.y - this.size - (this.boss ? 18 : 11);
            ctx.fillStyle = HADES.INK;
            ctx.fillRect(this.x - w / 2 - 1, by - 1, w + 2, h + 2);
            ctx.fillStyle = this.boss ? HADES.CRIMSON_BRIGHT : (pct > 0.45 ? HADES.JADE : HADES.GOLD);
            ctx.fillRect(this.x - w / 2, by, w * pct, h);
        }
    }
}

export class EnemyProjectile {
    constructor(x, y, angle, speed, damage) {
        this.x = x;
        this.y = y;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.damage = damage;
        this.life = 3;
        this.size = 7;
        this.shouldRemove = false;
        this.trail = [];
    }

    update(dt, game) {
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 5) this.trail.shift();
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= dt;
        if (this.life <= 0) {
            this.shouldRemove = true;
            return;
        }
        const p = game.player;
        if (Math.hypot(this.x - p.x, this.y - p.y) < p.size + this.size) {
            if (!p.invincible) {
                p.takeDamage(this.damage, game);
                game.createFloatingText(Math.round(this.damage), p.x, p.y - 30, HADES.CRIMSON_BRIGHT);
            }
            this.shouldRemove = true;
        }
    }

    render(ctx) {
        if (this.trail.length > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            for (let i = 1; i < this.trail.length; i++) {
                const a = (i / this.trail.length) * 0.55;
                ctx.globalAlpha = a;
                ctx.strokeStyle = HADES.PURPLE;
                ctx.lineWidth = (i / this.trail.length) * 8;
                ctx.beginPath();
                ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
                ctx.lineTo(this.trail[i].x, this.trail[i].y);
                ctx.stroke();
            }
            ctx.restore();
        }
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size + 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = HADES.PURPLE;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(this.x - 2, this.y - 2, 4, 4);
    }
}

export class Projectile {
    constructor(x, y, angle, def, damage, level, player, evolved = false) {
        this.x = x;
        this.y = y;
        this.startX = x;
        this.startY = y;
        this.angle = angle;
        this.def = def;
        this.damage = damage;
        this.level = level;
        this.evolved = !!evolved;
        this.size = 10;
        const spdMult = (def.id === 'knife' || def.id === 'magic_wand') ? (player?.resonance?.projSpeedMult || 1) : 1;
        this.speed = (def.speed || 360) * spdMult;
        this.piercing = !!def.piercing || (def.id === 'magic_wand' && this.evolved);
        this.maxHits = def.id === 'knife' && !this.evolved
            ? 1 + Math.floor(level / 2)
            : (def.id === 'magic_wand' && this.evolved ? 4 : (this.piercing ? 99 : 1));
        this.homing = !!def.homing;
        this.boomerang = !!def.boomerang;
        this.vx = Math.cos(angle) * this.speed;
        this.vy = Math.sin(angle) * this.speed;
        this.life = 3.6;
        this.hitEnemies = new Set();
        this.shouldRemove = false;
        this.travelDist = 0;
        this.maxDist = (def.baseRange || 320) * (player ? player.getAreaMult() : 1);
        this.id = def.id;
        this.spin = 0;
        this.trail = [];
        this._trailTick = 0;
        this._sparkTick = 0;
        this._wavePhase = Math.random() * Math.PI * 2;
    }

    update(dt, game) {
        this._trailTick += dt;
        if (this._trailTick >= 0.014) {
            this._trailTick = 0;
            this.trail.push({ x: this.x, y: this.y });
            if (this.trail.length > 10) this.trail.shift();
        }
        if (this.homing && this.hitEnemies.size === 0) {
            const target = game.spatial.findNearestEnemy(this.x, this.y, 900);
            if (target) {
                const ta = Math.atan2(target.y - this.y, target.x - this.x);
                let diff = ta - this.angle;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                this.angle += diff * Math.min(1, 6.8 * dt);
                const sway = Math.sin(this.travelDist * 0.032 + this._wavePhase) * 0.14;
                this.vx = Math.cos(this.angle + sway) * this.speed;
                this.vy = Math.sin(this.angle + sway) * this.speed;
            }
        }

        if (this.boomerang) {
            this.spin += dt * 18;
            this._sparkTick += dt;
            if (this._sparkTick >= 0.05) {
                this._sparkTick = 0;
                game.createParticles(this.x, this.y, HADES.CRIMSON_BRIGHT, 1);
            }
            const d = Math.hypot(this.x - this.startX, this.y - this.startY);
            if (d > this.maxDist * 0.5) {
                const ra = Math.atan2(game.player.y - this.y, game.player.x - this.x);
                this.vx = Math.cos(ra) * this.speed;
                this.vy = Math.sin(ra) * this.speed;
            }
        }

        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.travelDist += Math.hypot(this.vx, this.vy) * dt;
        this.life -= dt;

        if (this.travelDist > this.maxDist || this.life <= 0) {
            this.shouldRemove = true;
        }
        if (this.boomerang && this.travelDist > 64 && Math.hypot(this.x - game.player.x, this.y - game.player.y) < 26) {
            this.shouldRemove = true;
        }
    }

    render(ctx) {
        // 弹道美漫彗星流光拖尾
        if (this.trail.length > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            const trailColor = this.id === 'knife'
                ? HADES.CRIMSON_BRIGHT
                : this.id === 'boomerang'
                ? HADES.GOLD_BRIGHT
                : '#ff4d8d';
            for (let i = 1; i < this.trail.length; i++) {
                const frac = i / this.trail.length;
                ctx.globalAlpha = frac * 0.78;
                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = frac * (this.id === 'knife' ? 12 : 16);
                ctx.beginPath();
                ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
                ctx.lineTo(this.trail[i].x, this.trail[i].y);
                ctx.stroke();

                ctx.strokeStyle = trailColor;
                ctx.lineWidth = frac * (this.id === 'knife' ? 7 : 10.5);
                ctx.stroke();

                if (frac > 0.45) {
                    ctx.strokeStyle = HADES.IVORY;
                    ctx.lineWidth = frac * 3;
                    ctx.stroke();
                }
            }
            ctx.restore();
        }

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.boomerang ? this.spin : this.angle);
        if (this.id === 'knife') {
            // 猪猪侠专属红金战翼飞镖（加宽双翼 + 赤金十字星核）
            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.moveTo(24, 0);
            ctx.lineTo(-6, -12);
            ctx.lineTo(-16, 0);
            ctx.lineTo(-6, 12);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = HADES.CRIMSON_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(20, 0);
            ctx.lineTo(-4, -9);
            ctx.lineTo(-12, 0);
            ctx.lineTo(-4, 9);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = HADES.GOLD_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(15, 0);
            ctx.lineTo(-2, -4.5);
            ctx.lineTo(-6, 0);
            ctx.lineTo(-2, 4.5);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = HADES.IVORY;
            ctx.fillRect(0, -1.4, 12, 2.8);
            ctx.fillRect(4, -5, 2.4, 10);
        } else if (this.id === 'boomerang') {
            // 四叶冥月回旋战轮
            for (let b = 0; b < 2; b++) {
                ctx.rotate(Math.PI);
                ctx.strokeStyle = HADES.INK;
                ctx.lineWidth = 10;
                ctx.beginPath();
                ctx.arc(0, 0, 16, -1.15, 1.15);
                ctx.stroke();
                ctx.strokeStyle = HADES.CRIMSON_BRIGHT;
                ctx.lineWidth = 5.5;
                ctx.stroke();
                ctx.strokeStyle = HADES.GOLD_BRIGHT;
                ctx.lineWidth = 2.2;
                ctx.stroke();
            }
            ctx.fillStyle = HADES.GOLD_BRIGHT;
            ctx.beginPath();
            ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
            ctx.fill();
        } else {
            // 猪猪侠流赤金星芒能量弹（外环红晕 + 黄金星核）
            ctx.fillStyle = 'rgba(255, 77, 109, 0.32)';
            ctx.beginPath();
            ctx.arc(0, 0, 17, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ff4d6d';
            ctx.beginPath();
            ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = HADES.GOLD_BRIGHT;
            ctx.beginPath();
            ctx.moveTo(0, -6.5);
            ctx.lineTo(6.5, 0);
            ctx.lineTo(0, 6.5);
            ctx.lineTo(-6.5, 0);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = HADES.IVORY;
            ctx.fillRect(-1.8, -1.8, 3.6, 3.6);
        }
        ctx.restore();
    }
}

export class OrbitShard {
    constructor(weapon, index, total, radius, damage) {
        this.weapon = weapon;
        this.index = index;
        this.total = total;
        this.radius = radius;
        this.damage = damage;
        this.angle = (index / total) * Math.PI * 2;
        this.spin = Math.random() * Math.PI * 2;
        this.hitTimers = new Map();
        this.x = 0;
        this.y = 0;
        this.trail = [];
    }

    update(dt, player, game) {
        const angSpd = 3.55 + ((this.weapon?.level || 1) - 1) * 0.42 + (this.weapon?.isEvolved?.() ? 0.9 : 0);
        this.angle += dt * angSpd;
        this.spin += dt * (angSpd * 2.4);
        this.x = player.x + Math.cos(this.angle) * this.radius;
        this.y = player.y + Math.sin(this.angle) * this.radius;
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 13) this.trail.shift();
        for (const [enemy, t] of this.hitTimers) {
            const nt = t - dt;
            if (nt <= 0) this.hitTimers.delete(enemy);
            else this.hitTimers.set(enemy, nt);
        }
        const SHARD_HIT = 16;
        const canCrit = !!player.resonance?.fortressCanCrit;
        for (const e of game.spatial.queryRect(this.x, this.y, SHARD_HIT + 68)) {
            if (this.hitTimers.has(e)) continue;
            if (Math.hypot(e.x - this.x, e.y - this.y) < (e.size || 14) + SHARD_HIT) {
                let dmg = this.damage;
                const crit = canCrit && Math.random() < player.getCritChance();
                if (crit) dmg *= player.getCritMultiplier();
                e.takeDamage(dmg, player.x, player.y);
                e.applyKnockback?.(this.x, this.y, 175);
                this.hitTimers.set(e, 0.34);
                game.createFloatingText(crit ? `${Math.round(dmg)}!` : Math.round(dmg), e.x, e.y - 18, '#ff9f1c', { crit });
                game.effects.hit(e.x, e.y, '#ff8c42', true);
            }
        }
    }

    render(ctx) {
        // 橙金高速旋转拖尾
        if (this.trail.length > 1) {
            ctx.save();
            ctx.lineCap = 'round';
            for (let i = 1; i < this.trail.length; i++) {
                const frac = i / this.trail.length;
                ctx.globalAlpha = frac * 0.62;
                ctx.strokeStyle = i > this.trail.length - 4 ? '#ffd166' : '#ff7b29';
                ctx.lineWidth = frac * 12;
                ctx.beginPath();
                ctx.moveTo(this.trail[i - 1].x, this.trail[i - 1].y);
                ctx.lineTo(this.trail[i].x, this.trail[i].y);
                ctx.stroke();
            }
            ctx.restore();
        }
        // 3D 自转篮球（黑粗描边 + 橙皮主球体 + 底部暗影 + 经典黑缝线 + 球面高光）
        const r = this.weapon?.isEvolved?.() ? 17 : 15;
        ctx.save();
        ctx.translate(this.x, this.y);
        // 地面微影
        ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.beginPath();
        ctx.ellipse(2, r * 0.72, r * 0.72, r * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.rotate(this.spin);
        // 球体底影与橙色主色
        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e86a17';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        // 亮橙受光区（模拟 3D 球面）
        ctx.fillStyle = '#ff9838';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.18, r * 0.74, 0, Math.PI * 2);
        ctx.fill();

        // 经典篮球黑色十字与双侧弧线缝线
        ctx.strokeStyle = '#1d1215';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(-r + 1, 0);
        ctx.lineTo(r - 1, 0);
        ctx.moveTo(0, -r + 1);
        ctx.lineTo(0, r - 1);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(-r * 0.92, 0, r * 0.78, -0.92, 0.92);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(r * 0.92, 0, r * 0.78, Math.PI - 0.92, Math.PI + 0.92);
        ctx.stroke();

        // 左上角高光反光点（逆旋转保持光源方向统一）
        ctx.rotate(-this.spin);
        ctx.fillStyle = 'rgba(255, 245, 210, 0.55)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.28, r * 0.15, -0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

export class Mine {
    constructor(x, y, radius, damage, fuse) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.damage = damage;
        this.fuse = fuse;
        this.maxFuse = fuse;
        this.shouldRemove = false;
    }

    update(dt, game) {
        this.fuse -= dt;
        if (this.fuse <= 0) {
            const canCrit = !!game.player?.resonance?.fortressCanCrit;
            for (const enemy of game.spatial.queryRect(this.x, this.y, this.radius)) {
                if (Math.hypot(enemy.x - this.x, enemy.y - this.y) < this.radius) {
                    let dmg = this.damage;
                    const crit = canCrit && Math.random() < game.player.getCritChance();
                    if (crit) dmg *= game.player.getCritMultiplier();
                    enemy.takeDamage(dmg, this.x, this.y);
                    game.createFloatingText(crit ? `${Math.round(dmg)}!` : Math.round(dmg), enemy.x, enemy.y - 20, crit ? HADES.GOLD_BRIGHT : '#ff9f1c', { crit });
                }
            }
            game.createParticles(this.x, this.y, HADES.CRIMSON_BRIGHT, 16);
            game.createParticles(this.x, this.y, HADES.GOLD_BRIGHT, 10);
            game.effects.weapons.addPillar(this.x, this.y, 54, 300, HADES.CRIMSON_BRIGHT);
            game.effects.ground.emit(this.x, this.y, this.radius * 0.9, HADES.CRIMSON_BRIGHT, 'fire', 0.8);
            game.effects.pulses.emit(this.x, this.y, '230,57,70', this.radius);
            game.effects.pulses.emit(this.x, this.y, '244,196,78', this.radius * 0.68);
            game.effects.weapons.addSlash(this.x, this.y, this.radius * 0.78, 0, Math.PI * 2, HADES.CRIMSON_BRIGHT, true);
            game.shake(0.24);
            game.audio?.explosion?.();
            this.shouldRemove = true;
        }
    }

    render(ctx) {
        const armed = this.fuse < this.maxFuse * 0.5;
        const rot = performance.now() * 0.0022;
        const r = this.radius * (1 - (this.fuse / this.maxFuse) * 0.25);
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.fillStyle = armed ? 'rgba(230, 57, 70, 0.14)' : 'rgba(230, 57, 70, 0.06)';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = armed ? HADES.CRIMSON_BRIGHT : 'rgba(230, 57, 70, 0.5)';
        ctx.lineWidth = armed ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();

        // 旋转双菱形熔岩符印
        ctx.rotate(rot);
        ctx.strokeStyle = HADES.GOLD_BRIGHT;
        ctx.lineWidth = 2;
        const dr = 18;
        ctx.beginPath();
        ctx.moveTo(0, -dr);
        ctx.lineTo(dr, 0);
        ctx.lineTo(0, dr);
        ctx.lineTo(-dr, 0);
        ctx.closePath();
        ctx.stroke();

        ctx.fillStyle = HADES.INK;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = armed ? HADES.GOLD_BRIGHT : HADES.CRIMSON;
        ctx.beginPath();
        ctx.arc(0, 0, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

export class ExpOrb {
    constructor(x, y, value) {
        this.x = x;
        this.y = y;
        this.value = value;
        this.large = value >= 25;
        this.shouldRemove = false;
        this.magnetSpeed = 0;
        this.life = CONFIG.EXP_ORB_LIFETIME;
    }

    update(dt, game) {
        this.life -= dt;
        if (this.life <= 0) {
            this.shouldRemove = true;
            return;
        }
        const p = game.player;
        const dx = p.x - this.x;
        const dy = p.y - this.y;
        const d = Math.hypot(dx, dy);
        const mag = p.getMagnetRange();

        if (d < CONFIG.PICKUP_DISTANCE) {
            p.gainExp(this.value, game);
            game.audio.pickup();
            if (game.run) game.run.orbsCollected = (game.run.orbsCollected || 0) + 1;
            this.shouldRemove = true;
            return;
        }
        if (d < mag) {
            this.magnetSpeed = Math.min(this.magnetSpeed + 680 * dt, 620);
            this.x += (dx / Math.max(1, d)) * this.magnetSpeed * dt;
            this.y += (dy / Math.max(1, d)) * this.magnetSpeed * dt;
        }
    }

    render(ctx) {
        const sprite = getOrbSprite(this.large);
        if (this.life < 2) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, this.life / 2);
            blitRegion(ctx, sprite, this.x - sprite.width / 2, this.y - sprite.height / 2);
            ctx.restore();
        } else {
            blitRegion(ctx, sprite, this.x - sprite.width / 2, this.y - sprite.height / 2);
        }
    }
}

export class Particle {
    constructor(x, y, color, opts = {}) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = opts.size ?? Math.random() * 5.5 + 3.8;
        this.life = opts.life ?? 1;
        this.decay = opts.decay ?? Math.random() * 1.5 + 1.1;
        const a = opts.angle ?? Math.random() * Math.PI * 2;
        const s = opts.speed ?? Math.random() * 210 + 70;
        this.vx = Math.cos(a) * s;
        this.vy = Math.sin(a) * s;
        this.friction = opts.friction ?? 0.2;
        this.diamond = Math.random() < 0.6;
    }

    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vx *= Math.pow(this.friction, dt);
        this.vy *= Math.pow(this.friction, dt);
        this.life -= this.decay * dt;
        this.size *= Math.pow(0.38, dt);
    }

    render(ctx) {
        if (this.life <= 0) return;
        const r = this.size * 0.65;
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life);
        if (this.diamond) {
            ctx.fillStyle = HADES.INK;
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - r - 1.5);
            ctx.lineTo(this.x + r + 1.5, this.y);
            ctx.lineTo(this.x, this.y + r + 1.5);
            ctx.lineTo(this.x - r - 1.5, this.y);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = this.color;
            ctx.beginPath();
            ctx.moveTo(this.x, this.y - r);
            ctx.lineTo(this.x + r, this.y);
            ctx.lineTo(this.x, this.y + r);
            ctx.lineTo(this.x - r, this.y);
            ctx.closePath();
            ctx.fill();
        } else {
            ctx.fillStyle = HADES.INK;
            ctx.fillRect(this.x - r - 1, this.y - r - 1, r * 2 + 2, r * 2 + 2);
            ctx.fillStyle = this.color;
            ctx.fillRect(this.x - r, this.y - r, r * 2, r * 2);
        }
        ctx.restore();
    }
}

export class FloatingText {
    constructor(text, x, y, color, opts = {}) {
        this.text = text;
        this.x = x;
        this.y = y;
        this.color = color;
        this.life = opts.life ?? 0.9;
        this.vy = opts.vy ?? -68;
        this.size = opts.size ?? 20;
        this.weight = opts.weight ?? 'bold';
        this.crit = !!opts.crit;
    }

    update(dt) {
        this.y += this.vy * dt;
        this.life -= 1.3 * dt;
    }

    render(ctx, fontFamily = 'sans-serif') {
        if (this.life <= 0) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, this.life * 1.3));
        const sz = Math.round(this.crit ? this.size * 1.45 : this.size);
        ctx.font = `${this.weight} ${sz}px ${fontFamily}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = HADES.INK;
        ctx.fillText(String(this.text), this.x + 2, this.y + 2);
        ctx.fillStyle = this.color;
        ctx.fillText(String(this.text), this.x, this.y);
        ctx.restore();
    }
}

export function findEnemyDef(id) {
    for (const def of Object.values(ENEMIES)) {
        if (def.id === id) return def;
    }
    return null;
}

export function registerWeaponClass(_cls) {}
