// The coin, the power cut and going broke. None of them touch the budget.

/* Coin */
(() => {
    const body = document.querySelector('.coin-body');
    const says = $('coin-says');
    let angle = 0;
    let busy = false;

    $('coin').addEventListener('click', async () => {
        if (busy) return;
        busy = true;
        const heads = Math.random() < 0.5;
        const from = angle;
        const facing = heads ? 0 : 180;
        angle = Math.ceil((angle + 1440 - facing) / 360) * 360 + facing;
        if (!calm.matches) {
            says.textContent = 'In the air.';
            Sound.clink(14, 5);
            const lift = [0, -150, 0];
            await body.animate([
                { transform: `translateY(${lift[0]}px) rotateX(${from}deg)`, easing: 'cubic-bezier(.2, .6, .4, 1)' },
                { transform: `translateY(${lift[1]}px) rotateX(${(from + angle) / 2}deg) rotateZ(12deg)`, easing: 'cubic-bezier(.6, 0, .8, .4)' },
                { transform: `translateY(${lift[2]}px) rotateX(${angle}deg)` }
            ], { duration: 950 }).finished;
            Sound.clink(26, 8);
        }
        angle %= 360;
        body.style.transform = `rotateX(${angle}deg)`;
        says.textContent = heads ? 'Heads. Buy it.' : 'Tails. Wait a day and see if you still want it.';
        busy = false;
    });
})();

/* Power cut: the page goes dark and a torch follows the pointer */
const PowerCut = (() => {
    const dark = el('div', { className: 'dark', hidden: true });
    dark.setAttribute('aria-hidden', 'true');
    const back = el('button', { type: 'button', className: 'btn solid mode-exit', textContent: 'Power is back', hidden: true });
    document.body.append(dark, back);

    const at = { x: 0, y: 0 };
    const to = { x: 0, y: 0 };
    let frame = 0;
    let wasNight = false;

    function tick() {
        const ease = calm.matches ? 1 : 0.2;
        at.x += (to.x - at.x) * ease;
        at.y += (to.y - at.y) * ease;
        dark.style.setProperty('--x', `${at.x}px`);
        dark.style.setProperty('--y', `${at.y}px`);
        frame = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.5 ? requestAnimationFrame(tick) : 0;
    }
    function point(x, y) {
        to.x = x;
        to.y = y;
        if (!frame) frame = requestAnimationFrame(tick);
    }
    const onMove = e => point(e.clientX, e.clientY);
    const onFocus = e => {
        const r = e.target.getBoundingClientRect();
        point(r.left + r.width / 2, r.top + r.height / 2);
    };
    const onKey = e => { if (e.key === 'Escape') stop(); };

    function start(e) {
        wasNight = Lamp.isNight();
        const box = e.currentTarget.getBoundingClientRect();
        Object.assign(at, { x: box.left + box.width / 2, y: box.top });
        // A torch needs something light to shine on
        Lamp.apply(false);
        dark.hidden = back.hidden = false;
        point(at.x, at.y);
        tick();
        Toast.hide();
        Sound.click(90);
        addEventListener('pointermove', onMove);
        addEventListener('pointerdown', onMove);
        document.addEventListener('focusin', onFocus);
        addEventListener('keydown', onKey);
    }
    function stop() {
        dark.hidden = back.hidden = true;
        Lamp.apply(wasNight);
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerdown', onMove);
        document.removeEventListener('focusin', onFocus);
        removeEventListener('keydown', onKey);
        $('powercut-start').focus({ preventScroll: true });
    }
    $('powercut-start').addEventListener('click', start);
    back.addEventListener('click', stop);
    return { stop };
})();

