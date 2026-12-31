// Connects the form, the tray and the entries list to the budget state.
const $ = id => document.getElementById(id);
const NAMES = { income: 'Income', needs: 'Needs', wants: 'Wants', savings: 'Savings' };
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/* Messages, with an optional undo */
const Toast = (() => {
    const box = $('toast');
    const [text, button] = [box.querySelector('span'), box.querySelector('button')];
    let timer = 0;
    let undo = null;

    function hide() {
        clearTimeout(timer);
        box.hidden = true;
        undo = null;
    }
    function arm() {
        clearTimeout(timer);
        timer = setTimeout(hide, undo ? 9000 : 5000);
    }
    button.addEventListener('click', () => {
        const run = undo;
        hide();
        if (run) run();
    });
    box.addEventListener('pointerenter', () => clearTimeout(timer));
    box.addEventListener('pointerleave', arm);
    box.addEventListener('focusin', () => clearTimeout(timer));
    box.addEventListener('focusout', arm);

    return {
        hide,
        show(message, onUndo = null) {
            text.textContent = message;
            undo = onUndo;
            button.hidden = !onUndo;
            box.hidden = false;
            arm();
        }
    };
})();

/* Hints that show once, ever. True the first time a name is asked for. */
const firstTime = (() => {
    const KEY = 'budgexis:hints';
    let seen = [];
    try { seen = [].concat(JSON.parse(localStorage.getItem(KEY)) || []); } catch { /* storage refused or damaged */ }
    return name => {
        if (seen.includes(name)) return false;
        seen.push(name);
        try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* it may show again next visit */ }
        return true;
    };
})();

/* Rendering */
for (const flow of document.querySelectorAll('number-flow')) {
    flow.locales = 'en-IN';
    flow.format = { style: 'currency', currency: 'INR', maximumFractionDigits: 0 };
}

function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.append(use);
    return svg;
}

function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}

function renderStanding({ income, expenses, net }) {
    $('left').update(Math.abs(net));
    $('income').update(income);
    $('expenses').update(expenses);
    $('left-word').textContent = net < 0 ? 'overspent' : 'left to place';
}

function statusFor(kind, { actual, goal }) {
    if (!goal) return null;
    const gap = Math.round(goal - actual);
    if (kind === 'savings') {
        return gap > 0 ? { text: `${formatCurrency(gap)} short` } : { text: 'Goal met', icon: 'check' };
    }
    return gap < 0 ? { text: `${formatCurrency(-gap)} over`, icon: 'alert' } : { text: `${formatCurrency(gap)} free` };
}

function renderBins({ cats }) {
    const split = Budget.split;
    for (const box of [$('bin-heads'), $('split')]) {
        box.style.setProperty('--n', split.needs);
        box.style.setProperty('--w', split.wants);
        box.style.setProperty('--s', split.savings);
    }
    for (const kind of Budget.CATS) {
        const head = document.querySelector(`.bin-head[data-kind="${kind}"]`);
        head.querySelector('[data-actual]').update(cats[kind].actual);
        head.querySelector('[data-goal]').textContent = formatCurrency(cats[kind].goal);
        head.title = `${cats[kind].percent}% of income`;
        const status = statusFor(kind, cats[kind]);
        head.querySelector('[data-status]').replaceChildren(
            ...(status ? [...(status.icon ? [icon(status.icon)] : []), status.text] : []));
        document.querySelector(`[data-share="${kind}"]`).textContent = `${split[kind]}%`;
    }
    const [first, second] = document.querySelectorAll('.divider');
    const describe = (node, now, min, max) => {
        node.setAttribute('aria-valuenow', now);
        node.setAttribute('aria-valuemin', min);
        node.setAttribute('aria-valuemax', max);
        node.setAttribute('aria-valuetext', Budget.CATS.map(c => `${c} ${split[c]}%`).join(', '));
    };
    const edge = split.needs + split.wants;
    describe(first, split.needs, Budget.MIN_SHARE, edge - Budget.MIN_SHARE);
    describe(second, edge, split.needs + Budget.MIN_SHARE, 100 - Budget.MIN_SHARE);
    $('reset-split').hidden = Budget.CATS.every(c => split[c] === Budget.DEFAULT_SPLIT[c]);
}

