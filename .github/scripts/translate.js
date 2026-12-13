/**
 * translate.js — ترجمة آلية لما ينقص من الترجمات عبر Gemini API، بمفتاح السرّ
 * AIAPI (من Google AI Studio).
 *
 *   node .github/scripts/translate.js items   قبل البناء: العناوين والملخّصات،
 *        ومعها مسار إنجليزي قصير لكل مقال أو مشروع جديد (يقرؤه build-site.js)
 *   node .github/scripts/translate.js rest    بعد البناء و«i18n.js extract»:
 *        نصوص الواجهة ومتون المقالات والمشاريع
 *   node .github/scripts/translate.js all     الاثنان (حين لا يلزم بناء بينهما)
 *   … --dry   يعدّ ما ينقص ولا يتّصل بأحد
 *   node .github/scripts/translate.js prompt ja   يطبع التعليمات المرسلة للّغة
 *
 * معايير الترجمة كلها في i18n/GUIDE.md: يُعدَّل هناك لا هنا.
 *
 * لا يترجم إلا الناقص: المتن مفتاحه بصمة نصّه العربي، فالكتلة المعدَّلة كتلة
 * جديدة؛ والعنوان والملخّص تُحفظ بصمة أصلهما في i18n/_state.json فإن تغيّر
 * الأصل في Notion أُعيدت ترجمتهما. ما ترجمته يدٌ ولا سجلّ له يُعدّ صحيحاً.
 *
 * الإنجليزية أولاً من العربية، ثم البقية من العربية والإنجليزية معاً مرجعاً.
 * كل ترجمة تُفحص قبل أن تُكتب (الوسوم نفسها، والمتغيّرات نفسها)، وما لا
 * يجتاز يُعاد مرّةً ثم يُترك ناقصاً: الناقص يظهر بأصله، ولا يظهر خطأ.
 *
 * لا يُفشل سير العمل أبداً: نشر المقال لا يتوقّف لأن الترجمة تعثّرت.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const I = require('./i18n');

const STATE = path.join(I.I18N, '_state.json');
const CHUNK = 70;          // كتل المتن في الطلب الواحد
const PARALLEL = 2;        // لغات تُترجم في الوقت نفسه (حدود الطلبات في الدقيقة)
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,4}$/;

/* ── معايير الترجمة: i18n/GUIDE.md ────────────────────────────────────────
   الدليل ملفّ يُعدَّل بلا لمس للسكربت: أسلوب الكاتب، والقواعد الذهبية، والمسرد،
   والوسوم، وقائمة الفحص الأخيرة، ثم ملاحظة لكل لغة. يُرسل منه العامّ كلّه
   وملاحظة اللغة المطلوبة وحدها. */
const NAMES = {
    en: 'English', fr: 'French', es: 'Spanish', de: 'German', pt: 'Portuguese (Brazil)',
    tr: 'Turkish', ru: 'Russian', zh: 'Simplified Chinese', ja: 'Japanese', hi: 'Hindi',
    bn: 'Bengali (Bangladesh)', ur: 'Urdu', id: 'Indonesian'
};
const GUIDE_FILE = path.join(I.I18N, 'GUIDE.md');

