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
 * الإنجليزية أولاً من العربية، ثم البقية معاً من العربية والإنجليزية مرجعاً.
 * كل ترجمة تُفحص قبل أن تُكتب (الوسوم نفسها، والمتغيّرات نفسها)، وما لا
 * يجتاز يُعاد مرّةً ثم يُترك ناقصاً: الناقص يظهر بأصله، ولا يظهر خطأ.
 *
 * الحصّة: الخطة المجانية تعطي كل نموذج نحو عشرين طلباً في اليوم. لذا تُجمع
 * لغات كثيرة في الطلب الواحد (مقالٌ جديد كامل ≈ خمسة طلبات)، ولا تُجرَّب
 * النماذج بطلبات فارغة، وإذا نفدت حصّة نموذجٍ اليومَ انتقل إلى التالي فوراً
 * بلا انتظار، فإن نفدت كلها توقّف وأكمل في التشغيلة القادمة. وللتشغيلة كلها
 * مهلة (TRANSLATE_MINUTES، افتراضاً 12 دقيقة؛ ومرحلة العناوين 5).
 *
 * لا يُفشل سير العمل أبداً: نشر المقال لا يتوقّف لأن الترجمة تعثّرت.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const I = require('./i18n');

const STATE = path.join(I.I18N, '_state.json');
const REQUEST_CHARS = 36000;   // نصّ عربي × عدد اللغات في الطلب الواحد (≈ 20 ألف رمز ناتج)
const CHUNK_CHARS = 18000;     // أطول دفعة من كتل مقال واحد
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+){0,4}$/;

/* ── معايير الترجمة: i18n/GUIDE.md ────────────────────────────────────────
   الدليل ملفّ يُعدَّل بلا لمس للسكربت: أسلوب الكاتب، والقواعد الذهبية، والمسرد،
   والوسوم، وقائمة الفحص الأخيرة، ثم ملاحظة لكل لغة. يُرسل منه العامّ كلّه
   وملاحظات اللغات المطلوبة وحدها. */
const NAMES = {
    en: 'English', fr: 'French', es: 'Spanish', de: 'German', pt: 'Portuguese (Brazil)',
    tr: 'Turkish', ru: 'Russian', zh: 'Simplified Chinese', ja: 'Japanese', hi: 'Hindi',
    bn: 'Bengali (Bangladesh)', ur: 'Urdu', id: 'Indonesian'
};
const GUIDE_FILE = path.join(I.I18N, 'GUIDE.md');

