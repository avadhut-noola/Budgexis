// Night mode is a lamp. Pull its cord and let go, click it, or press Enter on it.
// Keep yanking the cord and the fuse goes (see powercut.js).
const Lamp = (() => {
    const KEY = 'budgexis:theme';
    const REST = 74;                // where the pull hangs, in px below the page edge
    const TRIGGER = 30;             // how far down counts as a pull
    const CORD = { x: 82, y: 8 };   // where the cord leaves its switch
    const FUSE = 4;                 // this many pulls...
    const FUSE_TIME = 6000;         // ...within this long blow it
    const root = document.documentElement;
    const lamp = $('lamp');
    const cord = lamp.querySelector('.cord');
    const pull = lamp.querySelector('.pull');
    const fixture = lamp.querySelector('.fixture');
    const glass = lamp.querySelector('.glass');

    const pos = { x: 0, y: REST };
    const vel = { x: 0, y: 0 };
    let grab = null;
    let frame = 0;
    let suppressClick = false;
    let pulls = [];
    let blow = () => {};

    const isNight = () => root.dataset.theme === 'night';

    function draw() {
        // The cord bows out behind the pull as it swings
        const drop = pos.y - CORD.y;
        cord.setAttribute('d', `M${CORD.x} ${CORD.y} Q${CORD.x + pos.x * 0.25 - vel.x * 1.6} ${CORD.y + drop * 0.55} ${CORD.x + pos.x} ${pos.y}`);
        pull.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${-pos.x * 0.7} ${CORD.x} 0)`);
        // The bulb rocks a little on its wire
        fixture.setAttribute('transform', `rotate(${-pos.x * 0.12 - vel.x * 0.5} 36 0)`);
    }

    function tick() {
        if (!grab) {
            vel.x = (vel.x - pos.x * 0.035) * 0.955;
            vel.y = (vel.y - (pos.y - REST) * 0.16) * 0.8;
            pos.x += vel.x;
            pos.y += vel.y;
        }
        const still = !grab && Math.abs(vel.x) + Math.abs(vel.y) + Math.abs(pos.x) + Math.abs(pos.y - REST) < 0.15;
        if (still) {
            Object.assign(pos, { x: 0, y: REST });
            Object.assign(vel, { x: 0, y: 0 });
        }
        draw();
        frame = still || grab ? 0 : requestAnimationFrame(tick);
    }

    function swing() {
        if (calm.matches) {
            Object.assign(pos, { x: 0, y: REST });
            Object.assign(vel, { x: 0, y: 0 });
            return draw();
        }
        if (!frame) frame = requestAnimationFrame(tick);
    }

    function apply(night) {
        root.dataset.theme = night ? 'night' : 'day';
        lamp.setAttribute('aria-checked', night);
        document.querySelector('meta[name="theme-color"]').content = night ? '#0F1716' : '#E4E8E0';
        Tray.recolor();
    }

    function flicker() {
        if (calm.matches || root.dataset.power === 'off') return;
        const lit = { fill: '#FFDD57' };
        const out = { fill: 'transparent' };
        glass.animate(isNight() ? [out, lit, out, lit, out] : [lit, out, lit, out, lit], { duration: 520, easing: 'steps(5)' });
    }

    /* The paper tag on the cord. It asks for a pull, then warns against yanking,
       and stays until the fuse has blown once. */
    const TAG = 'budgexis:tag';
    const tag = $('cord-tag');
    let calming = 0;
    let stage = null;
    try { stage = localStorage.getItem(TAG); } catch { /* storage refused */ }

    function write(text) { tag.querySelector('text').textContent = text; }
    function remember(next) {
        stage = next;
        try { localStorage.setItem(TAG, next); } catch { /* the tag starts over next visit */ }
    }
    function warn(last) {
        clearTimeout(calming);
        if (stage === 'blown') return;
        remember('pulled');
        write(last ? 'Last warning' : 'Don’t yank it');
        if (last) calming = setTimeout(() => write('Don’t yank it'), FUSE_TIME);
    }
    if (stage === 'pulled') write('Don’t yank it');
    tag.toggleAttribute('hidden', stage === 'blown');

    // Its job is done once the power is back, so it slips off the cord
    function dropTag() {
        if (stage !== 'blown' || tag.hasAttribute('hidden')) return;
        const gone = () => tag.setAttribute('hidden', '');
        if (calm.matches) return gone();
        tag.animate([
            { transform: 'none', opacity: 1, easing: 'cubic-bezier(.5, 0, .9, .5)' },
            { transform: 'translate(-6px, 60px) rotate(-14deg)', opacity: 1, offset: 0.6 },
            { transform: 'translate(-10px, 130px) rotate(-24deg)', opacity: 0 }
        ], { duration: 650, delay: 900, fill: 'forwards' }).finished.then(gone, gone);
    }

    function pulled() {
        const now = performance.now();
        pulls = [...pulls.filter(t => now - t < FUSE_TIME), now];
        if (root.dataset.power === 'off' || pulls.length >= FUSE) {
            pulls = [];
            clearTimeout(calming);
            if (stage !== 'blown') write('Told you');
            remember('blown');
            return blow();
        }
        set(!isNight());
        const last = pulls.length === FUSE - 1;
        if (last) setTimeout(flicker, 650);
        warn(last);
    }

    // The new theme spreads out from the bulb
    function set(night) {
        try { localStorage.setItem(KEY, night ? 'night' : 'day'); } catch { /* storage refused */ }
        Sound.click(night ? 220 : 420);
        if (calm.matches || !document.startViewTransition) return apply(night);
        const box = lamp.getBoundingClientRect();
        const x = box.left + 36;
        const y = Math.max(0, box.top + 62);
        const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        document.startViewTransition(() => apply(night)).ready.then(() => {
            root.animate(
                { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach}px at ${x}px ${y}px)`] },
                { duration: 620, easing: 'cubic-bezier(.3, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' }
            );
        }).catch(() => {});
    }

    lamp.addEventListener('pointerdown', e => {
        if (e.button) return;
        lamp.setPointerCapture(e.pointerId);
        grab = { x: e.clientX - pos.x, y: e.clientY - pos.y, moved: false };
    });
    lamp.addEventListener('pointermove', e => {
        if (!grab) return;
        const x = e.clientX - grab.x;
        const y = e.clientY - grab.y;
        if (Math.hypot(x, y - REST) > 5) grab.moved = true;
        // The cord gives less the further it is pulled
        const down = y - REST;
        pos.x = Math.max(-46, Math.min(12, x * 0.8));
        pos.y = REST + (down > 0 ? 95 * (1 - Math.exp(-down / 95)) : down * 0.3);
        draw();
    });
    function letGo(e) {
        if (!grab) return;
        const { moved } = grab;
        const far = pos.y - REST > TRIGGER;
        grab = null;
        if (moved && e.type !== 'pointercancel') {
            suppressClick = true;
            setTimeout(() => { suppressClick = false; }, 0);
            if (far) pulled();
        }
        swing();
    }
    lamp.addEventListener('pointerup', letGo);
    lamp.addEventListener('pointercancel', letGo);
    lamp.addEventListener('click', () => {
        if (suppressClick) return;
        vel.y = 13;
        vel.x = 1.6;
        pulled();
        swing();
    });

    lamp.setAttribute('aria-checked', isNight());
    draw();
    apply(isNight());

    // The light dips whenever the electricity bill changes
    const bills = () => JSON.stringify(Budget.expenses.filter(i => /electric|bijli|power bill/i.test(i.desc)).map(i => i.amount));
    let bill = bills();
    Budget.onChange(() => {
        const now = bills();
        if (now !== bill) flicker();
        bill = now;
    });

    return { apply, isNight, dropTag, onBlow(fn) { blow = fn; } };
})();