function guideFor(L) {
    const md = fs.readFileSync(GUIDE_FILE, 'utf8').replace(/<!--[\s\S]*?-->/g, '').trim();
    const [general, notes = ''] = md.split(/^## Language notes\s*$/m);
    const own = (notes.split(/^### /m).find((b) => b.split(/\s/)[0] === L) || '').replace(/^\S+\s*/, '').trim();
    if (!own) throw new Error(`لا ملاحظة للّغة ${L} في i18n/GUIDE.md`);
    return { general: general.trim(), own };
}

/* ما استقرّ عليه الموقع في هذه اللغة: أسماء الأقسام وعناوين المقالات والمشاريع،
   فيُحال إليها بالصيغة نفسها حين يذكرها نصّ آخر. */
const SITE_UI = ['Dhura', 'Ban', 'Dhura — Projects', 'Ban — Writing', 'Dhura projects', 'Ban articles', 'Home', 'About me', 'Contact'];
function siteTerms(L, skip = new Set()) {
    const d = loadLang(L);
    const items = I.readJson(path.join(I.SRC, 'items.json'), {});
    const rows = [];
    if (L !== 'en') for (const k of SITE_UI) if (typeof d.ui[k] === 'string') rows.push(`${k} → ${d.ui[k]}`);
    for (const [id, it] of Object.entries(items)) {
        const t = (d.items[id] || {}).title;
        if (t && it.title && !skip.has(id)) rows.push(`«${it.title}» → ${t}`);
    }
    return rows.length ? rows.map((r) => `- ${r}`).join('\n') : '';
}

const SYSTEM = (L, skip) => {
    const g = guideFor(L);
    const terms = siteTerms(L, skip);
    return `You are a senior literary and technical translator. You translate the personal website of Mohammed Alzobaidi from Arabic into ${NAMES[L]}, following the guide below exactly.

${g.general}

## Language note for ${NAMES[L]}
${g.own}
${terms ? `\n## Site terms already established in ${NAMES[L]} (reuse them verbatim when the text names these)\n${terms}\n` : ''}
## How the request is built
Each unit has "n" and "ar" (the Arabic source).${L === 'en' ? '' : ' "en" is the published English translation: use it to resolve ambiguity and to keep terminology aligned, but translate from the Arabic, not from the English.'} "note" tells you what the unit is. "prev" (when present) is the already-translated text just before the unit, for continuity only: never translate or return it.

Return every unit you are given, each under its own number, and nothing else.`;
};

/* ── أدوات ─────────────────────────────────────────────────────────────── */
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 12);
const tags = (s) => (String(s).match(/<\/?[a-z][a-z0-9]*/gi) || []).map((t) => t.toLowerCase()).sort().join(',');
const vars = (s) => [...new Set(String(s).match(/\{\w+\}/g) || [])].sort().join(',');
const flat = (v) => (v && typeof v === 'object' ? Object.values(v).join(' ') : String(v));
const log = (...a) => console.log(...a);
const tally = (got, all) => `${got === all ? '✓' : '⚠️ '} ${got}/${all}`;

function valid(unit, out) {
    if (out == null || (typeof out === 'string' && !out.trim())) return 'فارغة';
    if (unit.plural && typeof out !== 'object') return 'ليست صيغ جمع';
    if (tags(unit.ar) !== tags(flat(out))) return 'الوسوم لا تطابق';
    if (vars(unit.ar) !== vars(flat(out))) return 'المتغيّرات لا تطابق';
    return null;
}

async function pool(list, n, fn) {
    const queue = [...list];
    await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
        while (queue.length) await fn(queue.shift());
    }));
}

/* ── الطلب: Gemini API (مفتاح Google AI Studio) ───────────────────────── */
const API = 'https://generativelanguage.googleapis.com/v1beta';
let KEY = '';
let MODEL = '';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** طلب إلى Gemini، يُعاد عند الزحام والأعطال العابرة ويُحترم فيه موعد الإعادة المقترح. */
async function gemini(pathname, body, tries = 5) {
    for (let attempt = 1; ; attempt++) {
        let res, data;
        try {
            res = await fetch(`${API}/${pathname}`, {
                method: body ? 'POST' : 'GET',
                headers: { 'x-goog-api-key': KEY, 'content-type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
                signal: AbortSignal.timeout(10 * 60 * 1000)
            });
            data = await res.json().catch(() => ({}));
        } catch (e) {
            if (attempt >= tries) throw new Error(`تعذّر الاتصال: ${e.message}`);
            await sleep(2000 * 2 ** attempt);
            continue;
        }
        if (res.ok) return data;
        const err = data.error || {};
        const transient = [429, 500, 502, 503, 504].includes(res.status);
        if (!transient || attempt >= tries) throw new Error(`${res.status} ${err.status || ''} ${err.message || ''}`.trim());
        const hint = (err.details || []).find((d) => d.retryDelay);
        const wait = hint ? parseFloat(hint.retryDelay) * 1000 + 500 : 2000 * 2 ** attempt;
        await sleep(Math.min(wait, 120000));
    }
}

/* النموذج يُختار وقت التشغيل لا بالاسم: الأسماء تتبدّل مع كل جيل، وبعضها
   يظهر في القائمة وهو موقوف عن المفاتيح الجديدة. فتُرتَّب المرشّحات (الأقوى
   أولاً) ويُجرَّب كلٌّ بطلب صغير، ويُعتمد أول من يجيب. ولتثبيت نموذج بعينه:
   متغيّر البيئة GEMINI_MODEL. */
const cmpVer = (a, b) => {
    const v = (n) => ((n.match(/^gemini-(\d+(?:\.\d+)*)/) || [])[1] || '0').split('.').map(Number);
    const x = v(a), y = v(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) if ((y[i] || 0) !== (x[i] || 0)) return (y[i] || 0) - (x[i] || 0);
    return 0;
};
async function candidates() {
    const all = [];
    let page = '';
    do {
        const d = await gemini(`models?pageSize=1000${page ? `&pageToken=${page}` : ''}`);
        all.push(...(d.models || []));
        page = d.nextPageToken || '';
    } while (page);
    const names = all.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name.replace(/^models\//, ''));
    const has = (n) => names.includes(n) && n;
    const newest = (re) => names.filter((n) => re.test(n)).sort(cmpVer);
    return [...new Set([
        process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.replace(/^models\//, ''),
        has('gemini-pro-latest'),
        ...newest(/^gemini-\d+(?:\.\d+)?-pro$/),
        ...newest(/^gemini-\d+(?:\.\d+)?-pro-preview$/),
        has('gemini-flash-latest'),
        ...newest(/^gemini-\d+(?:\.\d+)?-flash$/)
    ].filter(Boolean))];
}

async function pickModel() {
    for (const m of await candidates()) {
        try {
            await gemini(`models/${m}:generateContent`, {
                contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }],
                generationConfig: { maxOutputTokens: 512 }
            }, 1);   // بلا إعادة: نموذج بلا حصّة في هذه الخطة (429) يُتجاوز فوراً
            return m;
        } catch (e) {
            log(`   النموذج ${m} لا يجيب (${e.message.slice(0, 90)}) — التالي.`);
        }
    }
    return null;
}

async function connect() {
    KEY = (process.env.AIAPI || '').trim();
    if (!KEY) { log('ℹ️  لا مفتاح AIAPI — لا ترجمة آلية في هذه التشغيلة.'); return false; }
    try { MODEL = await pickModel(); }
    catch (e) { log(`⚠️  مفتاح AIAPI لم يُقبل في Gemini API (${e.message}) — لا ترجمة آلية.`); return false; }
    if (!MODEL) { log('⚠️  لا نموذج Gemini يجيب بهذا المفتاح — لا ترجمة آلية.'); return false; }
    log(`النموذج: ${MODEL}`);
    return true;
}

// صيغة الردّ المقيّدة (OpenAPI schema كما يقبلها Gemini)
const SCHEMA = {
    type: 'OBJECT',
    properties: {
        units: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: { n: { type: 'INTEGER' }, text: { type: 'STRING' } },
                required: ['n', 'text']
            }
        }
    },
    required: ['units']
};

/** يترجم وحدات {ar, en?, note?, plural?} إلى L ويعيد مصفوفة بالترتيب نفسه (null لما لم يصحّ). */
async function translate(L, list, kind, skip) {
    const lines = list.map((u, i) => {
        const o = { n: i + 1, ar: u.ar };
        if (L !== 'en' && u.en != null) o.en = u.en;
        if (u.note) o.note = u.note;
        if (u.prev) o.prev = u.prev;
        if (u.plural) o.note = (o.note ? o.note + ' ' : '') + 'Plural: return a JSON object string with the CLDR plural categories this language uses, e.g. {"one":"…","other":"…"}.';
        return o;
    });
    const data = await gemini(`models/${MODEL}:generateContent`, {
        systemInstruction: { parts: [{ text: SYSTEM(L, skip) }] },
        contents: [{
            role: 'user',
            parts: [{ text: `These are ${kind}. Translate each "ar" into ${NAMES[L]}, following the guide, then run the checks in section 9 on every unit before answering.\n\n${JSON.stringify(lines, null, 1)}` }]
        }],
        generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: SCHEMA,
            maxOutputTokens: 65536
        }
    });
    if (data.promptFeedback && data.promptFeedback.blockReason) throw new Error(`رُفض الطلب (${data.promptFeedback.blockReason})`);
    const cand = (data.candidates || [])[0];
    if (!cand) throw new Error('ردّ بلا نتيجة');
    if (cand.finishReason === 'MAX_TOKENS') throw new Error('انقطع الردّ قبل تمامه');
    if (cand.finishReason && cand.finishReason !== 'STOP') throw new Error(`توقّف الردّ: ${cand.finishReason}`);
    const text = ((cand.content || {}).parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('');
    const got = new Map(JSON.parse(text).units.map((u) => [u.n, u.text]));
    return list.map((u, i) => {
        let v = got.get(i + 1);
        if (v == null) return null;
        if (u.plural || v.startsWith('{"')) { try { v = JSON.parse(v); } catch { return null; } }
        return v;
    });
}

/** يترجم ويفحص، ويعيد ما لم يصحّ مرّةً واحدة. يعيد مصفوفة (null = ناقص). */
async function translateChecked(L, list, kind, skip) {
    const out = new Array(list.length).fill(null);
    let todo = list.map((_, i) => i);
    for (let attempt = 1; attempt <= 2 && todo.length; attempt++) {
        for (let s = 0; s < todo.length; s += CHUNK) {
            const idx = todo.slice(s, s + CHUNK);
            let res;
            try { res = await translate(L, idx.map((i) => list[i]), kind, skip); }
            catch (e) { log(`   ✗ ${L} ${kind}: ${e.message}`); continue; }
            idx.forEach((i, j) => {
                const why = valid(list[i], res[j]);
                if (why) { if (attempt === 2) log(`   ✗ ${L} ${kind} #${i + 1}: ${why}`); }
                else out[i] = res[j];
            });
        }
        todo = todo.filter((i) => out[i] == null);
    }
    return out;
}