function guide() {
    const md = fs.readFileSync(GUIDE_FILE, 'utf8').replace(/<!--[\s\S]*?-->/g, '').trim();
    const [general, notes = ''] = md.split(/^## Language notes\s*$/m);
    const note = (L) => {
        const own = (notes.split(/^### /m).find((b) => b.split(/\s/)[0] === L) || '').replace(/^\S+\s*/, '').trim();
        if (!own) throw new Error(`لا ملاحظة للّغة ${L} في i18n/GUIDE.md`);
        return own;
    };
    return { general: general.trim(), note };
}

/* ما استقرّ عليه الموقع في كل لغة: أسماء الأقسام وعناوين المقالات والمشاريع،
   فيُحال إليها بالصيغة نفسها حين يذكرها نصّ آخر. */
const SITE_UI = ['Dhura', 'Ban', 'Dhura — Projects', 'Ban — Writing', 'Dhura projects', 'Ban articles', 'Home', 'About me', 'Contact'];
function siteTerms(L, skip = new Set()) {
    const d = loadLang(L);
    const items = I.readJson(path.join(I.SRC, 'items.json'), {});
    const rows = [];
    if (L !== 'en') for (const k of SITE_UI) if (typeof d.ui[k] === 'string' && d.ui[k] !== k) rows.push(`${k} → ${d.ui[k]}`);
    for (const [id, it] of Object.entries(items)) {
        const t = (d.items[id] || {}).title;
        if (t && it.title && !skip.has(id)) rows.push(`«${it.title}» → ${t}`);
    }
    return rows.map((r) => `- ${r}`).join('\n');
}

const SYSTEM = (langs, skip) => {
    const g = guide();
    const list = langs.map((L) => NAMES[L]).join(', ');
    const notes = langs.map((L) => {
        const terms = siteTerms(L, skip);
        return `### ${L} — ${NAMES[L]}\n${g.note(L)}${terms ? `\nSite terms already established in ${NAMES[L]} (reuse them verbatim when the text names these):\n${terms}` : ''}`;
    }).join('\n\n');
    const ref = langs.some((L) => L !== 'en')
        ? ' "en" (when present) is the published English translation: use it to resolve ambiguity and keep terminology aligned, but translate from the Arabic, not from the English.'
        : '';
    return `You are a senior literary and technical translator. You translate the personal website of Mohammed Alzobaidi from Arabic into ${list}, following the guide below exactly.

${g.general}

## Language notes
${notes}

## How the request is built
Each unit has "n" and "ar" (the Arabic source).${ref} "note" tells you what the unit is. "prev" (when present) is the already-translated text just before the unit, for continuity only: never translate or return it.

Return one entry per unit and per requested language code (${langs.join(', ')}): {"n", "lang", "text"}. Nothing else.`;
};

/* ── أدوات ─────────────────────────────────────────────────────────────── */
const hash = (s) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 12);
const tags = (s) => (String(s).match(/<\/?[a-z][a-z0-9]*/gi) || []).map((t) => t.toLowerCase()).sort().join(',');
const vars = (s) => [...new Set(String(s).match(/\{\w+\}/g) || [])].sort().join(',');
const flat = (v) => (v && typeof v === 'object' ? Object.values(v).join(' ') : String(v));
const log = (...a) => console.log(...a);
const tally = (got, all) => `${got === all ? '✓' : '⚠️ '} ${got}/${all}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const len = (u) => String(u.ar).length;

function valid(unit, out) {
    if (out == null || (typeof out === 'string' && !out.trim())) return 'فارغة';
    if (unit.plural && typeof out !== 'object') return 'ليست صيغ جمع';
    if (tags(unit.ar) !== tags(flat(out))) return 'الوسوم لا تطابق';
    if (vars(unit.ar) !== vars(flat(out))) return 'المتغيّرات لا تطابق';
    return null;
}

/** يوزّع اللغات على طلبات لا يتجاوز نصّ كلٍّ منها REQUEST_CHARS (نصّ × لغات). */
function groupLangs(langs, chars) {
    const per = Math.max(1, Math.floor(REQUEST_CHARS / Math.max(1, chars)));
    const n = Math.ceil(langs.length / per);
    const size = Math.ceil(langs.length / n);   // مجموعات متقاربة الحجم
    const out = [];
    for (let i = 0; i < langs.length; i += size) out.push(langs.slice(i, i + size));
    return out;
}
/** يقطع الوحدات دفعاتٍ متتابعة لا يتجاوز نصّ كلٍّ منها CHUNK_CHARS. */
function chunkUnits(idx, units) {
    const out = [];
    let cur = [], size = 0;
    for (const i of idx) {
        if (cur.length && size + len(units[i]) > CHUNK_CHARS) { out.push(cur); cur = []; size = 0; }
        cur.push(i); size += len(units[i]);
    }
    if (cur.length) out.push(cur);
    return out;
}

/* ── الطلب: Gemini API (مفتاح Google AI Studio) ───────────────────────── */
const API = 'https://generativelanguage.googleapis.com/v1beta';
let KEY = '';
let MODELS = [];          // المرشّحات بالترتيب؛ يُحذف منها ما نفدت حصّته أو لم يُتَح
let DEADLINE = Infinity;
let requests = 0;

/** توقّف الترجمة كلها في هذه التشغيلة (لا حصّة، أو انتهت المهلة) */
class Stop extends Error {}

/** طلب واحد. يُعاد عند الزحام العابر وحده؛ ونفاد الحصّة اليومية يُرمى فوراً. */
async function gemini(pathname, body, tries = 4) {
    for (let attempt = 1; ; attempt++) {
        let res, data;
        try {
            res = await fetch(`${API}/${pathname}`, {
                method: body ? 'POST' : 'GET',
                headers: { 'x-goog-api-key': KEY, 'content-type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
                signal: AbortSignal.timeout(Math.max(30000, Math.min(10 * 60 * 1000, DEADLINE - Date.now())))
            });
            data = await res.json().catch(() => ({}));
        } catch (e) {
            if (attempt >= tries || Date.now() > DEADLINE) throw new Error(`تعذّر الاتصال: ${e.message}`);
            await sleep(2000 * 2 ** attempt);
            continue;
        }
        if (res.ok) return data;
        const err = data.error || {};
        const e = new Error(`${res.status} ${err.status || ''} ${(err.message || '').split('\n')[0]}`.trim());
        e.status = res.status;
        const text = JSON.stringify(err);
        const hint = (err.details || []).find((d) => d.retryDelay);
        const wait = hint ? parseFloat(hint.retryDelay) * 1000 : 2000 * 2 ** attempt;
        // حصّة اليوم نفدت، أو موعد الإعادة أبعد من دقيقة ونصف: هذا النموذج انتهى لهذه التشغيلة
        e.exhausted = res.status === 429 && (/PerDay|per day/i.test(text) || wait > 90000);
        e.unavailable = res.status === 404 || res.status === 403
            || (res.status === 400 && /not (found|supported|available)/i.test(err.message || ''));
        const transient = [429, 500, 502, 503, 504].includes(res.status) && !e.exhausted;
        if (!transient || attempt >= tries || Date.now() + wait > DEADLINE) throw e;
        await sleep(wait + 500);
    }
}

/* النموذج يُختار وقت التشغيل لا بالاسم: الأسماء تتبدّل مع كل جيل، وبعضها
   يظهر في القائمة وهو موقوف عن المفاتيح الجديدة أو بلا حصّة في الخطة
   المجانية. فتُرتَّب المرشّحات (الأقوى أولاً) ويُترجم بأولها، فإن رُفض انتُقل
   إلى التالي في الطلب نفسه. لا طلب تجريبي: كل طلب يُحسب من الحصّة.
   ولتقديم نموذج بعينه: متغيّر البيئة GEMINI_MODEL. */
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
        ...newest(/^gemini-\d+(?:\.\d+)?-flash$/),
        ...newest(/^gemini-\d+(?:\.\d+)?-flash-preview$/)
    ].filter(Boolean))];
}

async function connect(minutes) {
    KEY = (process.env.AIAPI || '').trim();
    if (!KEY) { log('ℹ️  لا مفتاح AIAPI — لا ترجمة آلية في هذه التشغيلة.'); return false; }
    DEADLINE = Date.now() + minutes * 60000;
    try { MODELS = await candidates(); }
    catch (e) { log(`⚠️  مفتاح AIAPI لم يُقبل في Gemini API (${e.message}) — لا ترجمة آلية.`); return false; }
    if (!MODELS.length) { log('⚠️  لا نموذج Gemini متاح بهذا المفتاح — لا ترجمة آلية.'); return false; }
    log(`النماذج بالترتيب: ${MODELS.join('، ')} — مهلة ${minutes} دقيقة.`);
    return true;
}

/** يرسل الطلب إلى أول نموذج متاح، وينتقل إلى التالي إن نفدت حصّته أو لم يُتَح. */
async function generate(body) {
    for (;;) {
        if (Date.now() > DEADLINE) throw new Stop('انتهت مهلة الترجمة');
        const model = MODELS[0];
        if (!model) throw new Stop('نفدت حصّة اليوم في كل النماذج');
        try {
            requests++;
            const data = await gemini(`models/${model}:generateContent`, body);
            return { data, model };
        } catch (e) {
            if (!e.exhausted && !e.unavailable) throw e;
            log(`   ${model}: ${e.exhausted ? 'نفدت حصّته' : 'غير متاح'} — ${MODELS[1] ? `التالي ${MODELS[1]}` : 'لا نموذج بعده'}.`);
            MODELS.shift();
        }
    }
}

// صيغة الردّ المقيّدة (OpenAPI schema كما يقبلها Gemini)
const SCHEMA = {
    type: 'OBJECT',
    properties: {
        units: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: { n: { type: 'INTEGER' }, lang: { type: 'STRING' }, text: { type: 'STRING' } },
                required: ['n', 'lang', 'text']
            }
        }
    },
    required: ['units']
};

/** يترجم وحدات {ar, en?, note?, prev?, plural?} إلى عدّة لغات في طلب واحد.
    يعيد { L: [نصّ أو null بترتيب الوحدات] }. */
async function translate(langs, list, kind, skip) {
    const prevFor = (u) => (u.prev && typeof u.prev === 'object' ? u.prev : null);
    const lines = list.map((u, i) => {
        const o = { n: i + 1, ar: u.ar };
        if (langs.some((L) => L !== 'en') && u.en != null) o.en = u.en;
        if (u.note) o.note = u.note;
        const prev = prevFor(u);
        if (prev) { const p = Object.fromEntries(langs.filter((L) => prev[L]).map((L) => [L, prev[L]])); if (Object.keys(p).length) o.prev = p; }
        if (u.plural) o.note = (o.note ? o.note + ' ' : '') + 'Plural: return a JSON object string with the CLDR plural categories the language uses, e.g. {"one":"…","other":"…"}.';
        return o;
    });
    const { data, model } = await generate({
        systemInstruction: { parts: [{ text: SYSTEM(langs, skip) }] },
        contents: [{
            role: 'user',
            parts: [{ text: `These are ${kind}. Translate each "ar" into ${langs.map((L) => `${NAMES[L]} (${L})`).join(', ')}, following the guide, then run the checks in section 9 on every unit before answering.\n\n${JSON.stringify(lines, null, 1)}` }]
        }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, maxOutputTokens: 65536 }
    });
    if (data.promptFeedback && data.promptFeedback.blockReason) throw new Error(`رُفض الطلب (${data.promptFeedback.blockReason})`);
    const cand = (data.candidates || [])[0];
    if (!cand) throw new Error('ردّ بلا نتيجة');
    if (cand.finishReason === 'MAX_TOKENS') throw new Error(`انقطع الردّ قبل تمامه (${model})`);
    if (cand.finishReason && cand.finishReason !== 'STOP') throw new Error(`توقّف الردّ: ${cand.finishReason}`);
    const text = ((cand.content || {}).parts || []).filter((p) => !p.thought && p.text).map((p) => p.text).join('');
    const out = Object.fromEntries(langs.map((L) => [L, new Array(list.length).fill(null)]));
    for (const u of JSON.parse(text).units || []) {
        const L = String(u.lang || '').toLowerCase().slice(0, 2);
        if (!out[L] || !(u.n >= 1 && u.n <= list.length)) continue;
        let v = u.text;
        if (list[u.n - 1].plural || String(v).startsWith('{"')) { try { v = JSON.parse(v); } catch { v = null; } }
        out[L][u.n - 1] = v;
    }
    return out;
}

/** يترجم ويفحص، ويعيد ما لم يصحّ مرّةً واحدة. يعيد { L: [نصّ أو null] }.
    يرمي Stop إن نفدت الحصّة أو المهلة، بعد أن يسلّم ما تمّ عبر onDone. */
async function translateChecked(langs, list, kind, { skip, onDone } = {}) {
    const out = Object.fromEntries(langs.map((L) => [L, new Array(list.length).fill(null)]));
    for (let attempt = 1; attempt <= 2; attempt++) {
        const todo = list.map((_, i) => i).filter((i) => langs.some((L) => out[L][i] == null));
        if (!todo.length) break;
        for (const idx of chunkUnits(todo, list)) {
            const chars = idx.reduce((s, i) => s + len(list[i]), 0);
            const need = langs.filter((L) => idx.some((i) => out[L][i] == null));
            for (const group of groupLangs(need, chars)) {
                let res;
                try { res = await translate(group, idx.map((i) => list[i]), kind, skip); }
                catch (e) {
                    if (e instanceof Stop) { if (onDone) onDone(out); throw e; }
                    log(`   ✗ ${group.join(',')} ${kind}: ${e.message}`);
                    continue;
                }
                for (const L of group) {
                    idx.forEach((i, j) => {
                        if (out[L][i] != null) return;
                        const why = valid(list[i], res[L][j]);
                        if (why) { if (attempt === 2) log(`   ✗ ${L} #${i + 1}: ${why}`); }
                        else out[L][i] = res[L][j];
                    });
                }
                if (onDone) onDone(out);   // يُكتب ما تمّ أولاً بأول، فلا يضيع إن انقطع ما بعده
            }
        }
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
const others = () => I.LANGS.filter((L) => L !== 'en');

