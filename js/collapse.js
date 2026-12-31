// Shaking the tray. Each shake in a row is harder than the last, and the page only
// takes so much: the fourth one brings it down. The pieces can be thrown around.
(() => {
    const { Engine, Composite, Bodies, Body, Query } = Matter;
    const STEP = 1000 / 60;
    const stage = el('div', { className: 'stage', hidden: true });
    const out = el('button', { type: 'button', className: 'btn solid mode-exit', textContent: 'Put it back together', hidden: true });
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
        hang.classList.remove('tagged');
        shaker.focus({ preventScroll: true });
    }
    out.addEventListener('click', stop);
    addEventListener('keydown', e => { if (e.key === 'Escape') stop(); });
    addEventListener('resize', stop);

    /* The build-up */
    const LABELS = ['Shake', 'Shake harder', 'Harder still', 'One more and it breaks'];
    const CALM_AFTER = 4000;
    const shaker = $('shake');
    const hang = $('hang');
    const page = document.querySelector('.page');
    let shakes = 0, calming = 0;

    /* The first press. Shake is a paper tag that swings now and then, with a hop
       from the coins, until someone presses it. It stays paper until the page breaks. */
    const TAG = 'budgexis:shake';
    let invites = 3;
    let broken = false;
    try { broken = localStorage.getItem(TAG) === 'broken'; } catch { /* storage refused */ }
    if (!broken && !calm.matches) {
        LABELS[0] = 'Shake me';
        hang.classList.add('tagged');
        shaker.textContent = LABELS[0];
        const timer = setInterval(() => {
            if (!invites) return clearInterval(timer);
            // Wait while the tag is off screen or the person is in the middle of something
            const box = shaker.getBoundingClientRect();
            const busy = running || document.hidden || !box.width || box.top > innerHeight || box.bottom < 0
                || document.activeElement.matches('input[type="text"], input[type="number"]');
            if (busy) return;
            invites--;
            hang.animate([0, 13, -10, 7, -5, 2, 0].map(deg => ({ transform: `rotate(${deg}deg)` })), { duration: 1300, easing: 'ease-in-out' });
            Tray.hop();
        }, 5000);
    }
    function retire() {
        if (broken) return;
        broken = true;
        LABELS[0] = 'Shake';
        try { localStorage.setItem(TAG, 'broken'); } catch { /* the tag is back next visit */ }
    }

    function level(n) {
        const root = document.documentElement;
        if (!n && shakes === LABELS.length - 1) {
            root.classList.add('settling');
            setTimeout(() => root.classList.remove('settling'), 500);
        }
        shakes = n;
        shaker.textContent = LABELS[n];
        // Each shake cracks the tray a little further. Left alone, it heals.
        Tray.crack(n);
        // After the third shake the page hangs loose, so the fourth is no surprise
        root.classList.toggle('loose', n === LABELS.length - 1);
    }

    shaker.addEventListener('click', () => {
        if (running || calm.matches) return;
        invites = 0;
        clearTimeout(calming);
        if (shakes === LABELS.length - 1) {
            retire();
            level(0);
            document.documentElement.classList.remove('settling');
            start();
            return;
        }
        Tray.shake(1 + shakes * 0.2);
        const jolt = [0, 3, 8][shakes];
        if (jolt) {
            const target = shakes === 1 ? $('tray-box') : page;
            target.animate([0, 1, -0.8, 0.6, -0.4, 0.2, 0].map(k => ({
                transform: `translate(${k * jolt}px, ${-Math.abs(k) * jolt / 2}px) rotate(${k * jolt * 0.06}deg)`
            })), { duration: 420, easing: 'ease-out' });
            Sound.click(90 - shakes * 15);
        }
        level(shakes + 1);
        calming = setTimeout(() => level(0), CALM_AFTER);
    });

    // Hang each part at its own slight angle
    document.querySelectorAll('[data-falls]').forEach((node, i) => {
        node.style.setProperty('--tilt', `${[1.6, -1.1, 0.8, -1.9, 1.2, -0.7][i % 6]}deg`);
    });
})();