/* ── ما ينقص ───────────────────────────────────────────────────────────── */
const langFile = (L) => path.join(I.I18N, `${L}.json`);
const bodyFile = (L, id) => path.join(I.I18N, L, `${id}.json`);
const loadLang = (L) => { const d = I.readJson(langFile(L), {}); return { ui: d.ui || {}, items: d.items || {} }; };
const saveLang = (L, d) => {
    const ui = Object.fromEntries(Object.keys(d.ui).sort((a, b) => a.localeCompare(b)).map((k) => [k, d.ui[k]]));
    I.writeJson(langFile(L), { ui, items: d.items });
};

/* العناوين والملخّصات (ومسار الإنجليزية) */
async function doItems(dry) {
    const items = I.extractItems();
    const state = I.readJson(STATE, {});
    const jobs = {};   // L → [{id, field, ar}]
    for (const L of I.LANGS) {
        const d = loadLang(L);
        for (const [id, it] of Object.entries(items)) {
            for (const f of I.FIELDS) {
                if (!it[f]) continue;
                const key = `${L}:${id}.${f}`;
                const have = (d.items[id] || {})[f];
                if (have && !state[key]) state[key] = hash(it[f]);   // ترجمة يدوية بلا سجلّ: أصلها الحالي أصلها
                const stale = have && state[key] !== hash(it[f]);
                if (!have || stale) (jobs[L] = jobs[L] || []).push({ id, field: f, ar: it[f] });
            }
        }
    }
    report('الحقول', jobs);
    if (dry || !Object.keys(jobs).length) { if (!dry) I.writeJson(STATE, state); return; }

    const run = async (L) => {
        const list = jobs[L] || [];
        if (!list.length) return;
        const en = loadLang('en').items;
        const units = list.map((j) => ({
            ar: j.ar,
            en: (en[j.id] || {})[j.field],
            note: `${items[j.id].kind} ${j.field}`
        }));
        // مسار إنجليزي قصير لكل عنصر جديد بلا مسار
        const slugFor = L === 'en' ? list.filter((j) => j.field === 'title' && !((en[j.id] || {}).slug)) : [];
        slugFor.forEach((j) => units.push({
            ar: j.ar,
            note: 'URL slug for this title: 2 to 4 lowercase English words joined by hyphens, a short memorable name for the piece rather than the full title (e.g. "data-always-lies", "life-expectancy", "zad-context-window"). Only a-z, 0-9 and hyphens.',
            slug: true
        }));
        const out = await translateChecked(L, units, 'titles and summaries of articles and projects', new Set(list.map((j) => j.id)));
        const d = loadLang(L);
        list.forEach((j, i) => {
            if (out[i] == null) return;
            (d.items[j.id] = d.items[j.id] || {})[j.field] = out[i];
        });
        slugFor.forEach((j, k) => {
            const s = String(out[list.length + k] || '').trim().toLowerCase();
            if (SLUG_RE.test(s)) d.items[j.id].slug = s;
        });
        saveLang(L, d);
        list.forEach((j, i) => { if (out[i] != null) state[`${L}:${j.id}.${j.field}`] = hash(j.ar); });
        log(`   ${L}: ${tally(out.slice(0, list.length).filter((v) => v != null).length, list.length)}`);
    };
    if (jobs.en) await run('en');
    await pool(I.LANGS.filter((L) => L !== 'en'), PARALLEL, run);
    I.writeJson(STATE, state);
}