function renderRows() {
    const items = [...Budget.items].reverse();
    $('ledger').hidden = !items.length;
    $('ledger-empty').hidden = !!items.length;
    $('rows').replaceChildren(...items.map(item => {
        let kind;
        if (item.kind === 'income') {
            kind = el('span', { className: 'kind fixed', textContent: 'Income' });
        } else {
            const select = el('select', {}, ...Budget.CATS.map(c => el('option', { value: c, textContent: NAMES[c] })));
            select.value = item.kind;
            select.setAttribute('aria-label', `Category for ${item.desc}`);
            select.addEventListener('change', () => {
                moveEntry(item.id, select.value);
                document.querySelector(`tr[data-id="${item.id}"] select`).focus();
            });
            kind = el('span', { className: 'kind' }, select);
        }
        const remove = el('button', { type: 'button', className: 'btn quiet remove' }, icon('x'));
        remove.setAttribute('aria-label', `Remove ${item.desc}, ${formatCurrency(item.amount)}`);
        remove.addEventListener('click', () => removeEntry(item.id));

        const row = el('tr', {},
            el('td', { className: 'what', textContent: item.desc }),
            el('td', {}, kind),
            el('td', { className: 'num', textContent: formatCurrency(item.amount) }),
            el('td', {}, remove));
        row.dataset.id = item.id;
        row.dataset.kind = item.kind;
        row.setAttribute('data-falls', '');
        row.addEventListener('pointerenter', () => Tray.highlight(item.id));
        row.addEventListener('pointerleave', () => Tray.highlight(null));
        return row;
    }));
}

function renderMonth() {
    const { month, year, current } = Budget.monthLabel();
    $('current-month').textContent = `${month} ${year}`;
    $('old-month').hidden = current;
    $('old-month').querySelector('span').textContent = `These entries are from ${month}.`;
}

let savingsMet = null;

function render(reason) {
    const totals = Budget.totals();
    const empty = !Budget.items.length;
    renderMonth();
    renderStanding(totals);
    renderBins(totals);
    if (reason !== 'split') renderRows();
    $('tray-empty').hidden = !empty;
    $('tray-help').hidden = empty;
    $('carrom-start').hidden = $('clear').hidden = !Budget.expenses.length;
    $('shake').hidden = !Budget.expenses.length || calm.matches;
    if (reason === 'split') Tray.relayout();
    else Tray.sync();

    // The savings coins jump once when the goal is reached
    const met = totals.income > 0 && totals.cats.savings.actual >= totals.cats.savings.goal;
    if (met && savingsMet === false && reason !== 'split') setTimeout(() => Tray.cheer('savings'), 900);
    savingsMet = met;
}

/* Changing entries */
function moveEntry(id, kind) {
    const item = Budget.items.find(i => i.id === id);
    const from = item.kind;
    if (!Budget.move(id, kind)) return;
    Toast.show(`${item.desc} moved to ${kind}.`, () => Budget.move(id, from));
}

function removeEntry(id) {
    const item = Budget.items.find(i => i.id === id);
    const rows = [...$('rows').children];
    const index = rows.findIndex(r => r.dataset.id === String(id));
    const undo = Budget.remove(id);
    Toast.show(`${item.desc} removed.`, undo);
    const next = $('rows').children[Math.min(index, $('rows').children.length - 1)];
    (next ? next.querySelector('.remove') : $('desc')).focus({ preventScroll: true });
}

/* Entry form */
const form = $('entry');
const amount = $('amount');
const desc = $('desc');
const PLACEHOLDERS = {
    income: 'Salary, side hustle',
    needs: 'Rent, groceries, electricity',
    wants: 'Eating out, films, new shoes',
    savings: 'SIP, emergency fund, loan'
};