/* Go broke: the page itself falls down and can be thrown around */
(() => {
    const { Engine, Composite, Bodies, Body, Query } = Matter;
    const STEP = 1000 / 60;
    const stage = el('div', { className: 'stage', hidden: true });
    const out = el('button', { type: 'button', className: 'btn solid mode-exit', textContent: 'Bail me out', hidden: true });
    const rubble = el('div', { className: 'rubble' });
    document.body.append(rubble, stage, out);

    let engine, pieces = [], loose = [], frame = 0, last = 0, held = null, running = false, timers = [];

    function visiblePieces() {
        return [...document.querySelectorAll('[data-falls]'), ...loose.map(p => p.node)]
            .map(node => ({ node, box: node.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 4 && box.height > 4 && box.bottom > 0 && box.top < innerHeight - 20);
    }

    async function start() {
        if (running) return;
        if (calm.matches) {
            Toast.show('Your device asks for less motion, so the page is staying up.');
            return;
        }
        running = true;
        Carrom.close();
        Toast.hide();
        scrollTo({ top: 0, behavior: 'smooth' });
        for (let i = 0; i < 60 && scrollY > 1; i++) await new Promise(r => setTimeout(r, 25));

        loose = Tray.rubble();
        rubble.replaceChildren(...loose.map(p => p.node));
        document.documentElement.classList.add('broke');
        document.querySelector('.page').inert = true;
        stage.hidden = out.hidden = false;
        out.focus({ preventScroll: true });

        engine = Engine.create({ positionIterations: 8 });
        const W = document.documentElement.clientWidth;
        const H = innerHeight;
        const wall = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.6 });
        Composite.add(engine.world, [wall(W / 2, H + 200, W * 4, 400), wall(W / 2, -200, W * 4, 400), wall(-200, H / 2, 400, H * 8), wall(W + 200, H / 2, 400, H * 8)]);

        pieces = visiblePieces().map(({ node, box }) => {
            const x = box.left + box.width / 2;
            const y = box.top + box.height / 2;
            // Shrink very wide pieces' weight so small ones can still shove them
            const feel = { restitution: 0.35, friction: 0.25, frictionAir: 0.008, density: 0.001 / Math.max(1, box.width / 200) };
            const round = loose.some(p => p.node === node && p.round);
            const body = round
                ? Bodies.circle(x, y, box.width / 2, feel)
                : Bodies.rectangle(x, y, box.width - 2, box.height - 2, feel);
            node.style.willChange = 'transform';
            return { node, body, x, y };
        });
        // Lower pieces go first, so the page gives way from the bottom up
        const order = [...pieces].sort((a, b) => b.y - a.y);
        order.forEach((p, i) => timers.push(setTimeout(() => {
            Composite.add(engine.world, p.body);
            Body.setVelocity(p.body, { x: (Math.random() - 0.5) * 9, y: -Math.random() * 5 });
            Body.setAngularVelocity(p.body, (Math.random() - 0.5) * 0.22);
            Sound.click(120 + Math.random() * 120);
        }, 200 + i * 14)));
        last = performance.now();
        frame = requestAnimationFrame(tick);
    }

    function tick(now) {
        let steps = Math.min(Math.floor((now - last) / STEP), 3);
        last = steps === 3 ? now : last + steps * STEP;
        while (steps-- > 0) {
            if (held) {
                Body.setVelocity(held.body, {
                    x: Math.max(-55, Math.min(55, (held.x + held.dx - held.body.position.x) * 0.45)),
                    y: Math.max(-55, Math.min(55, (held.y + held.dy - held.body.position.y) * 0.45))
                });
                Body.setAngularVelocity(held.body, held.body.angularVelocity * 0.9);
            }
            Engine.update(engine, STEP);
        }
        for (const { node, body, x, y } of pieces) {
            node.style.transform = `translate(${body.position.x - x}px, ${body.position.y - y}px) rotate(${body.angle}rad)`;
        }
        frame = requestAnimationFrame(tick);
    }

    stage.addEventListener('pointerdown', e => {
        const body = Query.point(pieces.map(p => p.body), { x: e.clientX, y: e.clientY }).pop();
        if (!body) return;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('holding');
        held = { body, x: e.clientX, y: e.clientY, dx: body.position.x - e.clientX, dy: body.position.y - e.clientY };
    });
    stage.addEventListener('pointermove', e => {
        if (held) { held.x = e.clientX; held.y = e.clientY; }
    });
    const drop = () => { held = null; stage.classList.remove('holding'); };
    stage.addEventListener('pointerup', drop);
    stage.addEventListener('pointercancel', drop);

    function stop() {
        if (!running || stage.hidden) return;
        cancelAnimationFrame(frame);
        timers.forEach(clearTimeout);
        timers = [];
        drop();
        stage.hidden = out.hidden = true;
        document.querySelector('.page').inert = false;
        document.documentElement.classList.add('mending');
        document.documentElement.classList.remove('broke');
        const old = loose;
        for (const { node } of pieces) {
            const from = node.style.transform || 'none';
            node.style.transform = node.style.willChange = '';
            node.animate([{ transform: from }, { transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.16, 1, .3, 1)' });
        }
        pieces = [];
        // Swap the rubble for the real tray once it is back in place
        setTimeout(() => {
            old.forEach(p => p.node.remove());
            document.documentElement.classList.remove('mending');
            running = false;
        }, 650);
        $('broke-start').focus({ preventScroll: true });
    }
    out.addEventListener('click', stop);
    addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
    addEventListener('resize', stop);
    $('broke-start').addEventListener('click', start);
})();