/* نصوص الواجهة */
async function doUi(dry) {
    const src = I.readJson(path.join(I.SRC, 'ui.json'), {});
    const jobs = {};
    for (const L of I.LANGS) {
        if (L === 'en') continue;
        const d = loadLang(L);
        const miss = Object.keys(src).filter((k) => !(k in d.ui));
        if (miss.length) jobs[L] = miss;
    }
    report('الواجهة', jobs);
    if (dry) return;
    // صيغ الجمع: ما كان جمعاً في لغة سابقة، أو وُصف أصله بذلك
    const fr = loadLang('fr').ui;
    await pool(Object.keys(jobs), PARALLEL, async (L) => {
        const keys = jobs[L];
        // الواجهة مفتاحها إنجليزي، والعربية أصلها أو شرحٌ له: يُترجم الإنجليزي
        const units = keys.map((k) => ({
            ar: k,
            note: `Interface string. This unit's "ar" field holds the English text to translate; the Arabic original (or a note about it) is: ${src[k]}`,
            plural: (fr[k] && typeof fr[k] === 'object') || /صيغة جمع/.test(src[k])
        }));
        const out = await translateChecked(L, units, 'website interface strings (buttons, labels, headings, short messages)');
        const d = loadLang(L);
        keys.forEach((k, i) => { if (out[i] != null) d.ui[k] = out[i]; });
        saveLang(L, d);
        log(`   ${L}: ${tally(out.filter((v) => v != null).length, keys.length)}`);
    });
}

