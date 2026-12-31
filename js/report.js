// The PDF report: the tray, drawn for paper, with every entry underneath.
// jsPDF and the report's fonts are fetched the first time someone asks for a report.
const downloadPDF = (() => {
    const JSPDF = {
        src: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
        integrity: 'sha384-JcnsjUPPylna1s1fvi1u12X5qjY5OL56iySh75FdtrwhO/SWXgMjoVqcKyIIWOLk',
        crossOrigin: 'anonymous'
    };
    const SITE = 'https://avadhut-noola.github.io/Budgexis/';

    // A4, in millimetres
    const PAGE = { w: 210, h: 297, margin: 18, bottom: 276 };
    const WIDTH = PAGE.w - PAGE.margin * 2;
    const HEAD = 27;                // the part of a bin that holds its figures
    const WELL = 60;                // the part that holds its coins
    const GUTTER = 1.2;
    const ROW = 6.4;
    const PT = 72 / 25.4;           // points in a millimetre

    // The day colours, whatever the page is showing, because paper is white
    const INK = '#16221F';
    const SOFT = '#465450';
    const RULE = '#B9C2B8';
    const BINS = {
        needs: { field: '#45B4D6', level: '#2D9ABD', coin: '#DFF4FB' },
        wants: { field: '#E77BB0', level: '#DB5D9A', coin: '#FDE6F0' },
        savings: { field: '#D3BE2F', level: '#BBA51B', coin: '#FBF5CC' }
    };

    function load(ready, props) {
        if (ready()) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const script = Object.assign(document.createElement('script'), props);
            script.onload = resolve;
            script.onerror = () => {
                script.remove();
                reject(new Error(`${props.src} did not load`));
            };
            document.head.append(script);
        });
    }

    /* Text. The PDF fonts hold Latin letters and ₹. Anything else, such as Hindi or
       an emoji, is drawn by the browser and placed as a small picture. */
    const PLAIN = /^[\u0020-\u007e\u00a0-\u00ff₹–—‘’“”…•−]*$/;
    const CSS_WEIGHT = { normal: 450, bold: 750 };
    let doc;
    const brush = document.createElement('canvas').getContext('2d');

    function setFont(size, style = 'normal', family = 'Anek') {
        doc.setFont(family, style);
        doc.setFontSize(size);
    }

    function brushFont(px) {
        brush.font = `${CSS_WEIGHT[doc.getFont().fontStyle]} ${px}px "Anek Latin", "Nirmala UI", sans-serif`;
    }

    function widthOf(text) {
        if (PLAIN.test(text)) return doc.getTextWidth(text);
        brushFont(100);
        return brush.measureText(text).width / 100 * doc.getFontSize() / PT;
    }

    function put(text, x, y, { align = 'left', color = INK } = {}) {
        if (PLAIN.test(text)) {
            doc.setTextColor(color);
            doc.text(text, x, y, { align });
            return;
        }
        const w = widthOf(text);
        const size = doc.getFontSize() / PT;
        const px = 96;              // canvas pixels for one line of type
        brushFont(px);
        brush.canvas.width = Math.ceil(brush.measureText(text).width);
        brush.canvas.height = px * 1.6;
        brushFont(px);
        brush.fillStyle = color;
        brush.fillText(text, 0, px * 1.15);
        const left = { left: x, center: x - w / 2, right: x - w }[align];
        doc.addImage(brush.canvas.toDataURL('image/png'), 'PNG', left, y - size * 1.15, w, size * 1.6);
    }

    function shorten(text, width) {
        if (widthOf(text) <= width) return text;
        let letters = [...text];
        while (letters.length > 1 && widthOf(`${letters.join('')}…`) > width) letters.pop();
        return `${letters.join('').trimEnd()}…`;
    }

    function wrap(text, width) {
        const lines = [];
        let line = '';
        for (const word of text.split(/\s+/)) {
            const next = line ? `${line} ${word}` : word;
            if (line && widthOf(next) > width) {
                lines.push(line);
                line = word;
            } else {
                line = next;
            }
        }
        lines.push(line);
        return lines.map(l => shorten(l, width));
    }

    // Set the largest size that fits, for amounts in narrow bins
    function fit(text, width, size, style) {
        setFont(size, style);
        const w = widthOf(text);
        if (w > width) setFont(size * width / w, style);
    }

    /* The tray, with coins dropped by the same physics as the one on screen */
    function dropCoins(items, width, radius) {
        const { Engine, Composite, Bodies } = Matter;
        const SCALE = 6;            // the physics works best with bodies tens of units wide
        const [w, h] = [width * SCALE, WELL * SCALE];
        const engine = Engine.create({ positionIterations: 10, velocityIterations: 8 });
        const wall = (x, y, ww, hh) => Bodies.rectangle(x, y, ww, hh, { isStatic: true });
        Composite.add(engine.world, [wall(w / 2, h + 100, w + 400, 200), wall(-100, 0, 200, 20000), wall(w + 100, 0, 200, 20000)]);
        const coins = [...items].sort((a, b) => b.amount - a.amount).map((item, i) => {
            const r = Math.min(radius(item), width * 0.47) * SCALE;
            // Step across the bin by the golden ratio, so coins spread without being random
            const x = r + ((i * 0.618 + 0.2) % 1) * (w - 2 * r);
            const body = Bodies.circle(x, -r - i * 60, r, { restitution: 0.2, friction: 0.2, frictionAir: 0.012 });
            return { item, body };
        });
        Composite.add(engine.world, coins.map(c => c.body));
        const steps = 420 + coins.length * 12;
        for (let i = 0; i < steps; i++) Engine.update(engine, 1000 / 60);
        return coins.map(({ item, body }) => ({
            item, x: body.position.x / SCALE, y: body.position.y / SCALE, r: body.circleRadius / SCALE
        }));
    }

    function drawCoin({ item, x, y, r }, color) {
        doc.setFillColor(color);
        doc.setDrawColor(INK);
        doc.setLineWidth(0.15);
        doc.circle(x, y, r - 0.1, 'FD');
        if (r < 1.6) return;
        if (r < 6.8) {
            setFont(Math.min(r * 2.5, 13), 'bold');
            put([...item.desc][0].toUpperCase(), x, y + r * 0.3, { align: 'center' });
            return;
        }
        const size = Math.max(6.5, Math.min(r * 0.8, 13));
        const line = size / PT * 1.1;
        setFont(size);
        const most = r > 9 ? 2 : 1;
        const lines = wrap(item.desc, r * 1.6);
        const name = lines.slice(0, most);
        if (lines.length > most) name[most - 1] = shorten(`${name[most - 1]} ${lines[most]}`, r * 1.6);
        let ty = y - (name.length - 1) * line / 2 + line * -0.15;
        for (const part of name) {
            setFont(size);
            put(part, x, ty, { align: 'center' });
            ty += line;
        }
        fit(formatCurrency(item.amount), r * 1.75, size, 'bold');
        put(formatCurrency(item.amount), x, ty, { align: 'center' });
    }

    function drawTray(top, { income, expenses, cats }) {
        // Same rule as on screen: a coin's area matches its amount, and a bin that
        // has met its goal is full to the line. The line drops if a bin is far over.
        const worst = Math.max(...Budget.CATS.map(c => (cats[c].goal > 0 ? cats[c].actual / cats[c].goal : 0)));
        const lineH = WELL * Math.max(0.15, Math.min(0.62, 0.92 / Math.max(worst, 0.01)));
        const base = income > 0 ? income : Math.max(expenses * 1.4, 1000);
        const radius = item => Math.max(1.4, Math.min(Math.sqrt(item.amount / base * WIDTH * lineH * 0.8 / Math.PI), WELL * 0.4));
        const well = top + HEAD;
        const floor = well + WELL;

        let x = PAGE.margin;
        for (const c of Budget.CATS) {
            const share = Budget.split[c];
            const full = WIDTH * share / 100;
            const left = x + (c === 'needs' ? 0 : GUTTER / 2);
            const width = full - (c === 'wants' ? GUTTER : GUTTER / 2);
            const pad = Math.min(4, width * 0.1);
            const room = width - pad * 2;
            const { actual, goal } = cats[c];

            doc.setFillColor(BINS[c].field);
            doc.rect(left, top, width, HEAD + WELL, 'F');
            if (goal > 0) {
                const level = Math.min(actual / goal * lineH, WELL);
                doc.setFillColor(BINS[c].level);
                doc.rect(left, floor - level, width, level, 'F');
                doc.setDrawColor(INK);
                doc.setLineWidth(0.35);
                doc.setLineDashPattern([0.6, 1.3], 0);
                doc.line(left + 1, floor - lineH, left + width - 1, floor - lineH);
                doc.setLineDashPattern([], 0);
            }

            const status = statusFor(c, cats[c]);
            fit(NAMES[c], room, 12, 'bold');
            put(NAMES[c], left + pad, top + 6.6);
            fit(formatCurrency(actual), room, 15, 'bold');
            put(formatCurrency(actual), left + pad, top + 13.2);
            const target = `of ${formatCurrency(goal)}${width > 30 ? ` (${share}%)` : ''}`;
            fit(target, room, 9.5);
            put(target, left + pad, top + 18);
            if (status) {
                fit(status.text, room, 9.5, 'bold');
                put(status.text, left + pad, top + 22.6);
            }

            const items = Budget.expenses.filter(i => i.kind === c);
            for (const coin of dropCoins(items, width, radius)) {
                const placed = { ...coin, x: coin.x + left, y: coin.y + well };
                // Leave out what a badly overfull bin would push over its own figures
                if (placed.y - placed.r > well) drawCoin(placed, BINS[c].coin);
            }
            x += full;
        }
        return floor;
    }

    /* Entries, in two columns that each run on to the next page if they need to */
    function drawColumn(x, width, top, groups, income) {
        let page = 1;
        let y = top;
        const next = () => {
            page++;
            if (page > doc.getNumberOfPages()) doc.addPage();
            else doc.setPage(page);
            y = PAGE.margin + 6;
        };
        const heading = (kind, total, again) => {
            setFont(12.5, 'bold');
            const sum = formatCurrency(total);
            put(again ? `${NAMES[kind]}, continued` : NAMES[kind], x, y);
            if (!again) {
                const after = x + widthOf(NAMES[kind]) + 2.2;
                put(sum, x + width, y, { align: 'right' });
                if (kind !== 'income' && income > 0) {
                    setFont(9.5);
                    put(`${(total / income * 100).toFixed(1)}% of income`, after, y, { color: SOFT });
                }
            }
            doc.setDrawColor(INK);
            doc.setLineWidth(0.4);
            doc.line(x, y + 2.2, x + width, y + 2.2);
            y += 8.2;
        };

        doc.setPage(1);
        for (const kind of groups) {
            const items = Budget.items.filter(i => i.kind === kind);
            const total = items.reduce((sum, i) => sum + i.amount, 0);
            // Keep a heading with at least two of its rows
            if (y + 8.2 + ROW * Math.min(items.length, 2) > PAGE.bottom) next();
            heading(kind, total);
            if (!items.length) {
                setFont(10.5);
                put('Nothing this month', x, y, { color: SOFT });
                y += ROW;
            }
            items.forEach((item, i) => {
                setFont(10.5);
                const amount = formatCurrency(item.amount);
                const lines = wrap(item.desc, width - widthOf(amount) - 5);
                const height = ROW + (lines.length - 1) * 4.6;
                let first = i === 0;
                if (y + height - ROW > PAGE.bottom) {
                    first = true;
                    next();
                    heading(kind, total, true);
                    setFont(10.5);
                }
                if (!first) {
                    doc.setDrawColor(RULE);
                    doc.setLineWidth(0.15);
                    doc.line(x, y - 4.4, x + width, y - 4.4);
                }
                put(amount, x + width, y, { align: 'right' });
                lines.forEach((line, n) => put(line, x, y + n * 4.6));
                y += height;
            });
            y += 6;
        }
    }

    function drawFooters() {
        const pages = doc.getNumberOfPages();
        const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
        for (let i = 1; i <= pages; i++) {
            doc.setPage(i);
            setFont(9);
            doc.setTextColor(SOFT);
            doc.textWithLink('Budgexis', PAGE.margin, PAGE.h - 11, { url: SITE });
            put(`by Avadhut Noola. Made on ${today}.`, PAGE.margin + widthOf('Budgexis '), PAGE.h - 11, { color: SOFT });
            if (pages > 1) put(`${i} of ${pages}`, PAGE.w - PAGE.margin, PAGE.h - 11, { align: 'right', color: SOFT });
        }
    }

    return async function downloadPDF() {
        await Promise.all([
            load(() => window.jspdf, JSPDF),
            load(() => typeof REPORT_FONTS !== 'undefined', { src: 'fonts/report-fonts.js' })
        ]);
        doc = new window.jspdf.jsPDF({ compress: true });
        for (const [name, family, style] of [['normal', 'Anek', 'normal'], ['bold', 'Anek', 'bold'], ['wide', 'Anek Wide', 'normal']]) {
            doc.addFileToVFS(`anek-${name}.ttf`, REPORT_FONTS[name]);
            doc.addFont(`anek-${name}.ttf`, family, style);
        }

        const { month, year } = Budget.monthLabel();
        const totals = Budget.totals();
        const { income, expenses, net } = totals;
        doc.setProperties({ title: `Budget for ${month} ${year}`, creator: 'Budgexis' });

        setFont(15, 'normal', 'Anek Wide');
        put('Budgexis', PAGE.margin, 23);
        setFont(12);
        put(`${month} ${year}`, PAGE.w - PAGE.margin, 23, { align: 'right', color: SOFT });

        const headline = `${formatCurrency(Math.abs(net))} ${net < 0 ? 'overspent' : 'left to place'}`;
        fit(headline, WIDTH, 34, 'bold');
        put(headline, PAGE.margin, 43);
        setFont(12);
        put(`${formatCurrency(income)} came in. ${formatCurrency(expenses)} is spent or saved.`, PAGE.margin, 51, { color: SOFT });

        const under = drawTray(59, totals) + 13;
        const gap = 12;
        const column = (WIDTH - gap) / 2;
        drawColumn(PAGE.margin, column, under, ['income', 'needs'], income);
        drawColumn(PAGE.margin + column + gap, column, under, ['wants', 'savings'], income);
        drawFooters();

        doc.save(`Budget-Report-${month}-${year}.pdf`);
    };
})();