/* العناوين والملخّصات (ومسار الإنجليزية) — طلبان: الإنجليزية، ثم البقية معاً */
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

    // وحدة لكل (عنصر، حقل) ينقص في لغة واحدة على الأقل
    const keyOf = (j) => `${j.id}.${j.field}`;
    const byKey = new Map();
    for (const L of Object.keys(jobs)) for (const j of jobs[L]) {
        const k = keyOf(j);
        if (!byKey.has(k)) byKey.set(k, { ...j, langs: new Set() });
        byKey.get(k).langs.add(L);
    }
    const skip = new Set([...byKey.values()].map((j) => j.id));
    const write = (L, units, res) => {
        const d = loadLang(L);
        units.forEach((u, i) => {
            const v = res[i];
            if (v == null) return;
            if (u.slug) {
                const s = String(v).trim().toLowerCase();
                if (SLUG_RE.test(s)) (d.items[u.id] = d.items[u.id] || {}).slug = s;
                return;
            }
            if (!u.langs.has(L)) return;
            (d.items[u.id] = d.items[u.id] || {})[u.field] = v;
            state[`${L}:${u.id}.${u.field}`] = hash(u.ar);
        });
        saveLang(L, d);
        I.writeJson(STATE, state);
    };

    try {
        // ١) الإنجليزية، ومعها مسار قصير لكل عنصر جديد بلا مسار
        const enJobs = [...byKey.values()].filter((j) => j.langs.has('en'));
        if (enJobs.length) {
            const en = loadLang('en').items;
            const units = enJobs.map((j) => ({ ...j, note: `${items[j.id].kind} ${j.field}` }));
            enJobs.filter((j) => j.field === 'title' && !((en[j.id] || {}).slug)).forEach((j) => units.push({
                ...j, slug: true,
                note: 'URL slug for this title: 2 to 4 lowercase English words joined by hyphens, a short memorable name for the piece rather than the full title (e.g. "data-always-lies", "life-expectancy", "zad-context-window"). Only a-z, 0-9 and hyphens.'
            }));
            const res = await translateChecked(['en'], units, 'titles and summaries of articles and projects',
                { skip, onDone: (o) => write('en', units, o.en) });
            log(`   en: ${tally(res.en.slice(0, enJobs.length).filter((v) => v != null).length, enJobs.length)}`);
        }
        // ٢) بقية اللغات معاً، والإنجليزية مرجعاً
        const rest = [...byKey.values()].filter((j) => others().some((L) => j.langs.has(L)));
        if (rest.length) {
            const en = loadLang('en').items;
            const units = rest.map((j) => ({ ...j, en: (en[j.id] || {})[j.field], note: `${items[j.id].kind} ${j.field}` }));
            const langs = others().filter((L) => rest.some((j) => j.langs.has(L)));
            const res = await translateChecked(langs, units, 'titles and summaries of articles and projects',
                { skip, onDone: (o) => langs.forEach((L) => write(L, units, o[L])) });
            for (const L of langs) {
                const mine = units.map((u, i) => (u.langs.has(L) ? res[L][i] : undefined)).filter((v) => v !== undefined);
                log(`   ${L}: ${tally(mine.filter((v) => v != null).length, mine.length)}`);
            }
        }
    } finally {
        I.writeJson(STATE, state);
    }
}