/* المتون */
async function doBodies(dry) {
    const dir = path.join(I.SRC, 'body');
    if (!fs.existsSync(dir)) { log('لا متون مستخرجة — شغّل البناء ثم «i18n.js extract» أولاً.'); return; }
    const items = I.readJson(path.join(I.SRC, 'items.json'), {});
    const ids = fs.readdirSync(dir).map((f) => f.replace(/\.json$/, ''));
    const jobs = {};
    for (const L of I.LANGS) {
        for (const id of ids) {
            const src = I.readJson(path.join(dir, `${id}.json`), {});
            const t = I.readJson(bodyFile(L, id), {});
            // ما لم يعد في الأصل (كتلة عُدّلت أو حُذفت) يُكنس
            const live = Object.fromEntries(Object.entries(t).filter(([k]) => k in src));
            if (Object.keys(live).length !== Object.keys(t).length) I.writeJson(bodyFile(L, id), live);
            const miss = Object.keys(src).filter((k) => !live[k]);
            if (miss.length) (jobs[L] = jobs[L] || []).push({ id, keys: miss });
        }
    }
    report('المتون', Object.fromEntries(Object.entries(jobs).map(([L, j]) => [L, j.flatMap((x) => x.keys)])));
    if (dry) return;

    const run = async (L) => {
        for (const { id, keys } of jobs[L] || []) {
            const src = I.readJson(path.join(dir, `${id}.json`), {});
            const en = I.readJson(bodyFile('en', id), {});
            const kind = (items[id] || {}).kind === 'project' ? 'consecutive blocks of a project write-up' : 'consecutive paragraphs of an essay';
            const title = (items[id] || {}).title || '';
            // سياق الاستمرار: ما تُرجم قبل الكتلة مباشرة، إن لم تكن سابقتها ناقصة مثلها
            const order = Object.keys(src);
            const have = I.readJson(bodyFile(L, id), {});
            const missing = new Set(keys);
            const plain = (v) => flat(v).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 500);
            const units = keys.map((k) => {
                const before = order[order.indexOf(k) - 1];
                const prev = before && !missing.has(before) && have[before] ? plain(have[before]) : '';
                return { ar: src[k], en: en[k], prev };
            });
            const out = await translateChecked(L, units, `${kind} titled «${title}», in reading order`);
            const t = I.readJson(bodyFile(L, id), {});
            keys.forEach((k, i) => { if (out[i] != null) t[k] = out[i]; });
            I.writeJson(bodyFile(L, id), t);
            log(`   ${L} ${id.slice(0, 8)}: ${tally(out.filter((v) => v != null).length, keys.length)}`);
        }
    };
    if (jobs.en) await run('en');
    await pool(I.LANGS.filter((L) => L !== 'en'), PARALLEL, run);
}

