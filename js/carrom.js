// Carrom with your expenses. It plays on copies, so the budget never changes.
const Carrom = (() => {
    const { Engine, Composite, Bodies, Body, Events } = Matter;
    const POCKET = 27;
    const STRIKER = 19;
    const MAX_PULL = 130;
    const MAX_MEN = 24;
    const STEP = 1000 / 120;

    const box = $('tray-box');
    const board = el('div', { className: 'carrom', hidden: true });
    const canvas = el('canvas', { tabIndex: 0 });
    const score = el('p', { className: 'carrom-score' });
    score.setAttribute('role', 'status');
    const quit = el('button', { type: 'button', className: 'btn', textContent: 'Back to the budget' });
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Carrom board. Left and right arrows aim, up and down set power, space shoots.');
    board.append(canvas, el('div', { className: 'carrom-bar' }, score, quit));
    box.append(board);
    const ctx = canvas.getContext('2d');

    let engine, men, striker, W, H, frame = 0, last = 0;
    let aim = null;                 // { x, y } pull in px, pointing back from the shot
    let strikes = 0, shooting = false, fading = [];
    let css = {};

    const pockets = () => [[POCKET, POCKET], [W - POCKET, POCKET], [POCKET, H - POCKET], [W - POCKET, H - POCKET]];
    const home = () => ({ x: W / 2, y: H - Math.max(58, H * 0.14) });

    function open() {
        const items = Budget.expenses;
        if (!items.length) {
            Toast.show('Add a few expenses first. They are the carrom men.');
            return;
        }
        Toast.hide();
        board.hidden = false;
        for (const node of box.children) if (node !== board) node.inert = true;
        box.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
        setup([...items].sort((a, b) => b.amount - a.amount).slice(0, MAX_MEN));
        canvas.focus({ preventScroll: true });
    }

    function setup(items) {
        W = canvas.offsetWidth;
        H = canvas.offsetHeight;
        const dpr = Math.min(devicePixelRatio || 1, 2);
        canvas.width = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const style = getComputedStyle(document.documentElement);
        css = Object.fromEntries(['ink', 'raised', 'ground', 'rule'].map(k => [k, style.getPropertyValue(`--${k}`).trim()]));

        engine = Engine.create({ gravity: { x: 0, y: 0 }, positionIterations: 8 });
        const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, restitution: 0.8, friction: 0 });
        Composite.add(engine.world, [
            wall(W / 2, -100, W + 400, 200), wall(W / 2, H + 100, W + 400, 200),
            wall(-100, H / 2, 200, H + 400), wall(W + 100, H / 2, 200, H + 400)
        ]);
        const man = { restitution: 0.88, friction: 0, frictionStatic: 0, frictionAir: 0.011 };

        // Pack the men into rings around the centre
        const unit = Math.min(1, W / 620);
        const top = items[0].amount;
        const size = item => (13 + 13 * Math.sqrt(item.amount / top)) * unit;
        const placed = [];
        men = items.map(item => {
            const r = size(item);
            let spot = { x: W / 2, y: H * 0.42 };
            for (let i = 0; i < 1200; i++) {
                const d = 2.6 * Math.sqrt(i) * unit;
                const x = W / 2 + d * Math.cos(i * 2.4);
                const y = H * 0.42 + d * Math.sin(i * 2.4);
                if (placed.every(p => Math.hypot(p.x - x, p.y - y) > p.r + r + 0.5)) { spot = { x, y }; break; }
            }
            placed.push({ ...spot, r });
            const body = Bodies.circle(spot.x, spot.y, r, man);
            body.plugin = { item };
            return body;
        });
        striker = Bodies.circle(home().x, home().y, STRIKER * Math.max(unit, 0.8), { ...man, density: 0.0022 });
        Composite.add(engine.world, [...men, striker]);
        Events.on(engine, 'collisionStart', ({ pairs }) => {
            for (const { bodyA, bodyB } of pairs) {
                const speed = Math.hypot(bodyA.velocity.x - bodyB.velocity.x, bodyA.velocity.y - bodyB.velocity.y);
                if (speed > 1) Sound.clink(Math.min(bodyA.circleRadius || 999, bodyB.circleRadius || 999), speed);
            }
        });
        aim = null;
        strikes = 0;
        shooting = false;
        fading = [];
        score.textContent = 'Pull back from the striker and let go.';
        run();
    }

    function run() {
        if (frame) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
    }

    function tick(now) {
        let steps = Math.min(Math.floor((now - last) / STEP), 6);
        last = steps === 6 ? now : last + steps * STEP;
        while (steps-- > 0) {
            Engine.update(engine, STEP);
            pot();
        }
        fading = fading.filter(f => (f.life -= 0.08) > 0);
        const moving = [striker, ...men].some(b => b.speed > 0.12);
        if (shooting && !moving) nextTurn();
        draw();
        frame = shooting || moving || fading.length ? requestAnimationFrame(tick) : 0;
    }

    function pot() {
        for (const [x, y] of pockets()) {
            for (const body of [striker, ...men]) {
                if (Math.hypot(body.position.x - x, body.position.y - y) > POCKET * 0.95) continue;
                if (body === striker) {
                    Body.setPosition(striker, { x: W / 2, y: H + 5000 });
                    Body.setVelocity(striker, { x: 0, y: 0 });
                    score.textContent = 'Foul. The striker went in.';
                    continue;
                }
                men.splice(men.indexOf(body), 1);
                Composite.remove(engine.world, body);
                fading.push({ x, y, r: body.circleRadius, item: body.plugin.item, life: 1 });
                score.textContent = `Pocketed ${body.plugin.item.desc}, ${formatCurrency(body.plugin.item.amount)}. If only.`;
            }
        }
    }

    function nextTurn() {
        shooting = false;
        // Wait for a clear baseline spot so the striker does not land on a man
        const start = home();
        const free = x => men.every(m => Math.hypot(m.position.x - x, m.position.y - start.y) > m.circleRadius + striker.circleRadius + 1);
        let x = start.x;
        for (let d = 0; d < W / 3 && !free(x); d += 4) x = free(start.x + d) ? start.x + d : start.x - d;
        Body.setPosition(striker, { x, y: start.y });
        Body.setVelocity(striker, { x: 0, y: 0 });
        men.forEach(m => Body.setVelocity(m, { x: 0, y: 0 }));
        if (!men.length) score.textContent = `Board cleared in ${strikes} ${strikes === 1 ? 'strike' : 'strikes'}. You still owe the rent.`;
    }

    function shoot() {
        const power = Math.min(Math.hypot(aim.x, aim.y), MAX_PULL);
        if (power < 8 || !men.length) { aim = null; draw(); return; }
        const angle = Math.atan2(aim.y, aim.x);
        const speed = power / MAX_PULL * 24;
        Body.setVelocity(striker, { x: -Math.cos(angle) * speed, y: -Math.sin(angle) * speed });
        strikes++;
        score.textContent = `Strike ${strikes}. ${men.length} left on the board.`;
        aim = null;
        shooting = true;
        run();
    }

    function draw() {
        ctx.fillStyle = css.raised;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = css.ink;
        ctx.lineWidth = 1.5;
        const inset = POCKET * 2 + 8;
        const y = home().y;
        ctx.beginPath();
        ctx.arc(W / 2, H * 0.42, Math.min(W, H) * 0.2, 0, Math.PI * 2);
        for (const line of [y - 24, y + 24]) { ctx.moveTo(inset, line); ctx.lineTo(W - inset, line); }
        ctx.stroke();
        ctx.fillStyle = css.ink;
        for (const [px, py] of pockets()) { ctx.beginPath(); ctx.arc(px, py, POCKET, 0, Math.PI * 2); ctx.fill(); }

        for (const f of fading) {
            ctx.globalAlpha = f.life;
            Tray.paintCoin(ctx, f.x, f.y, Math.max(f.r * f.life, 1), 0, f.item);
            ctx.globalAlpha = 1;
        }
        for (const m of men) Tray.paintCoin(ctx, m.position.x, m.position.y, m.circleRadius, 0, m.plugin.item, true);

        const s = striker.position;
        if (aim) {
            const power = Math.min(Math.hypot(aim.x, aim.y), MAX_PULL);
            const angle = Math.atan2(aim.y, aim.x);
            ctx.lineCap = 'round';
            ctx.lineWidth = 3;
            ctx.setLineDash([1, 9]);
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - Math.cos(angle) * power * 2.4, s.y - Math.sin(angle) * power * 2.4);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x + Math.cos(angle) * power * 0.5, s.y + Math.sin(angle) * power * 0.5);
            ctx.stroke();
        }
        ctx.fillStyle = css.ink;
        ctx.beginPath();
        ctx.arc(s.x, s.y, striker.circleRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = css.raised;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, striker.circleRadius * 0.6, 0, Math.PI * 2);
        ctx.stroke();
    }

    let from = null;
    canvas.addEventListener('pointerdown', e => {
        if (shooting || e.button) return;
        canvas.setPointerCapture(e.pointerId);
        from = { x: e.clientX, y: e.clientY };
    });
    canvas.addEventListener('pointermove', e => {
        if (!from) return;
        aim = { x: e.clientX - from.x, y: e.clientY - from.y };
        draw();
    });
    canvas.addEventListener('pointerup', () => {
        if (!from) return;
        from = null;
        if (aim) shoot();
    });
    canvas.addEventListener('pointercancel', () => { from = null; aim = null; draw(); });
    canvas.addEventListener('keydown', e => {
        const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        const power = { ArrowUp: 1, ArrowDown: -1 }[e.key];
        if (!turn && !power && e.key !== ' ') return;
        e.preventDefault();
        if (shooting) return;
        if (!aim) aim = { x: 0, y: 80 };
        let angle = Math.atan2(aim.y, aim.x);
        let length = Math.min(Math.hypot(aim.x, aim.y), MAX_PULL);
        if (e.key === ' ') return shoot();
        if (turn) angle += turn * 0.05;
        if (power) length = Math.max(15, Math.min(MAX_PULL, length + power * 10));
        aim = { x: Math.cos(angle) * length, y: Math.sin(angle) * length };
        draw();
    });

    function close() {
        if (board.hidden) return;
        cancelAnimationFrame(frame);
        frame = 0;
        board.hidden = true;
        for (const node of box.children) node.inert = false;
        $('carrom-start').focus({ preventScroll: true });
    }
    quit.addEventListener('click', close);
    board.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    addEventListener('resize', () => { if (!board.hidden && canvas.offsetWidth !== W) close(); });
    $('carrom-start').addEventListener('click', open);

    return { close };
})();