const kindNow = () => form.elements.kind.value;

function showError(message, field) {
    $('entry-error').hidden = !message;
    $('entry-error').textContent = message || '';
    for (const input of [desc, amount]) input.setAttribute('aria-invalid', input === field);
    if (field) field.focus();
}

function renderForm() {
    const kind = kindNow();
    desc.placeholder = PLACEHOLDERS[kind];
    $('add').textContent = kind === 'income' ? 'Add income' : `Add to ${kind}`;
    $('flip').hidden = kind !== 'wants';
}

function renderAmount() {
    const value = amount.valueAsNumber;
    const rounded = Budget.roundToTen(value);
    $('amount-clear').hidden = amount.value === '';
    $('round-hint').textContent = value > 0 && rounded !== value && rounded >= 10
        ? `Saved as ${formatCurrency(rounded)}. Amounts round to the nearest ₹10.`
        : 'Tap notes to count it out, or type it.';
}

form.addEventListener('change', renderForm);
amount.addEventListener('input', renderAmount);
amount.addEventListener('wheel', () => amount.blur(), { passive: true });
$('amount-clear').addEventListener('click', () => {
    amount.value = '';
    renderAmount();
    amount.focus();
});

form.addEventListener('submit', e => {
    e.preventDefault();
    const what = desc.value.trim();
    const value = amount.valueAsNumber;
    if (!what) return showError('Say what this entry is for.', desc);
    if (!(Budget.roundToTen(value) >= 10)) return showError('Enter an amount of ₹10 or more.', amount);
    if (Budget.roundToTen(value) > Budget.MAX_AMOUNT) return showError(`Enter an amount up to ${formatCurrency(Budget.MAX_AMOUNT)}.`, amount);
    showError('');
    Budget.add(kindNow(), what, value);
    desc.value = '';
    amount.value = '';
    renderAmount();
    desc.focus({ preventScroll: true });
});