function report(what, jobs) {
    const parts = Object.entries(jobs).map(([L, list]) => `${L}:${list.length}`);
    log(parts.length ? `${what} الناقصة — ${parts.join(' ')}` : `${what}: لا ناقص.`);
}

/* ── التشغيل ───────────────────────────────────────────────────────────── */
module.exports = { connect, translateChecked, SYSTEM, NAMES };

if (require.main === module) (async () => {
    const phase = process.argv[2] || 'all';
    const dry = process.argv.includes('--dry');
    if (phase === 'prompt') {   // يطبع ما يُرسل للنموذج في لغة: node translate.js prompt ja
        const L = process.argv[3] || 'en';
        if (!NAMES[L]) { log(`لغة غير معروفة: ${L}`); process.exit(1); }
        log(SYSTEM(L));
        return;
    }
    if (!['items', 'rest', 'all'].includes(phase)) {
        log('node .github/scripts/translate.js items | rest | all [--dry]');
        process.exit(1);
    }
    if (!dry && !(await connect())) return;
    try {
        if (phase !== 'rest') await doItems(dry);
        if (phase !== 'items') { await doUi(dry); await doBodies(dry); }
    } catch (e) {
        // لا يُفشل النشر: ما تُرجم كُتب، وما بقي يُترجم في التشغيلة القادمة
        log(`⚠️  توقّفت الترجمة: ${e.message}`);
    }
})();
