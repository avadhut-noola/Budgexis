// Coin sounds, made with Web Audio. Off until someone turns them on.
const Sound = (() => {
    const KEY = 'budgexis:sound';
    let ctx = null;
    let last = 0;
    let on = false;

    try { on = localStorage.getItem(KEY) === 'on'; } catch { /* storage refused */ }

    function ready() {
        if (!on) return false;
        // Browsers only allow audio after a click or key press
        if (!ctx) {
            if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
            ctx = new AudioContext();
        }
        if (ctx.state === 'suspended') ctx.resume();
        return true;
    }

    function tone(freq, gain, length, type = 'sine') {
        const osc = ctx.createOscillator();
        const amp = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        amp.gain.setValueAtTime(gain, ctx.currentTime);
        amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + length);
        osc.connect(amp).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + length);
    }

    // Bigger coins ring lower, harder hits ring louder
    function clink(radius, speed) {
        const now = performance.now();
        if (now - last < 35 || !ready()) return;
        last = now;
        const base = 5200 / Math.sqrt(Math.max(radius, 8));
        const gain = Math.min(speed / 60, 0.12);
        tone(base, gain, 0.18);
        tone(base * 2.76, gain * 0.5, 0.1);
    }

    function click(freq = 320) {
        if (ready()) tone(freq, 0.1, 0.05, 'triangle');
    }

    function toggle() {
        on = !on;
        try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage refused */ }
        if (on) clink(24, 6);
        return on;
    }

    return { clink, click, toggle, get on() { return on; } };
})();
