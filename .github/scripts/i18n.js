/**
 * i18n.js — مصدر الترجمة وفحص تغطيتها.
 *
 *   node .github/scripts/i18n.js extract   يكتب i18n/_source/ من الصفحات المبنية
 *   node .github/scripts/i18n.js check     تغطية كل لغة: الواجهة، والحقول، والمتون
 *   node .github/scripts/i18n.js print ui|items|<id>          المصدر مرقّماً للترجمة
 *   node .github/scripts/i18n.js import <lang> ui|items|<id> <file>
 *        يقرأ ملفاً نصّياً بصيغة «[رقم] ترجمة» (بأرقام print نفسها) ويكتبه في
 *        مكانه من i18n/<lang>…. القيمة التي تبدأ بـ { تُقرأ JSON (صيغ الجمع).
 *
 * يُشغَّل بعد البناء (npm run build): المتون تُقرأ من الصفحات المولّدة نفسها
 * لأن البصمات (data-k) تُختم فيها.
 *
 * i18n/_source/ui.json            { "نصّ إنجليزي": "أصله العربي" }   مفاتيح الواجهة
 * i18n/_source/items.json         { id: {title, summary, description} }
 * i18n/_source/body/<id>.json     { بصمة: ترميز الكتلة العربي }
 *
 * المترجَم:  i18n/<lang>.json          { ui: {...}, items: {...} }
 *            i18n/<lang>/<id>.json     { بصمة: ترميز مترجم }
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { parse } = require('node-html-parser');
const S = require('./lib/seo');

const ROOT = S.ROOT;
const I18N = path.join(ROOT, 'i18n');
const SRC = path.join(I18N, '_source');
const LANGS = ['en', 'fr', 'es', 'de', 'pt', 'tr', 'ru', 'zh', 'ja', 'hi', 'bn', 'ur', 'id'];
const FIELDS = ['title', 'summary'];

/* مفاتيح تبنيها جافاسكربت بقوالب وجموع — لا تظهر في الترميز ولا في T() */
const EXTRA = {
    'Language': 'اللغة',
    'Current language': 'اللغة الحالية',
    'Close': 'إغلاق',
    '{n} min read': 'زمن القراءة: {n} دقائق قراءة',
    '{n} min': 'زمن القراءة بلا كلمة «قراءة»: {n} دقائق',
    '{n} articles': '{n} مقال — صيغة جمع {one, other…}',
    '{n} projects': '{n} مشروع — صيغة جمع {one, other…}',
    '{list} in this topic': '{list} في هذا الموضوع',
    'Showing {n} projects.': 'عُرض {n} من المشاريع. — صيغة جمع',
    'Showing {n} articles.': 'عُرض {n} من المقالات. — صيغة جمع',
    'Done. You will hear about new {a} and {b} work.': 'تم. سيصلك جديد {a} و{b}.',
    'Done. You will hear about new {a} work.': 'تم. سيصلك جديد {a}.',
    'Done. You are still subscribed to {list}.': 'تم. ما زلت مشتركاً في {list}.',
    'This piece is available in Arabic only for now.': 'هذا المحتوى بالعربية وحدها حالياً.'
};

const readJson = (p, fallback) => {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return fallback; }
};
const writeJson = (p, data) => {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
};

function htmlFiles() {
    const out = [];
    const skip = new Set(['node_modules', '.git', 'i18n', 'assets', 'docs']);
    const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            if (e.name.startsWith('.') || skip.has(e.name)) continue;
            const abs = path.join(dir, e.name);
            if (e.isDirectory()) walk(abs);
            else if (e.name.endsWith('.html')) out.push(abs);
        }
    };
    walk(ROOT);
    return out.sort();
}

function jsFiles() {
    return [
        ...fs.readdirSync(ROOT).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, f)),
        ...fs.readdirSync(path.join(ROOT, 'js')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'js', f))
    ];
}

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/* الحقول من data/ وحدها، فتُستخرج قبل البناء أيضاً: العنوان الإنجليزي هو ما
   يشتقّ منه البناء مسار المقال الجديد، فيُترجم قبل أن يُبنى (translate.js). */
function extractItems() {
    const items = {};
    const articles = readJson(path.join(ROOT, 'data', 'articles.json'), {}).articles || [];
    const projects = readJson(path.join(ROOT, 'data', 'projects.json'), {}).projects || [];
    for (const a of articles) {
        items[a.id] = { kind: 'article', title: norm(a.title), summary: norm(a.description) };
    }
    for (const p of projects) {
        items[p.id] = { kind: 'project', title: norm(p.title), summary: norm(p.summary) };
    }
    writeJson(path.join(SRC, 'items.json'), items);
    return items;
}