/* نصوص الواجهة — كل اللغات في طلب (أو طلبات قليلة) */
async function doUi(dry) {
    const src = I.readJson(path.join(I.SRC, 'ui.json'), {});
    const jobs = {};
    for (const L of others()) {
        const d = loadLang(L);
        const miss = Object.keys(src).filter((k) => !(k in d.ui));
        if (miss.length) jobs[L] = miss;
    }
    report('الواجهة', jobs);
    if (dry || !Object.keys(jobs).length) return;
    const fr = loadLang('fr').ui;
    const keys = [...new Set(Object.values(jobs).flat())];
    // الواجهة مفتاحها إنجليزي، والعربية أصلها أو شرحٌ له: يُترجم الإنجليزي
    const units = keys.map((k) => ({
        ar: k,
        note: `Interface string. This unit's "ar" field holds the English text to translate; the Arabic original (or a note about it) is: ${src[k]}`,
        plural: (fr[k] && typeof fr[k] === 'object') || /صيغة جمع/.test(src[k])
    }));
    const langs = Object.keys(jobs);
    const write = (o) => langs.forEach((L) => {
        const d = loadLang(L);
        keys.forEach((k, i) => { if (o[L][i] != null && jobs[L].includes(k)) d.ui[k] = o[L][i]; });
        saveLang(L, d);
    });
    const res = await translateChecked(langs, units, 'website interface strings (buttons, labels, headings, short messages)', { onDone: write });
    for (const L of langs) log(`   ${L}: ${tally(jobs[L].filter((k) => res[L][keys.indexOf(k)] != null).length, jobs[L].length)}`);
}

