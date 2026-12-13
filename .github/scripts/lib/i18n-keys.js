/**
 * i18n-keys.js — مفاتيح ترجمة المتن.
 *
 * كل كتلة نصّية في متن المقال أو المشروع (فقرة، عنوان، بند قائمة، خلية
 * جدول، تعليق صورة) تحمل في الترميز السمة data-k: بصمة قصيرة لنصّها
 * العربي. ملف الترجمة لكل لغة (i18n/<lang>/<id>.json) خريطة من البصمة
 * إلى ترميز الكتلة مترجماً، والمتصفّح يبدّل الكتل بها.
 *
 * لماذا بصمة النصّ لا رقم الكتلة: المحتوى يُجلب من Notion ويتغيّر. فقرةٌ
 * عُدّلت تتغيّر بصمتها فتعود عربيةً وحدها حتى تُترجَم من جديد، وبقية
 * المقال تبقى مترجمة. رقمٌ تسلسليّ كان سيُزيح كل ما بعد فقرةٍ أُضيفت.
 */

'use strict';

const crypto = require('crypto');
const { parse } = require('node-html-parser');

/* الكتل التي تُترجَم وحدةً واحدة — بشرط ألا تحوي كتلةً أخرى منها */
const UNITS = 'p, h1, h2, h3, h4, h5, h6, li, th, td, blockquote, figcaption, dt, dd, caption';
const BLOCKY = 'p, h1, h2, h3, h4, h5, h6, li, ul, ol, table, blockquote, pre, div, figure, dl';

const ARABIC = /[؀-ۿ]/;
const norm = (s) => String(s || '').normalize('NFC').replace(/\s+/g, ' ').trim();

/** بصمة نصّ الكتلة: عشرة محارف من sha1 — ثابتة بين البناءات */
const unitKey = (text) => crypto.createHash('sha1').update(norm(text)).digest('hex').slice(0, 10);

/**
 * يختم الكتل القابلة للترجمة في شجرة node-html-parser.
 * بند قائمة يحوي قائمةً متداخلة: يُلفّ نصّه الأوّل في <span data-k> فتُترجَم
 * مقدّمته وحدها وتبقى القائمة الداخلية لبنودها.
 */
function stampBlocks(root) {
    // ١. بنود القوائم المتداخلة — تُعاد صياغتها، فتُعالج قبل الختم
    for (;;) {
        const li = root.querySelectorAll('li').find((el) =>
            !el.getAttribute('data-lw') && el.childNodes.some((c) => /^(ul|ol)$/i.test(c.tagName || '')));
        if (!li) break;
        const kids = li.childNodes;
        const cut = kids.findIndex((c) => /^(ul|ol)$/i.test(c.tagName || ''));
        const lead = kids.slice(0, cut).map((c) => c.toString()).join('');
        const rest = kids.slice(cut).map((c) => c.toString()).join('');
        const text = norm(parse(lead).text);
        li.setAttribute('data-lw', '1');
        li.set_content(ARABIC.test(text) ? `<span data-k="${unitKey(text)}">${lead}</span>${rest}` : lead + rest);
    }
    root.querySelectorAll('[data-lw]').forEach((el) => el.removeAttribute('data-lw'));

    // ٢. الكتل الورقية: لا كتلة داخلها، وفيها حرف عربي واحد على الأقل
    root.querySelectorAll(UNITS).forEach((el) => {
        if (el.getAttribute('data-k')) return;
        if (el.querySelector(BLOCKY)) return;
        const text = norm(el.text);
        if (!ARABIC.test(text)) return;
        el.setAttribute('data-k', unitKey(text));
    });
    return root;
}

/** ختم نصّ مفرد (تعليق صورة يُبنى نصّاً لا شجرة) */
const keyAttr = (text) => (ARABIC.test(norm(text)) ? ` data-k="${unitKey(text)}"` : '');

module.exports = { stampBlocks, unitKey, keyAttr, norm, ARABIC };
