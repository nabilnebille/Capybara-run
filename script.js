(() => {
    'use strict';

    /* =====================================================
       CAPYBARA RUN - DARK COZY PIXEL EDITION (RESPONSIVE MOBILE & DESKTOP)
       - Resolusi kanvas dinamis mengikuti rasio layar (piksel 1:1 anti gepeng)
       - Mendukung HP portrait, HP landscape, dan layar penuh desktop
       - 3 nyawa, lompat ganda (2x) + salto, pickup nyawa
       - Sprite piksel Capybara + Jeruk Yuzu (6 frame lari + pose udara)
       - 4 Zona malam hangat dengan paralaks, lentera & kunang-kunang
       - Musik latar & SFX lo-fi chiptune bawaan (Web Audio API)
       ===================================================== */

    // ---------- Pengaturan ----------
    const CFG = {
        ground: 58,          // tinggi tanah dari bawah layar (px)
        capyW: 96,
        capyH: 76,
        capyX: 90,
        gravity: 2700,       // px/s^2
        jumpV: 1020,         // lompat pertama (px/s)
        jump2V: 960,         // lompat kedua (di udara)
        maxJumps: 2,
        maxLives: 3,
        invulnTime: 1.7,     // detik kebal setelah kena bom
        jumpCut: 0.55,
        baseSpeed: 360,
        maxSpeed: 820,
        accel: 7,
        scoreDiv: 6,
        bgEvery: 1500,
        boxW: 44,
        boxH: 48,
        coinScore: 5,
    };

    // Palet 4 Zona Gelap Cozy
    const ZONES = [
        {
            name: 'Zona 1 - Hutan Pegunungan',
            skyTop: '#121024',
            skyBot: '#272042',
            moon: '#fae3b4',
            farHill: '#1c1833',
            midHill: '#161b2e',
            tree: '#101524',
            groundTop: '#3d5245',
            groundBody: '#1f1926',
            lantern: '#ffb85c',
            firefly: '#ffe28a',
        },
        {
            name: 'Zona 2 - Hutan Emas',
            skyTop: '#1d1226',
            skyBot: '#3d2238',
            moon: '#ffd28f',
            farHill: '#2d1a30',
            midHill: '#38202b',
            tree: '#24141d',
            groundTop: '#6e4736',
            groundBody: '#24171d',
            lantern: '#ff9d47',
            firefly: '#ffcf6e',
        },
        {
            name: 'Zona 3 - Hutan Misteri',
            skyTop: '#0e1624',
            skyBot: '#1b2f42',
            moon: '#c9f0ff',
            farHill: '#132336',
            midHill: '#162b38',
            tree: '#0d1b24',
            groundTop: '#2d5459',
            groundBody: '#131d26',
            lantern: '#7be3d6',
            firefly: '#9ef7e8',
        },
        {
            name: 'Zona 4 - Lembah Hijau',
            skyTop: '#101c1e',
            skyBot: '#213835',
            moon: '#f7eab5',
            farHill: '#182b29',
            midHill: '#1d362e',
            tree: '#12241e',
            groundTop: '#4a6b48',
            groundBody: '#1a211c',
            lantern: '#ffc46b',
            firefly: '#d9ff8c',
        },
    ];

    // ---------- Elemen DOM ----------
    const $ = id => document.getElementById(id);
    const board = $('board');
    const canvas = $('game-canvas');
    const ctx = canvas.getContext('2d');
    const scoreEl = $('score');
    const coinEl = $('coin');
    const bestEl = $('best');
    const overStart = $('overlay-start');
    const overPause = $('overlay-pause');
    const gameOverEl = $('game-over');
    const livesEl = $('lives');
    const bannerEl = $('banner');
    const flashEl = $('flash');
    const fsBtn = $('fullscreen-button');

    let logicalW = 800;
    let logicalH = 450;

    function resizeCanvas() {
        const rect = board.getBoundingClientRect();
        const w = Math.max(1, rect.width || window.innerWidth || 800);
        const h = Math.max(1, rect.height || window.innerHeight || 450);
        const ratio = w / h;

        if (ratio >= 1) {
            // Mode Landscape / Desktop
            logicalH = 450;
            logicalW = Math.round(logicalH * ratio);
        } else {
            // Mode Portrait HP: jaga lebar jarak pandang tetap luas & piksel kotak 1:1
            logicalW = 540;
            logicalH = Math.round(logicalW / ratio);
        }

        canvas.width = logicalW;
        canvas.height = logicalH;

        const isPortrait = ratio < 1;
        CFG.ground = isPortrait ? 72 : 58;
        CFG.capyW = isPortrait ? 86 : 96;
        CFG.capyH = isPortrait ? 68 : 76;
        CFG.capyX = isPortrait ? 46 : Math.max(54, Math.min(140, Math.round(logicalW * 0.1)));

        ctx.imageSmoothingEnabled = false;
    }
    window.addEventListener('resize', resizeCanvas);
    resizeCanvas();

    // ---------- Native Browser Fullscreen ----------
    function toggleFullscreen() {
        if (!document.fullscreenElement) {
            const req = board.requestFullscreen || document.documentElement.requestFullscreen;
            if (req) req.call(board).catch(() => {});
        } else {
            document.exitFullscreen().catch(() => {});
        }
    }

    fsBtn.addEventListener('click', e => {
        e.stopPropagation();
        toggleFullscreen();
    });

    document.addEventListener('fullscreenchange', () => {
        const isFs = Boolean(document.fullscreenElement);
        fsBtn.innerHTML = isFs ? '&#x2715;' : '&#x26F6;';
        fsBtn.title = isFs ? 'Keluar Layar Penuh (F)' : 'Layar Penuh (F)';
        resizeCanvas();
    });

    // ---------- Audio Chiptune Lo-Fi Bawaan (Web Audio API) ----------
    let audioCtx = null;
    let muted = false;
    let bgmTimer = null;
    let bgmStep = 0;

    function ensureAudio() {
        if (!audioCtx) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) audioCtx = new AudioContext();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
    }

    function playTone(freq, duration, type = 'triangle', vol = 0.08, slideTo = null, delay = 0) {
        if (muted || !audioCtx) return;
        const now = audioCtx.currentTime + delay;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    }

    const SFX = {
        jump(second) {
            ensureAudio();
            if (second) {
                playTone(360, 0.12, 'square', 0.06, 680, 0);
                playTone(540, 0.14, 'triangle', 0.07, 860, 0.05);
            } else {
                playTone(230, 0.14, 'triangle', 0.09, 510, 0);
            }
        },
        coin() {
            ensureAudio();
            playTone(660, 0.08, 'square', 0.055, null, 0);
            playTone(990, 0.14, 'square', 0.055, null, 0.06);
        },
        heart() {
            ensureAudio();
            playTone(523.25, 0.1, 'triangle', 0.08, null, 0);
            playTone(659.25, 0.1, 'triangle', 0.08, null, 0.08);
            playTone(783.99, 0.18, 'triangle', 0.08, null, 0.16);
        },
        explode() {
            ensureAudio();
            if (muted || !audioCtx) return;
            const dur = 0.35;
            const bufferSize = Math.floor(audioCtx.sampleRate * dur);
            const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.8);
            }
            const noise = audioCtx.createBufferSource();
            noise.buffer = buffer;
            const filter = audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(420, audioCtx.currentTime);
            filter.frequency.exponentialRampToValueAtTime(75, audioCtx.currentTime + dur);
            const gain = audioCtx.createGain();
            gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(audioCtx.destination);
            noise.start();
            playTone(130, 0.28, 'sawtooth', 0.08, 38, 0);
        },
        lose() {
            ensureAudio();
            const notes = [392, 349.23, 329.63, 261.63];
            notes.forEach((n, idx) => playTone(n, 0.22, 'triangle', 0.08, null, idx * 0.18));
        }
    };

    const BGM_NOTES = [
        261.63, 329.63, 392.00, 493.88,
        440.00, 392.00, 329.63, 293.66,
        246.94, 293.66, 392.00, 440.00,
        392.00, 329.63, 293.66, 261.63,
    ];
    const BGM_BASS = [
        130.81, null, 130.81, null,
        110.00, null, 110.00, null,
        98.00, null, 98.00, null,
        110.00, null, 123.47, null,
    ];

    function startBgm() {
        ensureAudio();
        stopBgm();
        bgmTimer = setInterval(() => {
            if (muted || mode !== 'run' || !audioCtx) return;
            const idx = bgmStep % BGM_NOTES.length;
            const lead = BGM_NOTES[idx];
            const bass = BGM_BASS[idx];
            if (lead) playTone(lead, 0.28, 'triangle', 0.032, null, 0);
            if (bass) playTone(bass, 0.36, 'sine', 0.045, null, 0);
            bgmStep++;
        }, 320);
    }

    function stopBgm() {
        if (bgmTimer) {
            clearInterval(bgmTimer);
            bgmTimer = null;
        }
    }

    $('mute-button').addEventListener('click', e => {
        e.stopPropagation();
        toggleMute();
    });

    function toggleMute() {
        muted = !muted;
        $('mute-button').innerHTML = muted ? '&#128263;' : '&#128266;';
    }

    // ---------- Nyawa (HUD) ----------
    const HEART_SVG = '<svg viewBox="0 0 16 16"><path d="M2 3h4v1h1v1h2V4h1V3h4v1h1v5h-1v2h-2v2h-2v2H7v-2H5v-2H3V9H2V4h1z" fill="#e85368"/><path d="M3 4h2v2H3z" fill="#ff9eb0"/></svg>';
    const heartEls = [];
    for (let i = 0; i < CFG.maxLives; i++) {
        const d = document.createElement('div');
        d.className = 'heart';
        d.innerHTML = HEART_SVG;
        livesEl.appendChild(d);
        heartEls.push(d);
    }
    function updateLives(popIndex = -1) {
        heartEls.forEach((el, i) => {
            el.classList.toggle('lost', i >= S.lives);
            el.classList.remove('pop');
            if (i === popIndex) {
                void el.offsetWidth;
                el.classList.add('pop');
            }
        });
    }

    // ---------- Generator Sprite Piksel Capybara ----------
    const capyFrames = [];
    function buildCapybaraSprites() {
        const W = 32, H = 26;
        const legOffsets = [
            { fl: -2, fr: 2, bl: 2, br: -2, bob: 0, scarf: 0 },
            { fl: -1, fr: 1, bl: 1, br: -1, bob: -1, scarf: 1 },
            { fl: 1, fr: -2, bl: -1, br: 2, bob: -1, scarf: 2 },
            { fl: 2, fr: -1, bl: -2, br: 1, bob: 0, scarf: 1 },
            { fl: 0, fr: 0, bl: 0, br: 0, bob: 1, scarf: 0 },
            { fl: -2, fr: 1, bl: 1, br: -1, bob: 0, scarf: -1 },
        ];

        const drawPx = (c, x, y, w, h, color) => {
            c.fillStyle = color;
            c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
        };

        for (let f = 0; f < 6; f++) {
            const off = document.createElement('canvas');
            off.width = W;
            off.height = H;
            const c = off.getContext('2d');
            const m = legOffsets[f];
            const by = 8 + m.bob;

            // Kaki belakang
            drawPx(c, 7 + m.bl, by + 11, 3, 5 - m.bob, '#593822');
            drawPx(c, 20 + m.fr, by + 11, 3, 5 - m.bob, '#593822');

            // Badan utama Capybara
            drawPx(c, 5, by + 3, 19, 9, '#8c5a36');
            drawPx(c, 6, by + 2, 17, 11, '#8c5a36');
            drawPx(c, 7, by + 2, 13, 2, '#a66e46');
            drawPx(c, 7, by + 11, 15, 2, '#6e4427');

            // Kaki depan
            drawPx(c, 8 + m.br, by + 11, 3, 5 - m.bob, '#734729');
            drawPx(c, 19 + m.fl, by + 11, 3, 5 - m.bob, '#734729');
            drawPx(c, 8 + m.br, by + 15 - m.bob, 3, 1, '#3b2416');
            drawPx(c, 19 + m.fl, by + 15 - m.bob, 3, 1, '#3b2416');

            // Kepala Capybara
            drawPx(c, 19, by - 2, 11, 9, '#96613b');
            drawPx(c, 20, by - 3, 9, 10, '#96613b');
            drawPx(c, 26, by, 5, 6, '#7a4c2d');
            drawPx(c, 29, by + 1, 2, 2, '#2e1b10');
            drawPx(c, 27, by + 4, 3, 1, '#2e1b10');
            drawPx(c, 23, by + 1, 3, 1, '#24150c');
            drawPx(c, 22, by + 3, 2, 1, '#d9766c');
            drawPx(c, 19, by - 4, 2, 2, '#593822');

            // Jeruk Yuzu di atas kepala
            drawPx(c, 22, by - 7, 4, 4, '#ffa726');
            drawPx(c, 23, by - 6, 1, 1, '#ffe082');
            drawPx(c, 23, by - 8, 2, 1, '#66bb6a');

            // Syal rajut merah hangat
            drawPx(c, 17, by + 2, 4, 7, '#d94e4e');
            drawPx(c, 18, by + 3, 2, 5, '#f2796b');
            drawPx(c, 12, by + 3 + Math.min(1, m.scarf), 5, 2, '#d94e4e');
            drawPx(c, 9, by + 4 + m.scarf, 4, 2, '#b83b3b');

            capyFrames.push(off);
        }

        // Frame 6: Pose salto meringkuk
        const spinCanvas = document.createElement('canvas');
        spinCanvas.width = W;
        spinCanvas.height = H;
        const sc = spinCanvas.getContext('2d');
        drawPx(sc, 9, 6, 14, 14, '#8c5a36');
        drawPx(sc, 7, 8, 18, 10, '#8c5a36');
        drawPx(sc, 10, 7, 12, 3, '#a66e46');
        drawPx(sc, 10, 12, 12, 3, '#d94e4e');
        drawPx(sc, 14, 3, 4, 3, '#ffa726');
        drawPx(sc, 15, 2, 2, 1, '#66bb6a');
        capyFrames.push(spinCanvas);
    }
    buildCapybaraSprites();

    // ---------- State Permainan ----------
    let mode = 'ready'; // ready | run | paused | over
    let S;
    let best = 0;
    try {
        best = parseInt(localStorage.getItem('capybara-best') || '0', 10) || 0;
    } catch (e) {}
    bestEl.textContent = best;

    let bannerTimer = 0;

    function createAmbientParticles() {
        const stars = [];
        for (let i = 0; i < 90; i++) {
            stars.push({
                x: Math.random() * 2400,
                yRatio: Math.random(),
                size: Math.random() < 0.3 ? 3 : 2,
                phase: Math.random() * Math.PI * 2,
            });
        }
        const fireflies = [];
        for (let i = 0; i < 34; i++) {
            fireflies.push({
                x: Math.random() * 2400,
                hOffset: 16 + Math.random() * 210,
                vx: -12 - Math.random() * 18,
                phase: Math.random() * Math.PI * 2,
            });
        }
        return { stars, fireflies };
    }

    function newState() {
        const amb = createAmbientParticles();
        return {
            time: 0,
            speed: CFG.baseSpeed,
            scroll: 0,
            score: 0,
            shownScore: 0,
            coins: 0,
            lives: CFG.maxLives,
            invuln: 0,
            shake: 0,
            y: 0,
            vy: 0,
            onGround: true,
            holding: false,
            jumpBuffer: 0,
            landT: 0,
            airT: 0,
            jumps: 0,
            spinning: false,
            spin: 0,
            animT: 0,
            dustT: 0,
            boxes: [],
            coinList: [],
            hearts: [],
            particles: [],
            floats: [],
            rings: [],
            stars: amb.stars,
            fireflies: amb.fireflies,
            sinceSpawn: 0,
            nextGap: 680,
            zone: 0,
            prevZone: 0,
            zoneBlend: 1,
            overAt: 0,
            deadFrame: 0,
        };
    }

    function resetGame() {
        S = newState();
        scoreEl.textContent = 0;
        coinEl.textContent = 0;
        gameOverEl.style.display = 'none';
        bannerEl.classList.remove('on');
        updateLives();
        render();
    }

    // ---------- Efek Visual ----------
    function floatText(text, x, bottom, color = '#ffe066') {
        S.floats.push({
            text,
            x,
            y: logicalH - bottom,
            vy: -48,
            life: 0,
            max: 0.75,
            color,
        });
    }

    function jumpRing() {
        S.rings.push({
            x: CFG.capyX + CFG.capyW * 0.48,
            y: logicalH - (CFG.ground + S.y + 12),
            r: 8,
            life: 0,
            max: 0.32,
        });
    }

    function showBanner(text) {
        bannerEl.textContent = text;
        bannerEl.classList.add('on');
        clearTimeout(bannerTimer);
        bannerTimer = setTimeout(() => bannerEl.classList.remove('on'), 2400);
    }

    function hitFlash() {
        flashEl.classList.remove('on');
        void flashEl.offsetWidth;
        flashEl.classList.add('on');
    }

    // ---------- Input ----------
    function pressJump() {
        if (mode === 'ready') startGame();
        if (mode !== 'run') return;
        S.holding = true;
        if (S.onGround || S.jumps < CFG.maxJumps) {
            doJump();
        } else {
            S.jumpBuffer = 0.12;
        }
    }

    function releaseJump() {
        if (!S) return;
        S.holding = false;
        if (mode === 'run' && !S.onGround && S.vy > 300) {
            S.vy *= CFG.jumpCut;
        }
    }

    function doJump() {
        const second = !S.onGround;
        S.jumps++;
        S.vy = second ? CFG.jump2V : CFG.jumpV;
        S.onGround = false;
        S.airT = 0;
        S.jumpBuffer = 0;
        SFX.jump(second);
        if (second) {
            S.spinning = true;
            S.spin = 0;
            jumpRing();
            floatText('2x!', CFG.capyX + CFG.capyW * 0.45, CFG.ground + S.y + 62, '#ffd966');
        } else {
            spawnDust(5, 22);
        }
    }

    window.addEventListener('keydown', e => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            e.preventDefault();
            if (e.repeat) return;
            if (mode === 'over') {
                if (performance.now() - S.overAt > 600) retryGame();
                return;
            }
            pressJump();
        } else if (e.code === 'Enter' && mode === 'over' && performance.now() - S.overAt > 600) {
            retryGame();
        } else if (e.code === 'KeyP' || e.code === 'Escape') {
            togglePause();
        } else if (e.code === 'KeyM') {
            toggleMute();
        } else if (e.code === 'KeyF') {
            toggleFullscreen();
        }
    });

    window.addEventListener('keyup', e => {
        if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            releaseJump();
        }
    });

    board.addEventListener('pointerdown', e => {
        if (e.target.closest('.overlay') || e.target.closest('.icon-btn')) return;
        if (mode === 'over') return;
        pressJump();
    });
    window.addEventListener('pointerup', releaseJump);
    window.addEventListener('pointercancel', releaseJump);

    $('start-button').addEventListener('click', e => {
        e.stopPropagation();
        startGame();
    });
    $('resume-button').addEventListener('click', e => {
        e.stopPropagation();
        togglePause();
    });
    $('retry-button').addEventListener('click', e => {
        e.stopPropagation();
        retryGame();
    });

    function togglePause() {
        if (mode === 'run') {
            mode = 'paused';
            overPause.style.display = 'flex';
            stopBgm();
        } else if (mode === 'paused') {
            mode = 'run';
            overPause.style.display = 'none';
            startBgm();
            last = performance.now();
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden && mode === 'run') togglePause();
    });

    function startGame() {
        mode = 'run';
        overStart.style.display = 'none';
        startBgm();
        showBanner(ZONES[0].name);
    }

    function retryGame() {
        resetGame();
        mode = 'run';
        startBgm();
        showBanner(ZONES[0].name);
    }

    // ---------- Spawn Rintangan & Item ----------
    function spawnBox(x) {
        S.boxes.push({ x, w: CFG.boxW, h: CFG.boxH });
    }

    function spawnCoin(x, h) {
        S.coinList.push({ x, h });
    }

    function spawnObstacle() {
        const x = logicalW + 50;
        const cluster = S.score > 1200 && Math.random() < 0.22;
        spawnBox(x);
        if (cluster) spawnBox(x + CFG.boxW + 8);

        if (!cluster && Math.random() < 0.44) {
            const pattern = [
                [-160, 26], [-115, 26], [-70, 26],
                [-25, 88], [25, 122], [75, 88],
                [115, 26], [160, 26], [205, 26],
            ];
            pattern.forEach(([dx, h]) => spawnCoin(x + dx, h));
        }

        S.sinceSpawn = 0;
        S.nextGap = 460 + S.speed * 0.52 + Math.random() * S.speed * 0.68;

        if (S.lives < CFG.maxLives && !cluster && Math.random() < 0.3) {
            S.hearts.push({ x: x + S.nextGap * 0.5, h: 86 });
        }
    }

    function spawnDust(n, offX) {
        for (let i = 0; i < n; i++) {
            if (S.particles.length > 80) return;
            S.particles.push({
                type: 'dust',
                x: CFG.capyX + offX + Math.random() * 16,
                y: CFG.ground + Math.random() * 6,
                vx: -(45 + Math.random() * 110),
                vy: 28 + Math.random() * 80,
                life: 0,
                max: 0.32 + Math.random() * 0.22,
                size: 4 + Math.floor(Math.random() * 4),
            });
        }
    }

    function spawnStreak() {
        if (S.particles.length > 75) return;
        const maxSkyY = Math.max(120, logicalH - CFG.ground - 40);
        S.particles.push({
            type: 'streak',
            x: logicalW + 20,
            y: 70 + Math.random() * maxSkyY,
            vx: -S.speed * (1.7 + Math.random() * 0.7),
            len: 44 + Math.random() * 90,
            life: 0,
            max: 1.5,
        });
    }

    function spawnExplosion(cx, cy) {
        const colors = ['#fff3b0', '#ffb703', '#fb8500', '#e63946', '#6c584c'];
        for (let i = 0; i < 26; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 260;
            S.particles.push({
                type: 'boom',
                x: cx,
                y: cy,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd + 90,
                life: 0,
                max: 0.45 + Math.random() * 0.35,
                size: 5 + Math.floor(Math.random() * 6),
                color: colors[i % colors.length],
            });
        }
    }

    // ---------- Kena Bom & Game Over ----------
    function damage(b) {
        S.lives--;
        updateLives(S.lives);
        spawnExplosion(b.x + b.w / 2, CFG.ground + b.h / 2);
        hitFlash();
        S.shake = 0.42;
        SFX.explode();

        if (S.lives <= 0) {
            gameOver();
            return;
        }

        S.invuln = CFG.invulnTime;
        S.time = Math.max(0, S.time - 6);
        S.vy = 560;
        S.onGround = false;
        S.airT = 0;
        S.jumps = 1;
        S.spinning = false;
        S.spin = 0;
        floatText('-1', CFG.capyX + CFG.capyW * 0.5, CFG.ground + 90, '#ff758f');
    }

    function gameOver() {
        S.deadFrame = chooseFrame();
        mode = 'over';
        S.overAt = performance.now();
        stopBgm();
        setTimeout(() => SFX.lose(), 320);

        const finalScore = Math.floor(S.score);
        if (finalScore > best) {
            best = finalScore;
            try {
                localStorage.setItem('capybara-best', best);
            } catch (e) {}
        }
        bestEl.textContent = best;
        $('final_score').textContent = finalScore;
        $('final_coin').textContent = S.coins;
        $('final_best').textContent = best;
        setTimeout(() => {
            if (mode === 'over') gameOverEl.style.display = 'flex';
        }, 620);
    }

    // ---------- Update Logika ----------
    function update(dt) {
        S.time += dt;
        S.speed = Math.min(CFG.maxSpeed, CFG.baseSpeed + CFG.accel * S.time);
        const dx = S.speed * dt;
        S.scroll += dx;
        S.score += dx / CFG.scoreDiv;
        if (S.invuln > 0) S.invuln -= dt;

        // Transisi Zona
        const zone = Math.floor(S.score / CFG.bgEvery) % ZONES.length;
        if (zone !== S.zone) {
            S.prevZone = S.zone;
            S.zone = zone;
            S.zoneBlend = 0;
            showBanner(ZONES[zone].name);
        }
        if (S.zoneBlend < 1) {
            S.zoneBlend = Math.min(1, S.zoneBlend + dt * 0.9);
        }

        // Fisika Lompat
        if (!S.onGround) {
            S.airT += dt;
            S.vy -= CFG.gravity * dt;
            if (S.vy < 0 && !S.holding) S.vy -= CFG.gravity * dt * 0.35;
            S.y += S.vy * dt;

            if (S.spinning) {
                S.spin += 760 * dt;
                if (S.spin >= 360) {
                    S.spinning = false;
                    S.spin = 0;
                }
            }

            if (S.y <= 0) {
                S.y = 0;
                S.vy = 0;
                S.onGround = true;
                S.landT = 0.14;
                S.jumps = 0;
                S.spinning = false;
                S.spin = 0;
                spawnDust(7, 20);
                if (S.jumpBuffer > 0) doJump();
            }
        }
        if (S.jumpBuffer > 0) S.jumpBuffer -= dt;
        if (S.landT > 0) S.landT -= dt;

        if (S.onGround) {
            S.animT += dt * (2.1 + S.speed / 400);
            S.dustT -= dt;
            if (S.dustT <= 0 && S.landT <= 0) {
                spawnDust(1, 16);
                S.dustT = 0.16;
            }
        }

        if (S.speed > 520 && Math.random() < dt * 10 * ((S.speed - 520) / 300)) {
            spawnStreak();
        }

        // Kunang-kunang malam
        for (const f of S.fireflies) {
            f.x += (f.vx - dx * 0.15) * dt;
            f.hOffset += Math.sin(S.time * 2.2 + f.phase) * 14 * dt;
            if (f.x < -20) {
                f.x = logicalW + 20 + Math.random() * 80;
                f.hOffset = 16 + Math.random() * 210;
            }
        }

        // Spawn bom
        S.sinceSpawn += dx;
        if (S.sinceSpawn >= S.nextGap) spawnObstacle();

        // Hitbox Capybara
        const kl = CFG.capyX + CFG.capyW * 0.22;
        const kr = CFG.capyX + CFG.capyW * 0.80;
        const kb = CFG.ground + S.y + 4;
        const kt = CFG.ground + S.y + CFG.capyH * 0.72;

        // Update Bom
        for (let i = S.boxes.length - 1; i >= 0; i--) {
            const b = S.boxes[i];
            b.x -= dx;
            if (b.x < -80) {
                S.boxes.splice(i, 1);
                continue;
            }
            if (S.invuln > 0) continue;
            const bl = b.x + 7;
            const br = b.x + b.w - 7;
            const bb = CFG.ground + 4;
            const bt = CFG.ground + b.h - 8;
            if (kr > bl && kl < br && kb < bt && kt > bb) {
                S.boxes.splice(i, 1);
                damage(b);
                if (mode === 'over') return;
            }
        }

        // Update Koin
        for (let i = S.coinList.length - 1; i >= 0; i--) {
            const c = S.coinList[i];
            c.x -= dx;
            if (c.x < -50) {
                S.coinList.splice(i, 1);
                continue;
            }
            const cx = c.x + 12;
            const cy = CFG.ground + c.h + 12;
            if (cx > kl - 10 && cx < kr + 10 && cy > kb - 10 && cy < kt + 14) {
                S.coins++;
                S.score += CFG.coinScore;
                coinEl.textContent = S.coins;
                SFX.coin();
                floatText('+' + CFG.coinScore, cx, cy + 16, '#ffd966');
                S.coinList.splice(i, 1);
            }
        }

        // Update Pickup Nyawa
        for (let i = S.hearts.length - 1; i >= 0; i--) {
            const h = S.hearts[i];
            h.x -= dx;
            if (h.x < -50) {
                S.hearts.splice(i, 1);
                continue;
            }
            const cx = h.x + 14;
            const cy = CFG.ground + h.h + 14;
            if (cx > kl - 12 && cx < kr + 12 && cy > kb - 12 && cy < kt + 16) {
                if (S.lives < CFG.maxLives) {
                    S.lives++;
                    updateLives(S.lives - 1);
                    floatText('+1 nyawa', cx, cy + 22, '#ff8fa3');
                } else {
                    S.score += 20;
                    floatText('+20', cx, cy + 22, '#ffd966');
                }
                SFX.heart();
                S.hearts.splice(i, 1);
            }
        }

        updateEffects(dt, dx);
    }

    function updateEffects(dt, dx) {
        for (let i = S.particles.length - 1; i >= 0; i--) {
            const p = S.particles[i];
            p.life += dt;
            if (p.life >= p.max) {
                S.particles.splice(i, 1);
                continue;
            }
            if (p.type === 'dust') {
                p.x += (p.vx - dx * 0.4) * dt;
                p.y += p.vy * dt;
                p.vy *= 0.94;
            } else if (p.type === 'streak') {
                p.x += p.vx * dt;
            } else if (p.type === 'boom') {
                p.x += (p.vx - dx * 0.5) * dt;
                p.y += p.vy * dt;
                p.vy -= 520 * dt;
            }
        }

        for (let i = S.floats.length - 1; i >= 0; i--) {
            const f = S.floats[i];
            f.life += dt;
            f.y += f.vy * dt;
            if (f.life >= f.max) S.floats.splice(i, 1);
        }

        for (let i = S.rings.length - 1; i >= 0; i--) {
            const r = S.rings[i];
            r.life += dt;
            r.r += 95 * dt;
            if (r.life >= r.max) S.rings.splice(i, 1);
        }
    }

    // ---------- Render Grafis Piksel ----------
    function lerpColor(hexA, hexB, t) {
        const a = parseInt(hexA.slice(1), 16);
        const b = parseInt(hexB.slice(1), 16);
        const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
        const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
        const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
        return `rgb(${r},${g},${bl})`;
    }

    function getZonePalette() {
        const zA = ZONES[S.prevZone];
        const zB = ZONES[S.zone];
        const t = S.zoneBlend;
        if (t >= 1) return zB;
        return {
            skyTop: lerpColor(zA.skyTop, zB.skyTop, t),
            skyBot: lerpColor(zA.skyBot, zB.skyBot, t),
            moon: lerpColor(zA.moon, zB.moon, t),
            farHill: lerpColor(zA.farHill, zB.farHill, t),
            midHill: lerpColor(zA.midHill, zB.midHill, t),
            tree: lerpColor(zA.tree, zB.tree, t),
            groundTop: lerpColor(zA.groundTop, zB.groundTop, t),
            groundBody: lerpColor(zA.groundBody, zB.groundBody, t),
            lantern: lerpColor(zA.lantern, zB.lantern, t),
            firefly: lerpColor(zA.firefly, zB.firefly, t),
        };
    }

    function chooseFrame() {
        if (mode === 'over') return S.deadFrame;
        if (!S.onGround) {
            if (S.spinning) return 6;
            if (S.vy > 240) return 2;
            if (S.vy < -240) return 3;
            return 1;
        }
        return Math.floor(S.animT * 6) % 6;
    }

    function drawBackground(pal) {
        const baseGroundY = logicalH - CFG.ground;

        // Gradasi langit malam
        const grad = ctx.createLinearGradient(0, 0, 0, baseGroundY);
        grad.addColorStop(0, pal.skyTop);
        grad.addColorStop(1, pal.skyBot);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, logicalW, logicalH);

        // Bintang piksel menyebar merata di langit (aman untuk portrait tinggi maupun landscape)
        const spanW = logicalW + 60;
        const skyAreaH = Math.max(180, baseGroundY - 120);
        for (const st of S.stars) {
            const sx = (((st.x - S.scroll * 0.03) % spanW) + spanW) % spanW - 30;
            const sy = 20 + st.yRatio * skyAreaH;
            const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(S.time * 2.4 + st.phase));
            ctx.fillStyle = `rgba(255, 244, 214, ${alpha.toFixed(2)})`;
            ctx.fillRect(Math.round(sx), Math.round(sy), st.size, st.size);
        }

        // Bulan sabit hangat + aura cahaya
        const moonX = logicalW - Math.max(90, Math.round(logicalW * 0.16));
        const moonY = Math.max(82, Math.round(logicalH * 0.15));
        const glow = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 75);
        glow.addColorStop(0, 'rgba(255, 232, 175, 0.25)');
        glow.addColorStop(1, 'rgba(255, 232, 175, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(moonX - 80, moonY - 80, 160, 160);

        ctx.fillStyle = pal.moon;
        ctx.fillRect(moonX - 16, moonY - 16, 32, 32);
        ctx.fillRect(moonX - 20, moonY - 10, 40, 20);
        ctx.fillStyle = pal.skyTop;
        ctx.fillRect(moonX - 6, moonY - 18, 24, 24);

        // Bukit jauh menapak ke garis tanah (paralaks 0.12x)
        ctx.fillStyle = pal.farHill;
        const stepFar = 160;
        const offFar = -(S.scroll * 0.12) % stepFar;
        for (let x = offFar - stepFar; x < logicalW + stepFar; x += stepFar) {
            const rx = Math.round(x);
            ctx.fillRect(rx, baseGroundY - 152, stepFar + 2, 152);
            ctx.fillRect(rx + 24, baseGroundY - 180, 112, 30);
            ctx.fillRect(rx + 48, baseGroundY - 200, 64, 22);
        }

        // Bukit tengah menapak ke garis tanah (paralaks 0.25x)
        ctx.fillStyle = pal.midHill;
        const stepMid = 140;
        const offMid = -(S.scroll * 0.25) % stepMid;
        for (let x = offMid - stepMid; x < logicalW + stepMid; x += stepMid) {
            const rx = Math.round(x);
            ctx.fillRect(rx, baseGroundY - 116, stepMid + 2, 116);
            ctx.fillRect(rx + 18, baseGroundY - 138, 96, 24);
            ctx.fillRect(rx + 40, baseGroundY - 152, 52, 16);
        }

        // Siluet pohon pinus & tiang lentera hangat (paralaks 0.5x)
        const stepTree = 190;
        const offTree = -(S.scroll * 0.5) % stepTree;
        for (let x = offTree - stepTree; x < logicalW + stepTree; x += stepTree) {
            const rx = Math.round(x);
            ctx.fillStyle = pal.tree;
            ctx.fillRect(rx + 28, baseGroundY - 64, 10, 64);
            ctx.fillRect(rx + 8, baseGroundY - 56, 50, 14);
            ctx.fillRect(rx + 14, baseGroundY - 76, 38, 16);
            ctx.fillRect(rx + 20, baseGroundY - 94, 26, 16);
            ctx.fillRect(rx + 27, baseGroundY - 108, 12, 14);

            // Tiang lentera cozy
            const lx = rx + 118;
            const ly = baseGroundY - 52;
            ctx.fillStyle = '#2a2033';
            ctx.fillRect(lx, ly, 4, 52);
            ctx.fillRect(lx - 8, ly, 12, 4);

            const lampGlow = ctx.createRadialGradient(lx - 6, ly + 10, 2, lx - 6, ly + 10, 46);
            lampGlow.addColorStop(0, 'rgba(255, 198, 102, 0.35)');
            lampGlow.addColorStop(1, 'rgba(255, 198, 102, 0)');
            ctx.fillStyle = lampGlow;
            ctx.fillRect(lx - 52, ly - 36, 92, 92);

            ctx.fillStyle = pal.lantern;
            ctx.fillRect(lx - 10, ly + 6, 8, 10);
            ctx.fillStyle = '#fff5d6';
            ctx.fillRect(lx - 8, ly + 8, 4, 6);
        }

        // Kunang-kunang hangat di sekitar pepohonan
        for (const f of S.fireflies) {
            if (f.x > logicalW + 30) continue;
            const fy = baseGroundY - f.hOffset;
            const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(S.time * 4.5 + f.phase));
            ctx.fillStyle = pal.firefly;
            ctx.globalAlpha = pulse;
            ctx.fillRect(Math.round(f.x), Math.round(fy), 3, 3);
            ctx.globalAlpha = 1;
        }
    }

    function drawGround(pal) {
        const y = logicalH - CFG.ground;
        ctx.fillStyle = pal.groundBody;
        ctx.fillRect(0, y, logicalW, CFG.ground);

        ctx.fillStyle = pal.groundTop;
        ctx.fillRect(0, y, logicalW, 10);

        const tileW = 32;
        const off = -(S.scroll % tileW);
        for (let x = off - tileW; x < logicalW + tileW; x += tileW) {
            const rx = Math.round(x);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.fillRect(rx + 4, y + 2, 10, 3);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
            ctx.fillRect(rx + 8, y + 18, 12, 6);
            ctx.fillRect(rx + 22, y + 32, 8, 6);
        }
    }

    function drawBombCrate(b) {
        const x = Math.round(b.x);
        const y = Math.round(logicalH - CFG.ground - b.h);

        ctx.fillStyle = '#3b2421';
        ctx.fillRect(x, y, b.w, b.h);
        ctx.fillStyle = '#5c3832';
        ctx.fillRect(x + 4, y + 4, b.w - 8, b.h - 8);

        ctx.fillStyle = '#e89f3c';
        ctx.fillRect(x + 4, y + 18, b.w - 8, 10);
        ctx.fillStyle = '#1f1518';
        for (let sx = x + 6; sx < x + b.w - 10; sx += 10) {
            ctx.fillRect(sx, y + 18, 5, 10);
        }

        ctx.fillStyle = '#1d1a24';
        ctx.fillRect(x + 14, y - 8, 16, 8);
        ctx.fillStyle = '#d9b382';
        ctx.fillRect(x + 21, y - 14, 3, 6);

        const spark = Math.floor(S.time * 18) % 2 === 0;
        ctx.fillStyle = spark ? '#fff3b0' : '#ff6b4a';
        ctx.fillRect(x + 20, y - 18, 6, 5);
    }

    function drawCoin(c) {
        const bob = Math.sin(S.time * 4.5 + c.x * 0.02) * 3;
        const x = Math.round(c.x);
        const y = Math.round(logicalH - CFG.ground - c.h - 24 - bob);
        const phase = Math.abs(Math.sin(S.time * 5 + c.x * 0.03));
        const w = Math.max(6, Math.round(20 * phase));
        const ox = x + Math.round((20 - w) / 2);

        ctx.fillStyle = '#b37417';
        ctx.fillRect(ox, y, w, 20);
        ctx.fillStyle = '#ffd966';
        ctx.fillRect(ox + 2, y + 2, Math.max(2, w - 4), 16);
        if (w > 10) {
            ctx.fillStyle = '#fff6cc';
            ctx.fillRect(ox + 4, y + 4, 3, 10);
        }
    }

    function drawHeartPickup(h) {
        const bob = Math.sin(S.time * 5) * 4;
        const x = Math.round(h.x);
        const y = Math.round(logicalH - CFG.ground - h.h - 24 - bob);

        ctx.fillStyle = '#ff5c77';
        ctx.fillRect(x + 2, y + 4, 20, 10);
        ctx.fillRect(x + 4, y + 2, 6, 14);
        ctx.fillRect(x + 14, y + 2, 6, 14);
        ctx.fillRect(x + 6, y + 14, 12, 4);
        ctx.fillRect(x + 10, y + 18, 4, 3);
        ctx.fillStyle = '#ffd6de';
        ctx.fillRect(x + 5, y + 5, 3, 3);
    }

    function drawCapybara() {
        if (mode === 'run' && S.invuln > 0 && Math.floor(S.time * 14) % 2 === 1) {
            return;
        }

        const frameIdx = chooseFrame();
        const sprite = capyFrames[frameIdx];

        let rot = 0;
        let sx = 1;
        let sy = 1;
        if (!S.onGround) {
            rot = Math.max(-12, Math.min(12, -S.vy * 0.011));
            if (S.spinning) rot = S.spin;
        } else if (S.landT > 0) {
            const k = S.landT / 0.14;
            sx = 1 + 0.08 * k;
            sy = 1 - 0.10 * k;
        }

        const drawX = CFG.capyX + CFG.capyW / 2;
        const drawY = logicalH - CFG.ground - S.y - CFG.capyH / 2;

        const shadowScale = 1 / (1 + S.y / 220);
        ctx.fillStyle = `rgba(8, 6, 14, ${(0.25 + 0.45 * shadowScale).toFixed(2)})`;
        const sw = Math.round(62 * shadowScale);
        ctx.fillRect(Math.round(drawX - sw / 2), logicalH - CFG.ground - 3, sw, 6);

        ctx.save();
        ctx.translate(Math.round(drawX), Math.round(drawY));
        ctx.rotate((rot * Math.PI) / 180);
        ctx.scale(sx, sy);
        if (mode === 'over') {
            ctx.filter = 'grayscale(55%) brightness(0.85)';
        }
        ctx.drawImage(sprite, -CFG.capyW / 2, -CFG.capyH / 2, CFG.capyW, CFG.capyH);
        ctx.restore();
    }

    function drawParticlesAndUI() {
        for (const r of S.rings) {
            const alpha = 1 - r.life / r.max;
            ctx.strokeStyle = `rgba(255, 224, 130, ${alpha.toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.strokeRect(Math.round(r.x - r.r), Math.round(r.y - r.r * 0.45), Math.round(r.r * 2), Math.round(r.r * 0.9));
        }

        for (const p of S.particles) {
            const alpha = 1 - p.life / p.max;
            if (p.type === 'dust') {
                ctx.fillStyle = `rgba(214, 198, 178, ${(alpha * 0.7).toFixed(2)})`;
                ctx.fillRect(Math.round(p.x), Math.round(logicalH - p.y), p.size, p.size);
            } else if (p.type === 'streak') {
                ctx.fillStyle = `rgba(255, 244, 214, ${(alpha * 0.22).toFixed(2)})`;
                ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.round(p.len), 2);
            } else if (p.type === 'boom') {
                ctx.fillStyle = p.color;
                ctx.globalAlpha = alpha;
                ctx.fillRect(Math.round(p.x), Math.round(logicalH - p.y), p.size, p.size);
                ctx.globalAlpha = 1;
            }
        }

        ctx.font = '11px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        for (const f of S.floats) {
            const alpha = 1 - f.life / f.max;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#120d1d';
            ctx.fillText(f.text, Math.round(f.x) + 2, Math.round(f.y) + 2);
            ctx.fillStyle = f.color;
            ctx.fillText(f.text, Math.round(f.x), Math.round(f.y));
            ctx.globalAlpha = 1;
        }

        const maxDim = Math.max(logicalW, logicalH);
        const vig = ctx.createRadialGradient(
            logicalW / 2, logicalH / 2, maxDim * 0.34,
            logicalW / 2, logicalH / 2, maxDim * 0.72
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, 'rgba(8, 6, 16, 0.42)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, logicalW, logicalH);
    }

    function render() {
        const sc = Math.floor(S.score);
        if (sc !== S.shownScore) {
            S.shownScore = sc;
            scoreEl.textContent = sc;
        }

        ctx.save();
        if (S.shake > 0) {
            const mag = (S.shake / 0.42) * 7;
            ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
        }

        const pal = getZonePalette();
        drawBackground(pal);
        drawGround(pal);

        for (const b of S.boxes) drawBombCrate(b);
        for (const c of S.coinList) drawCoin(c);
        for (const h of S.hearts) drawHeartPickup(h);

        drawCapybara();
        drawParticlesAndUI();
        ctx.restore();
    }

    // ---------- Loop Utama ----------
    let last = performance.now();
    function loop(now) {
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;

        if (mode === 'run') {
            update(dt);
        } else if (mode === 'over') {
            S.time += dt;
            updateEffects(dt, 0);
        }

        if (mode !== 'paused') {
            if (S.shake > 0) S.shake = Math.max(0, S.shake - dt);
            render();
        }

        requestAnimationFrame(loop);
    }

    resetGame();
    requestAnimationFrame(loop);
})();