/* المتون — لكل مقال: الإنجليزية، ثم البقية معاً في طلبات قليلة */
async function doBodies(dry) {
    const dir = path.join(I.SRC, 'body');
    if (!fs.existsSync(dir)) { log('لا متون مستخرجة — شغّل البناء ثم «i18n.js extract» أولاً.'); return; }
    const items = I.readJson(path.join(I.SRC, 'items.json'), {});
    const ids = fs.readdirSync(dir).map((f) => f.replace(/\.json$/, ''));
    const jobs = {};   // id → { L → [keys] }
    const counts = {};
    for (const L of I.LANGS) {
        for (const id of ids) {
            const src = I.readJson(path.join(dir, `${id}.json`), {});
            const t = I.readJson(bodyFile(L, id), {});
            // ما لم يعد في الأصل (كتلة عُدّلت أو حُذفت) يُكنس
            const live = Object.fromEntries(Object.entries(t).filter(([k]) => k in src));
            if (Object.keys(live).length !== Object.keys(t).length) I.writeJson(bodyFile(L, id), live);
            const miss = Object.keys(src).filter((k) => !live[k]);
            if (miss.length) { ((jobs[id] = jobs[id] || {})[L] = miss); counts[L] = (counts[L] || []).concat(miss); }
        }
    }
    report('المتون', counts);
    if (dry) return;

    for (const id of Object.keys(jobs)) {
        const src = I.readJson(path.join(dir, `${id}.json`), {});
        const order = Object.keys(src);
        const kind = (items[id] || {}).kind === 'project' ? 'consecutive blocks of a project write-up' : 'consecutive paragraphs of an essay';
        const what = `${kind} titled «${(items[id] || {}).title || ''}», in reading order`;
        const plain = (v) => flat(v).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 500);

        const run = async (langs) => {
            const keys = order.filter((k) => langs.some((L) => (jobs[id][L] || []).includes(k)));
            if (!keys.length) return;
            const en = I.readJson(bodyFile('en', id), {});
            const have = Object.fromEntries(langs.map((L) => [L, I.readJson(bodyFile(L, id), {})]));
            const units = keys.map((k) => {
                // سياق الاستمرار: ترجمة الكتلة السابقة في كل لغة، إن لم تكن ناقصة مثلها
                const before = order[order.indexOf(k) - 1];
                const prev = {};
                if (before) for (const L of langs) if (have[L][before] && !(jobs[id][L] || []).includes(before)) prev[L] = plain(have[L][before]);
                return { ar: src[k], en: en[k], prev };
            });
            const write = (o) => langs.forEach((L) => {
                const t = I.readJson(bodyFile(L, id), {});
                keys.forEach((k, i) => { if (o[L][i] != null && (jobs[id][L] || []).includes(k)) t[k] = o[L][i]; });
                I.writeJson(bodyFile(L, id), t);
            });
            const res = await translateChecked(langs, units, what, { onDone: write });
            for (const L of langs) {
                const mine = jobs[id][L] || [];
                log(`   ${L} ${id.slice(0, 8)}: ${tally(mine.filter((k) => res[L][keys.indexOf(k)] != null).length, mine.length)}`);
            }
        };
        if (jobs[id].en) await run(['en']);
        const rest = others().filter((L) => jobs[id][L]);
        if (rest.length) await run(rest);
    }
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
    if (phase === 'prompt') {   // يطبع ما يُرسل للنموذج: node translate.js prompt ja [fr …]
        const langs = process.argv.slice(3).filter((L) => !L.startsWith('-'));
        const bad = langs.filter((L) => !NAMES[L]);
        if (bad.length) { log(`لغة غير معروفة: ${bad.join(' ')}`); process.exit(1); }
        log(SYSTEM(langs.length ? langs : ['en']));
        return;
    }
    if (!['items', 'rest', 'all'].includes(phase)) {
        log('node .github/scripts/translate.js items | rest | all [--dry]');
        process.exit(1);
    }
    const minutes = Number(process.env.TRANSLATE_MINUTES) || (phase === 'items' ? 5 : 12);
    if (!dry && !(await connect(minutes))) return;
    try {
        if (phase !== 'rest') await doItems(dry);
        if (phase !== 'items') { await doUi(dry); await doBodies(dry); }
    } catch (e) {
        // لا يُفشل النشر: ما تُرجم كُتب، وما بقي يُترجم في التشغيلة القادمة
        log(`⚠️  توقّفت الترجمة: ${e.message} — ما تُرجم حُفظ، والباقي في التشغيلة القادمة.`);
    }
    if (!dry) log(`الطلبات في هذه التشغيلة: ${requests}`);
})();