// Tapping a note throws a copy of it at the amount
$('notes').addEventListener('click', e => {
    const note = e.target.closest('[data-note]');
    if (!note) return;
    const total = (amount.valueAsNumber || 0) + Number(note.dataset.note);
    if (total > Budget.MAX_AMOUNT) return;
    amount.value = total;
    renderAmount();
    showError('');
    Sound.click(260 + Number(note.dataset.note) / 2);
    if (calm.matches) return;
    const from = note.getBoundingClientRect();
    const to = amount.getBoundingClientRect();
    const copy = note.cloneNode(true);
    copy.classList.add('flying-note');
    copy.setAttribute('aria-hidden', 'true');
    copy.tabIndex = -1;
    copy.removeAttribute('data-falls');
    Object.assign(copy.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    $('notes').append(copy);
    const dx = to.left + 70 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    copy.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) rotate(${(Math.random() - 0.5) * 50}deg) scale(.35)`, opacity: 0 }
    ], { duration: 340, easing: 'cubic-bezier(.3, .7, .3, 1)' }).finished.finally(() => copy.remove());
});

/* Tray */
const tip = $('coin-tip');
Tray.on({
    onDrop: (id, kind) => moveEntry(id, kind),
    onPick(id) {
        const row = document.querySelector(`tr[data-id="${id}"]`);
        if (!row) return;
        row.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
        row.classList.add('picked');
        setTimeout(() => row.classList.remove('picked'), 1600);
    },
    onHover(id, p) {
        for (const row of $('rows').children) row.classList.toggle('marked', row.dataset.id === String(id));
        const item = p && Budget.items.find(i => i.id === id);
        tip.hidden = !item;
        if (!item) return;
        const { income } = Budget.totals();
        const share = income ? `, ${(item.amount / income * 100).toFixed(1)}% of income` : '';
        tip.replaceChildren(el('b', { textContent: item.desc }), `${formatCurrency(item.amount)}${share}`);
        const box = tip.parentElement;
        const x = Math.min(p.x + 16, box.clientWidth - tip.offsetWidth - 6);
        const y = p.y + 20 + tip.offsetHeight > box.clientHeight ? p.y - tip.offsetHeight - 12 : p.y + 20;
        tip.style.transform = `translate(${Math.max(6, x)}px, ${y}px)`;
    }
});

$('clear').addEventListener('click', () => {
    Tray.dump(() => Toast.show('Tray emptied.', Budget.clear()));
});
$('old-month').querySelector('button').addEventListener('click', () => {
    Tray.dump(() => Toast.show('New month started.', Budget.clear()));
});

$('sample').addEventListener('click', () => {
    const month = [
        ['income', 'Salary', 58000], ['income', 'Freelance logo', 4000],
        ['needs', 'Rent', 17000], ['savings', 'SIP', 5000], ['needs', 'Groceries', 6800],
        ['wants', 'Eating out', 4200], ['savings', 'Emergency fund', 3000], ['wants', 'New shoes', 5200],
        ['needs', 'Electricity', 1450], ['wants', 'Concert tickets', 3500], ['needs', 'Metro pass', 1200],
        ['needs', 'Phone and internet', 1180], ['wants', 'Netflix', 650], ['wants', 'Chai', 900],
        ['needs', 'Medicine', 740], ['savings', 'Goa trip', 2000]
    ];
    Budget.addAll(month.map(([kind, what, value]) => ({ kind, desc: what, amount: value })));
    Toast.show('Sample month added.', Budget.clear);
});

/* The split */
function setEdge(edge, value) {
    const { needs, wants } = Budget.split;
    const min = Budget.MIN_SHARE;
    let [a, b] = [needs, needs + wants];
    if (edge === 0) a = Math.max(min, Math.min(b - min, Math.round(value)));
    else b = Math.max(a + min, Math.min(100 - min, Math.round(value)));
    if (a === needs && b === needs + wants) return;
    Budget.setSplit({ needs: a, wants: b - a, savings: 100 - b });
}

for (const divider of document.querySelectorAll('.divider')) {
    const edge = Number(divider.dataset.edge);
    const current = () => (edge ? Budget.split.needs + Budget.split.wants : Budget.split.needs);
    divider.addEventListener('pointerdown', e => {
        if (e.button) return;
        divider.setPointerCapture(e.pointerId);
        const box = $('split').getBoundingClientRect();
        const offset = e.clientX - (box.left + box.width * current() / 100);
        const drag = ev => setEdge(edge, (ev.clientX - offset - box.left) / box.width * 100);
        const stop = () => {
            divider.removeEventListener('pointermove', drag);
            divider.removeEventListener('lostpointercapture', stop);
        };
        divider.addEventListener('pointermove', drag);
        divider.addEventListener('lostpointercapture', stop);
    });
    divider.addEventListener('keydown', e => {
        const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -5, PageUp: 5 }[e.key];
        if (e.key === 'Home') setEdge(edge, 0);
        else if (e.key === 'End') setEdge(edge, 100);
        else if (by) setEdge(edge, current() + by);
        else return;
        e.preventDefault();
    });
}
$('reset-split').addEventListener('click', () => Budget.setSplit(Budget.DEFAULT_SPLIT));

/* Header buttons */
function renderSound() {
    $('sound').setAttribute('aria-pressed', Sound.on);
    $('sound').querySelector('use').setAttribute('href', Sound.on ? '#i-sound-on' : '#i-sound-off');
}
$('sound').addEventListener('click', () => {
    Sound.toggle();
    renderSound();
});

$('pdf').addEventListener('click', async () => {
    if (!Budget.items.length) return Toast.show('Nothing to report yet. Add an entry first.');
    const button = $('pdf');
    button.disabled = true;
    try {
        await downloadPDF();
        Toast.show('Report saved to your downloads.');
    } catch {
        Toast.show('The PDF tool could not load. Check your connection and try again.');
    } finally {
        button.disabled = false;
    }
});

/* Start */
Budget.onChange(render);
form.elements.kind.value = Budget.income.length ? 'needs' : 'income';
renderForm();
renderSound();
render('load');
