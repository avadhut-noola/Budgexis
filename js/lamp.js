// Night mode is a lamp cord. Pull it down and let go, click it, or press Enter on it.
const Lamp = (() => {
    const KEY = 'budgexis:theme';
    const REST = 60;                // where the pull hangs, in px below the page edge
    const TRIGGER = 30;             // how far down counts as a pull
    const root = document.documentElement;
    const lamp = $('lamp');
    const cord = lamp.querySelector('.cord');
    const pull = lamp.querySelector('.pull');

    const pos = { x: 0, y: REST };
    const vel = { x: 0, y: 0 };
    let grab = null;
    let frame = 0;
    let suppressClick = false;

    const isNight = () => root.dataset.theme === 'night';

    function draw() {
        // The cord bows out behind the pull as it swings
        cord.setAttribute('d', `M40 0 Q${40 + pos.x * 0.25 - vel.x * 1.6} ${pos.y * 0.55} ${40 + pos.x} ${pos.y}`);
        pull.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${-pos.x * 0.7} 40 0)`);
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

    // The new theme spreads out from the lamp
    function set(night) {
        try { localStorage.setItem(KEY, night ? 'night' : 'day'); } catch { /* storage refused */ }
        Sound.click(night ? 220 : 420);
        if (calm.matches || !document.startViewTransition) return apply(night);
        const box = lamp.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = Math.max(0, box.top + REST);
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
        pos.x = Math.max(-46, Math.min(30, x * 0.8));
        pos.y = REST + (down > 0 ? 95 * (1 - Math.exp(-down / 95)) : down * 0.3);
        draw();
    });
    function letGo(e) {
        if (!grab) return;
        const { moved } = grab;
        const pulled = pos.y - REST > TRIGGER;
        grab = null;
        if (moved && e.type !== 'pointercancel') {
            suppressClick = true;
            setTimeout(() => { suppressClick = false; }, 0);
            if (pulled) set(!isNight());
        }
        swing();
    }
    lamp.addEventListener('pointerup', letGo);
    lamp.addEventListener('pointercancel', letGo);
    lamp.addEventListener('click', () => {
        if (suppressClick) return;
        vel.y = 13;
        vel.x = 1.6;
        set(!isNight());
        swing();
    });

    lamp.setAttribute('aria-checked', isNight());
    draw();
    apply(isNight());

    return { apply, isNight };
})();
