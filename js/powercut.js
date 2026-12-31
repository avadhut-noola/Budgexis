// Power cut. Yank the lamp cord too many times and the fuse goes: the page is dark
// and a torch follows the pointer. The button, Escape or the cord brings the power back.
(() => {
    const root = document.documentElement;
    const dark = el('div', { className: 'dark', hidden: true });
    dark.setAttribute('aria-hidden', 'true');
    const back = el('button', { type: 'button', className: 'btn solid mode-exit', textContent: 'Fix the fuse', hidden: true });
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
    const onKey = e => { if (e.key === 'Escape') fix(); };

    function cut() {
        wasNight = Lamp.isNight();
        const box = $('lamp').getBoundingClientRect();
        Object.assign(at, { x: box.left + 36, y: box.top + 62 });
        // A torch needs something light to shine on
        Lamp.apply(false);
        root.dataset.power = 'off';
        dark.hidden = back.hidden = false;
        point(at.x, at.y);
        Toast.show('You blew the fuse. Here is a torch.');
        Sound.click(90);
        addEventListener('pointermove', onMove);
        addEventListener('pointerdown', onMove);
        document.addEventListener('focusin', onFocus);
        addEventListener('keydown', onKey);
    }
    function fix() {
        dark.hidden = back.hidden = true;
        delete root.dataset.power;
        Lamp.apply(wasNight);
        Lamp.dropTag();
        Toast.hide();
        Sound.click(420);
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerdown', onMove);
        document.removeEventListener('focusin', onFocus);
        removeEventListener('keydown', onKey);
        $('lamp').focus({ preventScroll: true });
    }
    Lamp.onBlow(() => (root.dataset.power === 'off' ? fix() : cut()));
    back.addEventListener('click', fix);
})();
