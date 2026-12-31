// Stuck on whether to buy something? The coin sits in the form while you add a want.
(() => {
    const ASK = 'Not sure you need it? Flip for it.';
    const body = document.querySelector('.coin-body');
    const says = $('coin-says');
    let angle = 0;
    let busy = false;
    let flipped = false;

    function reset() {
        if (!flipped) return;
        flipped = false;
        says.textContent = ASK;
        renderForm();
    }

    // The coin only advises. Adding the entry stays a separate step.
    function answer(heads) {
        if (kindNow() !== 'wants') return;
        flipped = true;
        if (heads) {
            says.textContent = 'Heads. Buy it.';
            renderForm();
            return;
        }
        const value = Budget.roundToTen(amount.valueAsNumber);
        says.textContent = value >= 10
            ? `Tails. Leave it a day and ${formatCurrency(value)} stays with you.`
            : 'Tails. Leave it a day and see if you still want it.';
        $('add').textContent = 'Add it anyway';
    }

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
            await body.animate([
                { transform: `translateY(0) rotateX(${from}deg)`, easing: 'cubic-bezier(.2, .6, .4, 1)' },
                { transform: `translateY(-150px) rotateX(${(from + angle) / 2}deg) rotateZ(12deg)`, easing: 'cubic-bezier(.6, 0, .8, .4)' },
                { transform: `translateY(0) rotateX(${angle}deg)` }
            ], { duration: 950 }).finished;
            Sound.clink(26, 8);
        }
        angle %= 360;
        body.style.transform = `rotateX(${angle}deg)`;
        says.textContent = ASK;
        answer(heads);
        busy = false;
    });

    // A new thing to buy needs a new flip
    desc.addEventListener('input', reset);
    form.addEventListener('change', e => { if (e.target.name === 'kind') reset(); });
    form.addEventListener('submit', () => { if (!desc.value) reset(); });
})();
