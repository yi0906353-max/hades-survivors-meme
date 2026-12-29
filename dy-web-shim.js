// 独立网页版宿主适配层：将抖音小站 dy 契约映射为标准浏览器 API（手机全屏 / PC 居中舞台通用）
(function () {
    const STORAGE_KEY = 'hades_survivors_meme_v2_archive';
    let currentScene = 'feed';
    let userActivated = false;
    const lifecycleListeners = new Set();
    const safeAreaListeners = new Set();

    function markUserActivated() { userActivated = true; }
    window.addEventListener('pointerdown', markUserActivated, { passive: true, once: true });
    window.addEventListener('keydown', markUserActivated, { passive: true, once: true });

    function buildSafeSnapshot() {
        const w = Math.max(1, window.innerWidth || 390);
        const h = Math.max(1, window.innerHeight || 844);
        const padX = Math.max(8, Math.round(w * 0.02));
        const padTop = Math.max(10, Math.round(h * 0.015));
        const padBottom = Math.max(12, Math.round(h * 0.02));
        return {
            safeArea: {
                left: padX,
                top: padTop,
                right: Math.max(padX + 100, w - padX),
                bottom: Math.max(padTop + 200, h - padBottom)
            },
            avoidAreas: []
        };
    }

    function emitLifecycle(type, visible) {
        const state = { type, visible, scene: currentScene };
        for (const cb of lifecycleListeners) {
            try { cb(state); } catch (err) { console.warn('[web-shim] lifecycle error', err); }
        }
    }

    function emitSafeArea() {
        const snap = buildSafeSnapshot();
        for (const cb of safeAreaListeners) {
            try { cb(snap); } catch (err) { console.warn('[web-shim] safeArea error', err); }
        }
    }

    window.addEventListener('resize', emitSafeArea);
    document.addEventListener('visibilitychange', function () {
        const vis = document.visibilityState !== 'hidden';
        emitLifecycle(vis ? 'show' : 'hide', vis);
    });

    window.dy = {
        deferFeedReady() {
            return function markFeedReady() {};
        },
        async enterDetail() {
            if (currentScene !== 'detail') {
                currentScene = 'detail';
                emitLifecycle('sceneChange', document.visibilityState !== 'hidden');
            }
            return true;
        },
        refreshSafeArea() {
            return buildSafeSnapshot();
        },
        watchSafeArea(cb) {
            if (typeof cb === 'function') {
                safeAreaListeners.add(cb);
                cb(buildSafeSnapshot());
            }
            return {
                supportsChanges: true,
                unsubscribe() { safeAreaListeners.delete(cb); }
            };
        },
        onLifecycleChange(cb) {
            if (typeof cb === 'function') {
                lifecycleListeners.add(cb);
                setTimeout(function () {
                    const params = new URLSearchParams(window.location.search);
                    if (params.get('scene') === 'detail') currentScene = 'detail';
                    emitLifecycle('show', document.visibilityState !== 'hidden');
                }, 0);
            }
            return {
                unsubscribe() { lifecycleListeners.delete(cb); }
            };
        },
        loadFont() {
            return null;
        },
        setPreferredFramesPerSecond() {},
        vibrateShort() {
            if (!userActivated) return;
            try {
                if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                    navigator.vibrate(16);
                }
            } catch {}
        },
        async loadArchive() {
            try {
                const raw = window.localStorage.getItem(STORAGE_KEY);
                if (raw) return { ok: true, exist: true, archive: raw };
                return { ok: true, exist: false, archive: '' };
            } catch (err) {
                return { ok: false, exist: false, message: String(err) };
            }
        },
        async saveArchive(text) {
            try {
                window.localStorage.setItem(STORAGE_KEY, String(text));
                return { ok: true };
            } catch (err) {
                return { ok: false, message: String(err) };
            }
        }
    };
})();
