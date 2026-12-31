// The tray: three bins as wide as their share of income, filled with coins.
// A coin's area matches its amount, so a bin filled to the line has met its goal.
// The solid level behind the coins is the exact figure. The coins are the hands-on part.
const Tray = (() => {
    const { Engine, Composite, Bodies, Body, Query, Sleeping, Events } = Matter;
    const CATS = Budget.CATS;
    const STEP = 1000 / 60;
    const PACKING = 0.8;            // how much of a bin loose coins really fill
    const LINE = 0.6;               // height of the goal line, as a share of the tray
    const GUTTER = 3;
    const BIT = { coin: 1, frame: 2, needs: 4, wants: 8, savings: 16 };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');

    const canvas = document.getElementById('tray');
    const ctx = canvas.getContext('2d');
    const engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 });

    const coins = new Map();        // entry id -> body
    const ghosts = [];              // coins shrinking away after a delete
    const levels = { needs: 0, wants: 0, savings: 0 };
    // Cracks from shaking: points on a 400 by 260 tray, width at the root, and how
    // much of each has opened after the first, second and third shake
    const CRACKS = [
        { width: 7, reach: [0.36, 0.6, 1], points: [[262, 262], [252, 240], [268, 226], [256, 204], [238, 192], [249, 168], [224, 154], [236, 128], [210, 106], [226, 82], [198, 58], [210, 30], [194, -4]] },
        { width: 4, reach: [0.55, 1, 1], points: [[268, 226], [286, 222], [290, 206], [312, 202]] },
        { width: 6, reach: [0, 0.3, 1], points: [[238, 192], [216, 178], [204, 188], [172, 170], [158, 182], [122, 160], [104, 172], [62, 152], [42, 164], [-4, 142]] },
        { width: 5, reach: [0, 0.35, 1], points: [[249, 168], [270, 162], [274, 144], [304, 142], [314, 124], [344, 130], [360, 108], [404, 112]] },
        { width: 4, reach: [0, 0, 1], points: [[158, 182], [150, 150], [126, 140], [130, 108], [104, 92], [108, 66]] },
        { width: 4, reach: [0, 0, 1], points: [[314, 124], [328, 100], [316, 82], [340, 56], [330, 34]] },
        { width: 4, reach: [0, 0, 1], points: [[122, 160], [112, 196], [90, 208], [94, 236]] },
        { width: 4, reach: [0, 0, 1], points: [[304, 142], [330, 164], [326, 186], [356, 206]] }
    ].map(c => ({ ...c, open: 0 }));
    let crackLevel = 0;
    let bins = {};
    let W = 0, H = 0, lineY = 0, lineH = 0;
    let colors = {};
    let drag = null;
    let hoverId = null;
    let dumping = false;
    let frame = 0, lastTime = 0, awakeUntil = 0;
    let handlers = { onDrop() {}, onHover() {}, onPick() {} };

    // Frame and bin walls are thick so fast coins cannot slip through
    const wall = (category, w, h) => Bodies.rectangle(0, 0, w, h, {
        isStatic: true, friction: 0.4, collisionFilter: { category, mask: BIT.coin }
    });
    const frameWalls = { floor: wall(BIT.frame, 8000, 400), left: wall(BIT.frame, 400, 12000), right: wall(BIT.frame, 400, 12000) };
    const binWalls = {};
    for (const c of CATS) binWalls[c] = { left: wall(BIT[c], 400, 12000), right: wall(BIT[c], 400, 12000) };
    Composite.add(engine.world, [...Object.values(frameWalls), ...CATS.flatMap(c => Object.values(binWalls[c]))]);

    function readColors() {
        const css = getComputedStyle(document.documentElement);
        const get = name => css.getPropertyValue(name).trim();
        colors = { ink: get('--coin-ink'), ground: get('--ground'), line: get('--on-bin') };
        for (const c of CATS) {
            colors[c] = { field: get(`--${c}`), level: get(`--${c}-level`), coin: get(`--${c}-coin`) };
        }
    }

    function radiusFor(item) {
        const { income, expenses } = Budget.totals();
        const base = income > 0 ? income : Math.max(expenses * 1.4, 1000);
        const r = Math.sqrt(item.amount / base * W * lineH * PACKING / Math.PI);
        const bin = bins[item.kind];
        return Math.max(9, Math.min(r, (bin.right - bin.left) * 0.47, H * 0.4));
    }

    // Work out bin edges and the goal line. If a bin is far over, lower the line so it still fits.
    function measure() {
        const { cats } = Budget.totals();
        const worst = Math.max(...CATS.map(c => (cats[c].goal > 0 ? cats[c].actual / cats[c].goal : 0)));
        lineH = H * Math.max(0.15, Math.min(LINE, 0.92 / Math.max(worst, 0.01)));
        lineY = H - lineH;
        const next = {};
        let x = 0;
        for (const c of CATS) {
            const w = W * Budget.split[c] / 100;
            next[c] = { left: x + GUTTER, right: x + w - GUTTER };
            x += w;
        }
        return next;
    }

    function layout() {
        if (!canvas.offsetWidth) return;
        const old = bins;
        const oldH = H;
        ({ w: W, h: H } = size());
        const dpr = Math.min(devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        bins = measure();

        Body.setPosition(frameWalls.floor, { x: W / 2, y: H + 200 });
        Body.setPosition(frameWalls.left, { x: -200, y: 0 });
        Body.setPosition(frameWalls.right, { x: W + 200, y: 0 });

        for (const body of coins.values()) {
            const { kind } = body.plugin.item;
            const r = radiusFor(body.plugin.item);
            if (Math.abs(r - body.circleRadius) > 0.3) {
                const scale = r / body.circleRadius;
                Body.scale(body, scale, scale);
            }
            // Keep each coin at the same spot in its bin when the bin moves or resizes
            const from = old[kind];
            const to = bins[kind];
            if (from && !body.plugin.flying && (from.left !== to.left || from.right !== to.right || oldH !== H)) {
                const t = (body.position.x - from.left) / (from.right - from.left);
                Body.setPosition(body, {
                    x: clamp(to.left + t * (to.right - to.left), to.left + r, to.right - r),
                    y: body.position.y + (H - oldH)
                });
            }
        }
        for (const c of CATS) {
            Body.setPosition(binWalls[c].left, { x: bins[c].left - 200, y: 0 });
            Body.setPosition(binWalls[c].right, { x: bins[c].right + 200, y: 0 });
        }
    }

    // Exact size, so the bins line up with their headers to the subpixel
    function size() {
        const css = getComputedStyle(canvas);
        return { w: parseFloat(css.width), h: parseFloat(css.height) };
    }

    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

    function bind(body) {
        body.plugin.flying = false;
        body.collisionFilter.mask = BIT.coin | BIT.frame | BIT[body.plugin.item.kind];
    }

    function fly(body) {
        body.plugin.flying = true;
        body.collisionFilter.mask = BIT.coin | BIT.frame;
        Sleeping.set(body, false);
    }

    function spawn(item, order) {
        const r = radiusFor(item);
        const bin = bins[item.kind];
        const room = Math.max(bin.right - bin.left - 2 * r, 0);
        const body = Bodies.circle(bin.left + r + Math.random() * room, -r - 20 - order * 70, r, {
            restitution: 0.3, friction: 0.25, frictionAir: 0.012, density: 0.001,
            collisionFilter: { category: BIT.coin, mask: 0 }
        });
        body.plugin = { item, flying: false };
        bind(body);
        Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.12);
        coins.set(item.id, body);
        Composite.add(engine.world, body);
    }

    // Bring the coins in line with the entries
    function sync() {
        const items = Budget.expenses;
        const ids = new Set(items.map(i => i.id));
        for (const [id, body] of coins) {
            if (ids.has(id)) continue;
            Composite.remove(engine.world, body);
            coins.delete(id);
            if (drag && drag.body === body) drag = null;
            if (hoverId === id) setHover(null);
            if (!dumping && !reduced.matches) {
                ghosts.push({ x: body.position.x, y: body.position.y, r: body.circleRadius, angle: body.angle, item: body.plugin.item, life: 1 });
            }
        }
        layout();
        let order = 0;
        for (const item of items) {
            const body = coins.get(item.id);
            if (!body) {
                spawn(item, order++);
            } else {
                body.plugin.item = item;
                const bin = bins[item.kind];
                const x = body.position.x;
                if (x < bin.left || x > bin.right) fly(body);
                else if (!body.plugin.flying) bind(body);
            }
        }
        describe();
        wake();
    }

    function describe() {
        const { cats, income } = Budget.totals();
        canvas.setAttribute('aria-label', income || coins.size
            ? 'Budget tray. ' + CATS.map(c => `${c}: ${formatCurrency(cats[c].actual)} of ${formatCurrency(cats[c].goal)}`).join('. ')
              + '. Every coin is also listed under Entries.'
            : 'Budget tray, empty.');
    }

    // Physics runs only while something is moving
    function wake(ms = 9000) {
        for (const body of coins.values()) Sleeping.set(body, false);
        awakeUntil = performance.now() + ms;
        if (reduced.matches && !drag) return settle();
        start();
    }

    function start() {
        if (frame) return;
        lastTime = performance.now();
        frame = requestAnimationFrame(tick);
    }

    // Reduced motion: work out where everything lands and show only that
    function settle() {
        for (let i = 0; i < 420; i++) step();
        const target = levelTargets();
        for (const c of CATS) levels[c] = target[c];
        ghosts.length = 0;
        for (const body of coins.values()) Sleeping.set(body, true);
        draw();
    }

    function step() {
        for (const body of coins.values()) {
            if (body.isSleeping) continue;
            const { plugin, position, circleRadius: r } = body;
            if (drag && drag.body === body) {
                // Follow the pointer by speed, so the coin still knocks others about
                Sleeping.set(body, false);
                const vx = clamp((drag.x - position.x) * 0.55, -70, 70);
                const vy = clamp((drag.y - position.y) * 0.55, -70, 70);
                Body.setVelocity(body, { x: vx, y: vy });
            } else if (plugin.flying) {
                const bin = bins[plugin.item.kind];
                const left = bin.left + r, right = bin.right - r;
                if (position.x >= left - 1 && position.x <= right + 1) {
                    bind(body);
                } else {
                    const pull = clamp(((left + right) / 2 - position.x) * 0.08, -16, 16);
                    Body.setVelocity(body, { x: body.velocity.x * 0.8 + pull * 0.4, y: body.velocity.y });
                }
            }
            // Coins turn face-up on their own so the labels stay readable
            if (Math.abs(Math.sin(body.angle)) > 0.04 || Math.cos(body.angle) < 0) {
                Body.setAngularVelocity(body, body.angularVelocity * 0.95 - Math.sin(body.angle) * 0.01);
            }
        }
        Engine.update(engine, STEP);
    }

    function levelTargets() {
        const { cats, income } = Budget.totals();
        const out = {};
        for (const c of CATS) out[c] = income > 0 ? Math.min(cats[c].actual / cats[c].goal * lineH, H) : 0;
        return out;
    }

    function tick(now) {
        let steps = Math.min(Math.floor((now - lastTime) / STEP), 3);
        if (now - lastTime > 200) lastTime = now - STEP;
        if (steps > 0) lastTime = Math.max(lastTime + steps * STEP, now - STEP);
        while (steps-- > 0) step();

        const target = levelTargets();
        let moving = false;
        for (const c of CATS) {
            levels[c] += (target[c] - levels[c]) * 0.14;
            if (Math.abs(target[c] - levels[c]) > 0.3) moving = true;
            else levels[c] = target[c];
        }
        for (const crack of CRACKS) {
            const reach = crackLevel ? crack.reach[crackLevel - 1] : 0;
            if (Math.abs(reach - crack.open) < 0.004) crack.open = reach;
            else {
                // They open with a snap and heal slowly
                crack.open += (reach - crack.open) * (reach > crack.open ? 0.28 : 0.07);
                moving = true;
            }
        }
        for (let i = ghosts.length - 1; i >= 0; i--) {
            ghosts[i].life -= 0.09;
            if (ghosts[i].life <= 0) ghosts.splice(i, 1);
        }
        draw();

        const bodies = [...coins.values()];
        const busy = drag || dumping || moving || ghosts.length
            || (bodies.some(b => !b.isSleeping) && (now < awakeUntil || bodies.some(b => b.plugin.flying || b.position.y < 0)));
        if (busy) {
            frame = requestAnimationFrame(tick);
        } else {
            frame = 0;
            bodies.forEach(b => Sleeping.set(b, true));
        }
    }

    // A crack is a gap in the tray, wide at the root and running to a point
    function drawCracks() {
        const k = Math.max(W / 400, H / 260);
        const thick = clamp(W / 600, 0.75, 1.3);
        ctx.fillStyle = colors.ground;
        for (const { points, width, open } of CRACKS) {
            if (open < 0.02) continue;
            const line = points.map(([x, y]) => [(x - 200) * k + W / 2, H - (260 - y) * k]);
            const lengths = line.slice(1).map(([x, y], i) => Math.hypot(x - line[i][0], y - line[i][1]));
            const reach = lengths.reduce((a, b) => a + b) * open;
            const [one, other] = [[], []];
            let run = 0;
            for (let i = 0; i < lengths.length && run < reach; i++) {
                const [x, y] = line[i];
                const dx = (line[i + 1][0] - x) / lengths[i];
                const dy = (line[i + 1][1] - y) / lengths[i];
                // Uneven edges, so it reads as something broken and not something drawn
                const half = width * thick * (1 - run / reach) * (i % 2 ? 0.75 : 0.5);
                one.push([x - dy * half, y + dx * half]);
                other.unshift([x + dy * half, y - dx * half]);
                const left = Math.min(lengths[i], reach - run);
                if (run + lengths[i] >= reach || i === lengths.length - 1) one.push([x + dx * left, y + dy * left]);
                run += lengths[i];
            }
            ctx.beginPath();
            [...one, ...other].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.fill();
        }
    }

    function draw(withCoins = true) {
        if (!W) return;
        ctx.clearRect(0, 0, W, H);
        const over = drag ? binAt(drag.x) : null;
        for (const c of CATS) {
            const { left, right } = bins[c];
            const w = right - left;
            ctx.fillStyle = colors[c].field;
            ctx.fillRect(left, 0, w, H);
            ctx.fillStyle = colors[c].level;
            ctx.fillRect(left, H - levels[c], w, levels[c]);
            if (drag && over === c && drag.body.plugin.item.kind !== c) {
                ctx.strokeStyle = colors.line;
                ctx.lineWidth = 4;
                ctx.strokeRect(left + 4, 4, w - 8, H - 8);
            }
        }
        if (Budget.totals().income > 0) {
            ctx.strokeStyle = colors.line;
            ctx.lineWidth = 2;
            ctx.setLineDash([2, 6]);
            ctx.lineCap = 'round';
            for (const c of CATS) {
                ctx.beginPath();
                ctx.moveTo(bins[c].left + 4, lineY);
                ctx.lineTo(bins[c].right - 4, lineY);
                ctx.stroke();
            }
            ctx.setLineDash([]);
        }
        drawCracks();
        if (!withCoins) return;
        for (const g of ghosts) {
            ctx.globalAlpha = g.life;
            paintCoin(ctx, g.x, g.y, g.r * (0.6 + 0.4 * g.life), g.angle, g.item);
            ctx.globalAlpha = 1;
        }
        for (const body of coins.values()) {
            if (drag && drag.body === body) continue;
            paintCoin(ctx, body.position.x, body.position.y, body.circleRadius, body.angle, body.plugin.item, body.plugin.item.id === hoverId);
        }
        if (drag) {
            const b = drag.body;
            ctx.save();
            ctx.shadowColor = 'rgba(8, 20, 18, .35)';
            ctx.shadowBlur = 18;
            ctx.shadowOffsetY = 10;
            ctx.fillStyle = colors[b.plugin.item.kind].coin;
            ctx.beginPath();
            ctx.arc(b.position.x, b.position.y, b.circleRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            paintCoin(ctx, b.position.x, b.position.y, b.circleRadius, b.angle, b.plugin.item, true);
        }
    }

    function paintCoin(c, x, y, r, angle, item, marked = false) {
        c.save();
        c.translate(x, y);
        c.rotate(angle);
        c.fillStyle = colors[item.kind].coin;
        c.beginPath();
        c.arc(0, 0, r - 0.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = colors.ink;
        if (marked) {
            c.lineWidth = 3;
            c.beginPath();
            c.arc(0, 0, r - 1.5, 0, Math.PI * 2);
            c.stroke();
        }
        if (r > 13) {
            c.globalAlpha *= 0.28;
            c.lineWidth = r > 40 ? 1.5 : 1;
            c.beginPath();
            c.arc(0, 0, r - Math.max(3.5, r * 0.07), 0, Math.PI * 2);
            c.stroke();
            c.globalAlpha /= 0.28;
        }
        paintLabel(c, r, item);
        c.restore();
    }

    function paintLabel(c, r, item) {
        c.fillStyle = colors.ink;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        if (r < 22) {
            if (r < 11) return;
            c.font = `700 ${Math.round(r * 0.95)}px "Anek Latin"`;
            c.fillText([...item.desc][0].toUpperCase(), 0, r * 0.08);
            return;
        }
        const size = clamp(r * 0.27, 10.5, 24);
        const showAmount = r >= 33;
        c.font = `600 ${size}px "Anek Latin"`;
        const lines = wrap(c, item.desc, r * (showAmount ? 1.55 : 1.65), showAmount && r < 52 ? 1 : 2);
        const gap = size * 1.05;
        const total = lines.length + (showAmount ? 1 : 0);
        let y = -(total - 1) * gap / 2 + size * 0.08;
        for (const line of lines) {
            c.fillText(line, 0, y);
            y += gap;
        }
        if (showAmount) {
            c.font = `800 ${size}px "Anek Latin"`;
            c.fillText(formatCurrency(item.amount), 0, y);
        }
    }

    function wrap(c, text, width, max) {
        const words = text.split(/\s+/);
        const lines = [];
        let line = '';
        for (const word of words) {
            const test = line ? `${line} ${word}` : word;
            if (line && c.measureText(test).width > width) {
                lines.push(line);
                line = word;
            } else {
                line = test;
            }
        }
        lines.push(line);
        const cut = lines.length > max;
        return lines.slice(0, max).map((l, i) => {
            let out = l;
            const last = i === max - 1 && cut;
            if (!last && c.measureText(out).width <= width) return out;
            while (out.length > 1 && c.measureText(`${out}…`).width > width) out = out.slice(0, -1);
            return `${out.trimEnd()}…`;
        });
    }

    // Pointer handling
    function point(e) {
        const rect = canvas.getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    const coinAt = p => Query.point([...coins.values()], p)[0] || null;
    const binAt = x => CATS.find(c => x < bins[c].right + GUTTER) || 'savings';

    function setHover(id, p) {
        if (id === hoverId && !p) return;
        hoverId = id;
        handlers.onHover(id, p);
        if (!frame) draw();
    }

    canvas.addEventListener('pointerdown', e => {
        if (e.button || dumping) return;
        const p = point(e);
        const body = coinAt(p);
        if (!body) return;
        canvas.setPointerCapture(e.pointerId);
        drag = { body, ...p, startX: p.x, startY: p.y, moved: false, vx: 0, t: performance.now() };
        fly(body);
        hoverId = body.plugin.item.id;
        handlers.onHover(hoverId, null);
        canvas.classList.add('grabbing');
        awakeUntil = performance.now() + 9000;
        for (const b of coins.values()) Sleeping.set(b, false);
        start();
    });

    canvas.addEventListener('pointermove', e => {
        const p = point(e);
        if (!drag) {
            if (e.pointerType === 'touch') return;
            const body = coinAt(p);
            canvas.classList.toggle('grab', !!body);
            setHover(body ? body.plugin.item.id : null, p);
            return;
        }
        const now = performance.now();
        const dt = Math.max(now - drag.t, 4);
        drag.vx = (p.x - drag.x) / dt;
        drag.t = now;
        drag.x = p.x;
        drag.y = p.y;
        if (Math.hypot(p.x - drag.startX, p.y - drag.startY) > 6) drag.moved = true;
    });

    function release(cancelled) {
        if (!drag) return;
        const { body, x, y, vx, t, moved } = drag;
        drag = null;
        canvas.classList.remove('grabbing');
        const { item } = body.plugin;
        if (!moved && !cancelled) handlers.onPick(item.id);
        // A flick lands where it was heading. A finger that stopped first has no throw in it.
        const throwX = performance.now() - t > 60 ? 0 : clamp(vx * 220, -W, W);
        const inside = x > -40 && x < W + 40 && y > -80 && y < H + 80;
        const target = cancelled || !moved || !inside ? item.kind : binAt(clamp(x + throwX, 0, W - 1));
        fly(body);
        setHover(null);
        awakeUntil = performance.now() + 9000;
        if (target !== item.kind) handlers.onDrop(item.id, target);
        else if (reduced.matches) settle();
    }

    canvas.addEventListener('pointerup', () => release(false));
    canvas.addEventListener('pointercancel', () => release(true));
    canvas.addEventListener('pointerleave', () => { if (!drag) setHover(null); });
    // Let the page scroll unless the finger lands on a coin
    canvas.addEventListener('touchstart', e => {
        const t = e.touches[0];
        if (coinAt(point(t))) e.preventDefault();
    }, { passive: false });

    Events.on(engine, 'collisionStart', ({ pairs }) => {
        if (!Sound.on) return;
        for (const { bodyA, bodyB } of pairs) {
            const speed = Math.hypot(bodyA.velocity.x - bodyB.velocity.x, bodyA.velocity.y - bodyB.velocity.y);
            if (speed > 2.5) Sound.clink(Math.min(bodyA.circleRadius || 999, bodyB.circleRadius || 999), speed);
        }
    });

    function toss(kinds, power) {
        if (reduced.matches) return;
        for (const body of coins.values()) {
            if (!kinds.includes(body.plugin.item.kind)) continue;
            Sleeping.set(body, false);
            Body.setVelocity(body, { x: (Math.random() - 0.5) * power, y: -power * (0.6 + Math.random() * 0.5) });
            Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.5);
        }
        wake();
    }

    // Drop the floor out, then report back once the coins are gone
    function dump(done) {
        if (reduced.matches || !coins.size) return done();
        dumping = true;
        for (const body of coins.values()) {
            Sleeping.set(body, false);
            body.collisionFilter.mask = 0;
            Body.setVelocity(body, { x: 0, y: 2 });
        }
        start();
        setTimeout(() => { done(); dumping = false; }, 650);
    }

    // Cut the tray into loose pieces for the collapse: square chunks of the bins, and every coin
    function rubble() {
        const box = canvas.getBoundingClientRect();
        const dpr = canvas.width / W;
        const pieces = [];
        const piece = (x, y, w, h, paint, round) => {
            const node = document.createElement('canvas');
            node.width = Math.ceil(w * dpr);
            node.height = Math.ceil(h * dpr);
            const c = node.getContext('2d');
            c.scale(dpr, dpr);
            paint(c);
            Object.assign(node.style, { left: `${box.left + x}px`, top: `${box.top + y}px`, width: `${w}px`, height: `${h}px` });
            pieces.push({ node, round });
        };
        draw(false);
        for (const c of CATS) {
            const { left, right } = bins[c];
            const cols = Math.max(1, Math.round((right - left) / 100));
            const rows = Math.max(1, Math.round(H / 100));
            const w = (right - left) / cols;
            const h = H / rows;
            for (let i = 0; i < cols; i++) {
                for (let j = 0; j < rows; j++) {
                    const x = left + i * w;
                    const y = j * h;
                    piece(x, y, w, h, t => t.drawImage(canvas, x * dpr, y * dpr, w * dpr, h * dpr, 0, 0, w, h), false);
                }
            }
        }
        for (const { position: p, circleRadius: r, angle, plugin } of coins.values()) {
            // A coin still in the air from the last shake falls from the top of the tray
            piece(p.x - r, Math.max(p.y - r, 0), 2 * r, 2 * r, t => paintCoin(t, r, r, r, angle, plugin.item), true);
        }
        draw();
        return pieces;
    }

    new ResizeObserver(() => {
        const { w, h } = size();
        if (w === W && h === H) return;
        layout();
        wake(4000);
        if (!reduced.matches) draw();
    }).observe(canvas);

    // Canvas text needs the font loaded first, including the file that holds the ₹ sign
    Promise.all(['600', '700', '800'].map(w => document.fonts.load(`${w} 16px "Anek Latin"`, 'a₹')))
        .then(() => { if (!frame) draw(); }, () => {});

    readColors();

    return {
        sync, dump, rubble,
        relayout() { layout(); wake(); },
        recolor() { readColors(); draw(); },
        shake(force = 1) { toss(CATS, 15 * force); },
        // A small jump, to show the coins are loose. Never while one is being held.
        hop() { if (!drag && !dumping) toss(CATS, 5); },
        crack(level) { crackLevel = level; start(); },
        cheer(kind) { toss([kind], 11); },
        highlight(id) { hoverId = id; if (!frame) draw(); },
        paintCoin,
        // Where a coin is on screen right now, so carrom can pick it up from there
        locate(id) {
            const body = coins.get(id);
            if (!body) return null;
            const box = canvas.getBoundingClientRect();
            return { x: box.left + body.position.x, y: box.top + body.position.y, r: body.circleRadius };
        },
        on(next) { handlers = { ...handlers, ...next }; }
    };
})();
