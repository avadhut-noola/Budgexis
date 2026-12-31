// Budget state: entries, the split, totals, and saving to this browser.
// Everything else on the page reads from here and calls Budget.onChange.
const Budget = (() => {
    const KEY = 'budgexis:v1';
    const CATS = ['needs', 'wants', 'savings'];
    const DEFAULT_SPLIT = { needs: 50, wants: 30, savings: 20 };
    const MAX_AMOUNT = 999999990;
    const MIN_SHARE = 10;

    const listeners = [];
    let nextId = 1;
    let state = blank();

    function monthKey(date = new Date()) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    }

    function blank() {
        return { month: monthKey(), items: [], split: { ...DEFAULT_SPLIT } };
    }

    function validSplit(s) {
        return s && CATS.every(c => Number.isInteger(s[c]) && s[c] >= MIN_SHARE)
            && CATS.reduce((sum, c) => sum + s[c], 0) === 100;
    }

    // Saved data may be old or hand-edited, so keep only entries that make sense
    function load() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY));
            if (!raw || !Array.isArray(raw.items)) return;
            const items = raw.items.filter(i => i && typeof i.desc === 'string' && i.desc
                && Number.isFinite(i.amount) && i.amount >= 10 && i.amount <= MAX_AMOUNT
                && (i.kind === 'income' || CATS.includes(i.kind)));
            state = {
                month: /^\d{4}-\d{2}$/.test(raw.month) ? raw.month : monthKey(),
                items: items.map(({ desc, amount, kind }) => ({ id: nextId++, desc, amount, kind })),
                split: validSplit(raw.split) ? { ...raw.split } : { ...DEFAULT_SPLIT }
            };
            if (!state.items.length) state.month = monthKey();
        } catch {
            state = blank();
        }
    }

    function changed(reason) {
        try {
            localStorage.setItem(KEY, JSON.stringify(state));
        } catch {
            // Private windows can refuse storage. The page still works for this visit.
        }
        listeners.forEach(fn => fn(reason));
    }

    function roundToTen(amount) {
        return Math.round(amount / 10) * 10;
    }

    function add(kind, desc, amount) {
        addAll([{ kind, desc, amount }]);
    }

    function addAll(entries) {
        if (!state.items.length) state.month = monthKey();
        for (const { kind, desc, amount } of entries) {
            state.items.push({ id: nextId++, kind, desc, amount: roundToTen(amount) });
        }
        changed('add');
    }

    // Returns a function that puts the entry back where it was
    function remove(id) {
        const index = state.items.findIndex(i => i.id === id);
        if (index < 0) return () => {};
        const [item] = state.items.splice(index, 1);
        changed('remove');
        return () => {
            state.items.splice(Math.min(index, state.items.length), 0, item);
            changed('restore');
        };
    }

    function move(id, kind) {
        const item = state.items.find(i => i.id === id);
        if (!item || item.kind === 'income' || !CATS.includes(kind) || item.kind === kind) return false;
        item.kind = kind;
        changed('move');
        return true;
    }

    // Returns a function that brings the whole month back
    function clear() {
        const before = { month: state.month, items: state.items };
        state.items = [];
        state.month = monthKey();
        changed('clear');
        return () => {
            state.items = before.items.concat(state.items);
            state.month = before.month;
            changed('restore');
        };
    }

    function setSplit(split) {
        if (!validSplit(split)) return;
        state.split = { ...split };
        changed('split');
    }

    function totals() {
        const sum = kind => state.items.reduce((t, i) => (i.kind === kind ? t + i.amount : t), 0);
        const income = sum('income');
        const cats = {};
        let expenses = 0;
        for (const c of CATS) {
            const actual = sum(c);
            const goal = income * state.split[c] / 100;
            expenses += actual;
            cats[c] = {
                actual,
                goal,
                share: state.split[c],
                percent: income > 0 ? Number((actual / income * 100).toFixed(1)) : 0
            };
        }
        return { income, expenses, net: income - expenses, cats };
    }

    function monthLabel() {
        const [y, m] = state.month.split('-').map(Number);
        const date = new Date(y, m - 1, 1);
        return {
            month: date.toLocaleString('en-IN', { month: 'long' }),
            year: y,
            current: state.month === monthKey()
        };
    }

    load();

    return {
        CATS, DEFAULT_SPLIT, MIN_SHARE, MAX_AMOUNT,
        add, addAll, remove, move, clear, setSplit, totals, monthLabel, roundToTen,
        onChange: fn => listeners.push(fn),
        get items() { return state.items; },
        get income() { return state.items.filter(i => i.kind === 'income'); },
        get expenses() { return state.items.filter(i => i.kind !== 'income'); },
        get split() { return state.split; }
    };
})();

function formatCurrency(amount) {
    const rounded = Math.round(amount);
    return `${rounded < 0 ? '−' : ''}₹${Math.abs(rounded).toLocaleString('en-IN')}`;
}