/* ── الاستخراج ─────────────────────────────────────────────────────────── */
function extract() {
    const ui = {};
    const bodies = {};

    for (const file of htmlFiles()) {
        const root = parse(fs.readFileSync(file, 'utf8'), { comment: false });
        root.querySelectorAll('[data-en]').forEach((el) => {
            const en = el.getAttribute('data-en');
            if (en && !(en in ui)) ui[en] = norm(el.text);
        });
        root.querySelectorAll('[data-en-label]').forEach((el) => {
            const en = el.getAttribute('data-en-label');
            if (en && !(en in ui)) ui[en] = el.getAttribute('aria-label') || '';
        });
        root.querySelectorAll('[data-en-content]').forEach((el) => {
            const en = el.getAttribute('data-en-content');
            if (en && !(en in ui)) ui[en] = el.getAttribute('content') || '';
        });

        const shell = root.querySelector('article[data-static="1"][data-id]');
        if (shell) {
            const id = shell.getAttribute('data-id');
            const blocks = bodies[id] || (bodies[id] = {});
            shell.querySelectorAll('[data-k]').forEach((el) => {
                const k = el.getAttribute('data-k');
                if (!(k in blocks)) blocks[k] = el.innerHTML.trim();
            });
        }
    }

    // T('عربي', 'English') و t(...) و ['عربي', 'English'] في السكربتات
    const call = /\b[Tt]\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1\s*,\s*(['"])((?:\\.|(?!\3)[^\\])*)\3\s*\)/g;
    const pair = /\[\s*'([^'\n]*)'\s*,\s*'([^'\n]*)'\s*\]/g;
    const unq = (s) => s.replace(/\\(['"\\])/g, '$1');
    for (const file of jsFiles()) {
        const src = fs.readFileSync(file, 'utf8');
        for (const m of src.matchAll(call)) {
            const en = unq(m[4]);
            if (en && !(en in ui)) ui[en] = unq(m[2]);
        }
        if (/arc-carousel/.test(file)) {
            for (const m of src.matchAll(pair)) {
                if (/[\u0600-\u06FF]/.test(m[1]) && !(m[2] in ui)) ui[m[2]] = m[1];
            }
        }
    }
    Object.assign(ui, Object.fromEntries(Object.entries(EXTRA).filter(([k]) => !(k in ui))));

    const items = extractItems();

    const sorted = Object.fromEntries(Object.keys(ui).sort((a, b) => a.localeCompare(b)).map((k) => [k, ui[k]]));
    writeJson(path.join(SRC, 'ui.json'), sorted);
    fs.rmSync(path.join(SRC, 'body'), { recursive: true, force: true });
    for (const [id, blocks] of Object.entries(bodies)) writeJson(path.join(SRC, 'body', `${id}.json`), blocks);

    const nBlocks = Object.values(bodies).reduce((n, b) => n + Object.keys(b).length, 0);
    console.log(`✓ ${Object.keys(sorted).length} نصّ واجهة · ${Object.keys(items).length} عنصراً · ${nBlocks} كتلة متن في ${Object.keys(bodies).length} صفحة`);
}

/* ── الفحص ─────────────────────────────────────────────────────────────── */
function check() {
    const ui = readJson(path.join(SRC, 'ui.json'), null);
    const items = readJson(path.join(SRC, 'items.json'), null);
    if (!ui || !items) { console.error('شغّل extract أولاً.'); process.exit(1); }
    const bodyDir = path.join(SRC, 'body');
    const bodies = Object.fromEntries(fs.readdirSync(bodyDir).map((f) =>
        [f.replace(/\.json$/, ''), readJson(path.join(bodyDir, f), {})]));
    const uiKeys = Object.keys(ui);

    const rows = [];
    let gaps = 0;
    for (const L of LANGS) {
        const d = readJson(path.join(I18N, `${L}.json`), { ui: {}, items: {} });
        const missUi = L === 'en' ? [] : uiKeys.filter((k) => !(k in (d.ui || {})));
        const missItems = [];
        for (const [id, it] of Object.entries(items)) {
            for (const f of FIELDS) {
                if (it[f] && !((d.items || {})[id] || {})[f]) missItems.push(`${id.slice(0, 8)}.${f}`);
            }
        }
        let missBlocks = 0, total = 0;
        const perItem = [];
        for (const [id, blocks] of Object.entries(bodies)) {
            const t = readJson(path.join(I18N, L, `${id}.json`), {});
            const miss = Object.keys(blocks).filter((k) => !t[k]);
            total += Object.keys(blocks).length;
            missBlocks += miss.length;
            if (miss.length) perItem.push(`${id.slice(0, 8)}:${miss.length}`);
        }
        gaps += missUi.length + missItems.length + missBlocks;
        rows.push({ L, missUi, missItems, missBlocks, total, perItem });
    }

    console.log('\nاللغة  الواجهة        الحقول         المتن');
    for (const r of rows) {
        const u = r.L === 'en' ? '—'.padEnd(13) : `${uiKeys.length - r.missUi.length}/${uiKeys.length}`.padEnd(13);
        const fields = Object.values(items).reduce((n, it) => n + FIELDS.filter((f) => it[f]).length, 0);
        const i = `${fields - r.missItems.length}/${fields}`.padEnd(13);
        const b = `${r.total - r.missBlocks}/${r.total}`;
        console.log(`${r.L.padEnd(6)} ${u}  ${i}  ${b}${r.perItem.length ? '   ناقص: ' + r.perItem.join(' ') : ''}`);
    }
    if (process.argv.includes('--verbose')) {
        for (const r of rows) {
            if (r.missUi.length) console.log(`\n${r.L} ui:\n  ` + r.missUi.join('\n  '));
            if (r.missItems.length) console.log(`\n${r.L} items: ` + r.missItems.join(' '));
        }
    }
    console.log(gaps ? `\n${gaps} ترجمةً ناقصة — ما نقص يظهر بأصله (الإنجليزية للواجهة، العربية للمحتوى).` : '\n✓ كل اللغات مكتملة.');
    if (process.argv.includes('--strict') && gaps) process.exit(1);
}

/* ── الترقيم: وحدات المصدر بترتيب ثابت ─────────────────────────────────── */
function units(what) {
    if (what === 'ui') {
        const ui = readJson(path.join(SRC, 'ui.json'), {});
        return Object.keys(ui).map((k) => ({ key: k, show: `${k}   ⟵ ${ui[k]}` }));
    }
    if (what === 'items') {
        const items = readJson(path.join(SRC, 'items.json'), {});
        const out = [];
        for (const [id, it] of Object.entries(items)) {
            for (const f of FIELDS) if (it[f]) out.push({ key: [id, f], show: `(${it.kind} ${f}) ${it[f]}` });
        }
        return out;
    }
    const body = readJson(path.join(SRC, 'body', `${what}.json`), null);
    if (!body) { console.error(`لا مصدر للمتن ${what}`); process.exit(1); }
    return Object.entries(body).map(([k, html]) => ({ key: k, show: html }));
}

function print(what) {
    units(what).forEach((u, i) => console.log(`[${i + 1}] ${u.show}`));
}

function importFile(L, what, file) {
    const list = units(what);
    const text = fs.readFileSync(file, 'utf8');
    const parts = text.split(/^\[(\d+)\] ?/m);
    const got = new Map();
    for (let i = 1; i < parts.length; i += 2) {
        let v = parts[i + 1].trim();
        // { … } صيغ جمع، و"…" نصّ يبدأ أو ينتهي بمسافة
        if (v.startsWith('{"') || (v.startsWith('"') && v.endsWith('"'))) { try { v = JSON.parse(v); } catch (e) { console.error(`[${parts[i]}] JSON: ${e.message}`); process.exit(1); } }
        got.set(Number(parts[i]), v);
    }
    const missing = list.map((_, i) => i + 1).filter((n) => !got.has(n));
    const extra = [...got.keys()].filter((n) => n < 1 || n > list.length);
    if (extra.length) { console.error(`أرقام خارج المصدر: ${extra.join(' ')}`); process.exit(1); }

    if (what === 'ui' || what === 'items') {
        const p = path.join(I18N, `${L}.json`);
        const d = readJson(p, { ui: {}, items: {} });
        d.ui = d.ui || {}; d.items = d.items || {};
        list.forEach((u, i) => {
            if (!got.has(i + 1)) return;
            if (what === 'ui') d.ui[u.key] = got.get(i + 1);
            else (d.items[u.key[0]] || (d.items[u.key[0]] = {}))[u.key[1]] = got.get(i + 1);
        });
        if (what === 'ui') d.ui = Object.fromEntries(Object.keys(d.ui).sort((a, b) => a.localeCompare(b)).map((k) => [k, d.ui[k]]));
        writeJson(p, { ui: d.ui, items: d.items });
    } else {
        const p = path.join(I18N, L, `${what}.json`);
        const d = readJson(p, {});
        list.forEach((u, i) => { if (got.has(i + 1)) d[u.key] = got.get(i + 1); });
        writeJson(p, d);
    }
    console.log(`✓ ${L} ${what}: ${got.size}/${list.length}${missing.length ? ` — ناقص: ${missing.join(' ')}` : ''}`);
}

module.exports = { I18N, SRC, LANGS, FIELDS, readJson, writeJson, extractItems, units };

if (require.main === module) {
    const cmd = process.argv[2];
    if (cmd === 'extract') extract();
    else if (cmd === 'check') check();
    else if (cmd === 'print') print(process.argv[3]);
    else if (cmd === 'import') importFile(process.argv[3], process.argv[4], process.argv[5]);
    else { console.log('node .github/scripts/i18n.js extract | check [--verbose] [--strict] | print <what> | import <lang> <what> <file>'); process.exit(1); }
}
