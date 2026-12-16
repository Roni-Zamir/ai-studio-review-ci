/* Presentation Studio guided start: builds a step-by-step plan and a ready-to-paste AI prompt.
   Pure functions, no network, no model call, no upload. The user's own AI does the generation. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioGuide = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const MAX_DECK_CHARS = 60000;
  const MAX_ISSUES = 12;
  const PLATFORMS = {
    studio: {
      he: 'הפלטפורמה שלנו (עריכה והצגה כאן)', en: 'This platform (edit and present here)',
      fonts: 'Arial', exportHe: 'שמור גיבוי JSON (שמירה) אחרי כל שלב חשוב.', exportEn: 'Save a JSON backup after each important step.',
      noteHe: 'המצגת נשארת ניתנת לעריכה במלואה כאן.', noteEn: 'The deck stays fully editable here.', checked: true,
    },
    powerpoint: {
      he: 'PowerPoint', en: 'PowerPoint', fonts: 'Arial, Calibri, David',
      exportHe: 'ייצוא PPTX ופתיחה ב־PowerPoint.', exportEn: 'Export PPTX and open it in PowerPoint.',
      noteHe: 'הייצוא יוצר אלמנטים אמיתיים הניתנים לעריכה. פינות מעוגלות, שקיפות וגובה שורה עשויים להיראות אחרת. בדוק כל שקופית בעברית.',
      noteEn: 'Export creates real editable elements. Rounded corners, opacity and line height can differ. Check each Hebrew slide.', checked: false,
    },
    'google-slides': {
      he: 'Google Slides', en: 'Google Slides', fonts: 'Arial',
      exportHe: 'ייצוא PPTX, ואז ב־Google Slides: קובץ, ייבוא שקופיות.', exportEn: 'Export PPTX, then in Google Slides: File, Import slides.',
      noteHe: 'לא אימתנו עדיין את ההמרה ל־Google Slides. בדוק גופנים, יישור ועברית אחרי הייבוא.', noteEn: 'We have not verified conversion into Google Slides yet. Check fonts, alignment and Hebrew after import.', checked: false,
    },
    canva: {
      he: 'Canva', en: 'Canva', fonts: 'Arial',
      exportHe: 'ייצוא PPTX והעלאה ל־Canva.', exportEn: 'Export PPTX and upload it to Canva.',
      noteHe: 'לא אימתנו עדיין את ההמרה ל־Canva. Canva עשויה להחליף גופנים ולהזיז טקסט. בדוק אחרי ההעלאה.', noteEn: 'We have not verified conversion into Canva yet. Canva may replace fonts and shift text. Check after upload.', checked: false,
    },
  };

  const SUPPORTED_FONTS = ['Arial', 'Aptos', 'Calibri', 'David', 'Tahoma', 'Segoe UI'];

  const SCHEMA = '{ "schemaVersion":1,"title":"...","locale":"he-IL","slides":[{"title":"...","background":"#101C32","objects":[{"type":"text","text":"...","x":100,"y":100,"w":1050,"h":110,"fontSize":64,"bold":true,"color":"#FFFFFF","align":"right","dir":"rtl"},{"type":"shape","shape":"rect","x":100,"y":300,"w":300,"h":180,"color":"#4CE0BD","radius":18}]}] }';
  const SCHEMA_EN = SCHEMA.replace('"locale":"he-IL"', '"locale":"en-US"').replace('"align":"right","dir":"rtl"', '"align":"left","dir":"ltr"');


  /* User-owned recommended instructions, adapted for the real flow here (your own AI returns JSON, this editor imports it).
     Source: the repo skills presentation-director (research, story, design, build, QA stages) and hebrew-rtl-qa. Steps that need the repo
     (validator script, local server, PPTX reopen) are left out: the model cannot run them. Parse acceptance is not a quality claim. */
  const SKILL_ATTR = { he: 'מבוסס על הנחיות Presentation Director ו־Hebrew RTL QA של AI Studio (הנחיות מומלצות, לא הבטחת איכות).', en: 'Adapted from the AI Studio Presentation Director and Hebrew RTL QA instructions (recommended guidance, not a quality guarantee).' };
  const SKILL_BLOCKS = {
    he: [
      'עבוד בשלבים ושמור על סדר: 1) מחקר: בסס טענות עובדתיות רק על מקורות שנתתי לך, אל תמציא נתונים, ציטוטים, מקורות או רישיונות תמונה. אם חסר מידע, כתוב זאת במקום להמציא. 2) סיפור: פתיחה חזקה, התקדמות הגיונית, מסר מרכזי אחד בכל שקופית, מעברים וסיכום. הימנע ממצגת שכולה "כותרת ונקודות". 3) עיצוב: בחר כיוון חזותי אחד עם צבעים, גדלי כתב וריווח קבועים, ופריסות מגוונות אך עקביות. 4) בנייה: כל טקסט וצורה הם אלמנטים נפרדים וניתנים לעריכה, לא תמונה שטוחה.',
      'לפני שתחזיר, בדוק בעצמך כל שקופית: שום אלמנט לא יוצא מגבולות 1280x720, הטקסט לא גולש מהתיבה שלו, הניגודיות קריאה, והעובדות תואמות למה שנתתי. אל תכתוב שהמצגת מוכנה או מאומתת. אני אבדוק בעצמי עם "בדיקת איכות" ובעין.'
    ],
    en: [
      'Work in stages, in this order: 1) Research: ground factual claims only in sources I gave you. Never invent figures, quotes, sources or image licenses. If information is missing, say so instead of inventing it. 2) Story: strong opening, logical progression, one key message per slide, transitions and a conclusion. Avoid a deck that is only "title and bullets". 3) Design: choose one visual direction with fixed colors, type sizes and spacing, and varied but consistent layouts. 4) Build: every text and shape is a separate editable element, not a flattened picture.',
      'Before you answer, check each slide yourself: no element leaves the 1280x720 canvas, text does not overflow its box, contrast is readable, and facts match what I gave you. Do not say the deck is finished or verified. I will check it myself with "Quality review" and by eye.'
    ]
  };
  const RTL_BLOCK = {
    he: 'עברית ו־RTL: הצהר על כיוון מפורש בכל אובייקט טקסט (dir "rtl", align "right" לעברית; dir "ltr", align "left" לאנגלית). שמור על סדר הטקסט הלוגי, לעולם אל תהפוך מחרוזות עבריות ואל תוסיף תווי בקרה כדי לדמות RTL. מספרים, כתובות אתר ושמות באנגלית בתוך משפט עברי יישארו כתובים כרגיל. השתמש רק בגופנים מהרשימה שבכללים למטה.',
    en: 'Hebrew and RTL: declare direction explicitly on every text object (dir "rtl", align "right" for Hebrew; dir "ltr", align "left" for English). Keep logical text order, never reverse Hebrew strings or add bidi control characters to fake RTL. Numbers, URLs and English names inside a Hebrew sentence stay written normally. Use only the fonts from the list in the rules below.'
  };
  function skillInstructions(lang, deckLang) {
    const parts = [SKILL_ATTR[lang], ...SKILL_BLOCKS[lang]];
    if (deckLang === 'he') parts.push(RTL_BLOCK[lang]);
    return (lang === 'he' ? 'הנחיות מומלצות:\n- ' : 'Recommended instructions:\n- ') + parts.join('\n- ');
  }

  function clean(v, max) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max); }

  function issueLines(issues, lang) {
    const out = [];
    for (const i of (Array.isArray(issues) ? issues : []).slice(0, MAX_ISSUES)) {
      const s = Number.isInteger(i && i.slideIndex) ? i.slideIndex + 1 : '?';
      out.push((lang === 'he' ? 'שקופית ' : 'Slide ') + s + ': ' + clean(i && i.code, 60) + ' (' + clean(i && i.severity, 12) + ')');
    }
    return out;
  }

  function buildGuide(opts) {
    const o = opts || {};
    const lang = o.lang === 'en' ? 'en' : 'he';
    const goal = o.goal === 'improve' ? 'improve' : 'create';
    const plat = PLATFORMS[o.platform] ? o.platform : 'studio';
    const P = PLATFORMS[plat];
    const topic = clean(o.topic, 300);
    const audience = clean(o.audience, 200);
    const instruction = clean(o.instruction, 1500);
    const count = Math.min(30, Math.max(3, parseInt(o.slides, 10) || 10));
    const source = o.source === 'file' ? 'file' : 'current';
    const deckLang = o.deckLang === 'en' || o.deckLang === 'he' ? o.deckLang : lang;
    const warnings = [];
    const he = lang === 'he';

    const rules = he
      ? ['הקנבס הוא 1280x720 פיקסלים. כל אלמנט חייב להישאר בתוך גבולות השקופית.',
         'לפחות 4 סוגי פריסות, עקביות בין שקופיות, טקסט קריא וניגודיות גבוהה.',
         'גופנים (רק מהרשימה, שם גופן אחר יוחלף ב־Arial): ' + P.fonts + '.',
         'אל תמציא נתונים, מקורות או תמונות. כל טקסט נשאר ניתן לעריכה.',
         deckLang === 'he' ? 'כתוב את כל טקסט המצגת בעברית, מימין לשמאל (dir "rtl", align "right").' : 'כתוב את כל טקסט המצגת באנגלית, משמאל לימין (dir "ltr", align "left").',
         'החזר JSON תקין בלבד, בלי Markdown ובלי הסברים.']
      : ['The canvas is 1280x720 pixels. Every element must stay inside the slide.',
         'Use at least 4 layout types, consistent across slides, readable text and strong contrast.',
         'Fonts (only from this list, any other name is replaced by Arial): ' + P.fonts + '.',
         'Do not invent data, sources or images. All text stays editable.',
         deckLang === 'he' ? 'Write all slide text in Hebrew, right to left (dir "rtl", align "right").' : 'Write all slide text in English, left to right (dir "ltr", align "left").',
         'Return valid JSON only, no Markdown and no explanations.'];

    // Creation only: this editor has no native table or chart objects, so tell the AI to compose them honestly from text and shapes.
    if (goal === 'create') {
      const di = rules.findIndex(r => /(Do not invent|אל תמציא)/.test(r));
      rules.splice(di >= 0 ? di + 1 : rules.length - 1, 0, he
        ? 'אין טבלאות או תרשימים מובנים. בנה אותם מאלמנטי טקסט וצורה נפרדים (תיבת טקסט לכל תא, מלבן לכל עמודה), שמור על עקביות בין המספרים לגודל העמודות. הוסף טבלה או תרשים רק אם ביקשתי או אם נתתי נתונים, והנתונים שנתתי הם הקובעים. אם ביקשתי טבלה או תרשים בלי לתת נתונים, השתמש בתחליפים מסומנים בבירור (כמו "ערך" או "תווית") ולא במספרים מומצאים. השתמש בערכי דוגמה מומצאים רק אם ביקשתי במפורש נתוני דוגמה, ואז כתוב בשקופית "נתוני דוגמה". אל תוסיף מדדים משלך לשקופית רגילה.'
        : 'There are no native tables or charts. Build them from separate text and shape elements (one text box per cell, one rectangle per bar), keep numbers and bar sizes consistent. Add a table or chart only if I ask for one or give you data, and the data I give is authoritative. If I ask for one without giving data, use clearly marked placeholders (such as "Value" or "Label") and never invented figures. Use invented example values only if I explicitly ask for sample or example data, and then write "Sample data" on the slide. Do not add metrics of your own to an ordinary slide.');
    }
    const lines = [];
    if (goal === 'create') {
      lines.push(he
        ? 'צור מצגת מקצועית' + (topic ? ' בנושא: ' + topic : ' בנושא [הנושא שלך]') + (audience ? '. קהל יעד: ' + audience : '') + '. ' + count + ' שקופיות, סיפור הגיוני. יעד התצוגה: ' + P.he + '.'
        : 'Create a professional presentation' + (topic ? ' about: ' + topic : ' about [your topic]') + (audience ? '. Audience: ' + audience : '') + '. ' + count + ' slides with a logical story. Target platform: ' + P.en + '.');
    } else {
      lines.push(he
        ? 'שפר את המצגת הקיימת שלי לפי ההנחיות. יעד התצוגה: ' + P.he + '. שמור על התוכן והמבנה שלא ביקשתי לשנות.'
        : 'Improve my existing presentation as instructed. Target platform: ' + P.en + '. Keep content and structure I did not ask to change.');
      if (instruction) lines.push((he ? 'מה לשפר: ' : 'What to improve: ') + instruction);
      const il = issueLines(o.issues, lang);
      if (il.length) lines.push((he ? 'ממצאי בדיקת האיכות המקומית:\n' : 'Local quality review findings:\n') + il.join('\n'));
    }
    // An edit of the deck pasted below must not be steered by the creation example (schemaVersion 1, plain text) or by the "at least 4 layouts" rule.
    // Creation only. Improve has no verified end-user block, so its prompt is unchanged.
    const skillApplied = goal === 'create' && o.skills !== false;
    const editInPlace = goal === 'improve' && source !== 'file' && typeof o.deckJson === 'string' && o.deckJson.length > 0 && o.deckJson.length <= MAX_DECK_CHARS;
    if (editInPlace) {
      const li = rules.findIndex(r => /4/.test(r) && /(layout|פריסות)/.test(r));
      if (li >= 0) rules.splice(li, 1);
      // The language of an edit is the language of the deck being edited, not of the guide.
      const gi = rules.findIndex(r => /(slide text in|טקסט המצגת ב)/.test(r));
      if (gi >= 0) rules.splice(gi, 1);
      if (o.scopeCount > 0) rules.push(he
        ? 'המצגת למטה כוללת רק ' + o.scopeCount + ' שקופיות שנבחרו מתוך מצגת גדולה יותר. החזר JSON באותו פורמט עם בדיוק אותן שקופיות, באותם id ובאותו סדר. אל תוסיף, תמחק, תחליף או תסדר מחדש שקופיות, ואל תשנה id של שקופית. שמור כל שדה שלא ביקשתי לשנות.'
        : 'The deck below contains only ' + o.scopeCount + ' selected slides of a larger deck. Return JSON in the same format with exactly these slides, with the same ids in the same order. Do not add, delete, replace or reorder slides and do not change any slide id. Keep every field I did not ask you to change.');
      else rules.push(he
        ? 'החזר את המצגת כולה באותו פורמט, באותה שפה ובאותה schemaVersion כמו המצגת הקיימת למטה. שמור כל id, הערות דובר (notes), הערות (comments), חיתוך (crop), סיבוב (rotation), רשימות (list) ושדות שלא ביקשתי לשנות בדיוק כפי שהם. שנה רק את מה שביקשתי.'
        : 'Return the COMPLETE deck in the same format, language and schemaVersion as the existing deck below. Keep every id, speaker notes (notes), comments, picture crop, rotation, lists (list) and any field I did not ask you to change exactly as it is. Change only what I asked.');
    } else {
      if (skillApplied) lines.push(skillInstructions(lang, deckLang));
    lines.push((he ? 'החזר JSON בפורמט AI Studio Presentation Studio:\n' : 'Return JSON in the AI Studio Presentation Studio format:\n') + (deckLang === 'en' ? SCHEMA_EN : SCHEMA));
    }
    if (goal === 'improve' && source !== 'file' && typeof o.deckJson === 'string' && o.deckJson.length <= MAX_DECK_CHARS && /"paragraphs"\s*:/.test(o.deckJson)) {
      rules.push(he
        ? 'במצגת הקיימת יש עיצוב בתוך הטקסט (paragraphs ו־runs). בטקסט שאינך משנה, השאר את המבנה הזה כמות שהוא.'
        : 'The existing deck has formatting inside text (paragraphs and runs). For text you do not change, keep that structure exactly as is.');
    }
    if (editInPlace && o.assetTokens === true) {
      rules.push(he
        ? 'תמונות מופיעות כאסימון "asset:<id>" בשדה src. החזר כל אסימון כזה בדיוק כפי שהוא, באותו אובייקט (אותו id, סוג image), פעם אחת בלבד. אל תמציא, תשכפל או תעביר אסימונים.'
        : 'Pictures appear as a token "asset:<id>" in the src field. Return each token exactly as written, on the same object (same id, type image), once only. Do not invent, duplicate or move tokens.');
      warnings.push(he
        ? 'התמונות נשארות במכשיר שלך ולא נשלחות. ה־AI לא יכול לראות אותן, רק להשאיר או להסיר הפניה. אחרי החזרה ההשוואה תציג כל תמונה שהוסרה או שהמיקום, הגודל או החיתוך שלה השתנו.'
        : 'Your pictures stay on this device and are not sent. The AI cannot see them, it can only keep or remove a reference. After the reply, the comparison lists every picture that was removed or whose position, size or crop changed.');
    }
    lines.push((he ? 'כללים:\n- ' : 'Rules:\n- ') + rules.join('\n- '));

    if (goal === 'improve') {
      if (source === 'file') {
        lines.push(he ? 'המצגת הקיימת מצורפת כקובץ לשיחה הזאת. בנה אותה מחדש בפורמט למעלה.' : 'My existing deck is attached to this chat as a file. Rebuild it in the format above.');
      } else {
        const json = typeof o.deckJson === 'string' ? o.deckJson : '';
        if (json && json.length <= MAX_DECK_CHARS && typeof o.requestCode === 'string' && /^QX-[A-Z2-7]{8}$/.test(o.requestCode)) {
          lines.push(he
            ? 'קוד בקשה: ' + o.requestCode + '\nהחזר את הקוד הזה בדיוק, ללא שינוי, כשדה ברמה העליונה בשם "requestCode" ב־JSON שתחזיר. הקוד מקשר את התשובה להעתקה הזו. הוא לא מוכיח מי כתב אותה.'
            : 'Request code: ' + o.requestCode + '\nReturn this exact code, unchanged, as a top-level field named "requestCode" in the JSON you return. It links the reply to this copy. It does not prove who wrote it.');
        }
        if (!json) warnings.push(he ? 'אין מצגת פעילה לשילוב בפרומפט.' : 'No active deck to include in the prompt.');
        else if (json.length > MAX_DECK_CHARS) {
          warnings.push(he ? 'המצגת גדולה מדי להדבקה בפרומפט. שמור JSON (שמירה) וצרף אותו כקובץ בשיחה.' : 'The deck is too large to paste into a prompt. Save the JSON and attach it as a file in the chat.');
          lines.push(he ? 'המצגת הקיימת מצורפת כקובץ JSON לשיחה.' : 'My existing deck is attached to the chat as a JSON file.');
        } else lines.push((he ? 'המצגת הקיימת (JSON):\n' : 'Existing deck (JSON):\n') + json);
      }
    }

    const steps = [];
    if (goal === 'create') {
      steps.push(he ? 'העתק את הפרומפט.' : 'Copy the prompt.');
      steps.push(he ? 'הדבק אותו בצ׳אט ה־AI שבחרת (כל ספק שתרצה).' : 'Paste it into the AI chat you choose (any provider).');
      steps.push(he ? 'חזור לכאן, פתח "הדבקת JSON" והדבק את התשובה. נוצר פרויקט חדש.' : 'Come back, open "Paste JSON" and paste the answer. A new project is created.');
    } else if (source === 'file') {
      steps.push(he ? 'העתק את הפרומפט.' : 'Copy the prompt.');
      steps.push(he ? 'פתח צ׳אט AI, צרף את קובץ המצגת והדבק את הפרומפט. (אנחנו לא מעלים את הקובץ בשבילך.)' : 'Open an AI chat, attach your deck file and paste the prompt. (We do not upload the file for you.)');
      steps.push(he ? 'הדבק כאן את ה־JSON שהתקבל דרך "הדבקת JSON". המצגת המקורית לא נמחקת.' : 'Paste the returned JSON here via "Paste JSON". Your original is not deleted.');
    } else if (goal === 'improve' && o.scopeCount > 0 && typeof o.deckJson === 'string' && o.deckJson.length > MAX_DECK_CHARS) {
      steps.push(he
        ? 'ה־' + o.scopeCount + ' שקופיות שנבחרו גדולות מדי לפרומפט (מעל ' + MAX_DECK_CHARS + ' תווים), ולכן לא יועתק JSON. בחר פחות שקופיות ואז העתק. כמה שקופיות נכנסות תלוי במצגת.'
        : 'The ' + o.scopeCount + ' selected slides are too large for the prompt (over ' + MAX_DECK_CHARS + ' characters), so no JSON will be copied. Select fewer slides, then copy. How many fit depends on the deck.');
      steps.push(he
        ? 'או השתמש במסלול הקובץ: שמור JSON וצרף אותו בצ׳אט. התשובה תיכנס כפרויקט חדש, לא כשינוי שנבדק במצגת הזאת.'
        : 'Or use the file route: save the deck JSON and attach it in the chat. The answer then imports as a new project, not as a reviewed change to this deck.');
    } else if (goal === 'improve' && o.scopeCount > 0) {
      steps.push(he ? 'העתק את הפרומפט (הוא כולל רק את ' + o.scopeCount + ' השקופיות שנבחרו).' : 'Copy the prompt (it holds only the ' + o.scopeCount + ' selected slides).');
      steps.push(he ? 'הדבק בצ׳אט ה־AI שבחרת.' : 'Paste it into the AI chat you choose.');
      steps.push(he
        ? 'הדבק כאן את התשובה דרך "הדבקת JSON". נפתחת השוואה לבדיקה במצגת הזאת, רק השקופיות שנבחרו יכולות להשתנות, ואפשר לבטל (Undo) עד טעינה מחדש או סגירה. תשובה בלי קוד הבקשה התואם נדחית.'
        : 'Paste the answer here via "Paste JSON". It opens a review on this deck. Only the selected slides can change, and Undo restores them until you reload or close. A reply without the matching request code is refused.');
    } else {
      steps.push(he ? 'העתק את הפרומפט (כולל המצגת הנוכחית).' : 'Copy the prompt (it includes the current deck).');
      steps.push(he ? 'הדבק בצ׳אט ה־AI שבחרת.' : 'Paste it into the AI chat you choose.');
      steps.push(he ? 'הדבק כאן את התשובה דרך "הדבקת JSON". זה נשמר כפרויקט חדש, והמקור נשאר.' : 'Paste the answer here via "Paste JSON". It is saved as a new project and the original stays.');
    }
    steps.push(he ? 'הרץ "בדיקת איכות" ותקן מה שסומן.' : 'Run "Quality review" and fix what it flags.');
    steps.push(he ? P.exportHe : P.exportEn);

    return {
      goal, platform: plat, skillApplied, platformLabel: P[lang], prompt: lines.join('\n\n'), steps, warnings,
      platformNote: he ? P.noteHe : P.noteEn, platformVerified: !!P.checked,
      intermediateNote: plat === 'studio' ? '' : (he
        ? 'ה־JSON הוא פורמט עבודה ביניים: ה־AI שלך מחזיר אותו, אנחנו הופכים אותו למצגת הניתנת לעריכה, ואז מייצאים PPTX ל־' + P.he + '. זה המסלול הנוכחי שלנו, לא בהכרח המסלול היחיד האפשרי.'
        : 'The JSON is a working format in the middle: your AI returns it, we turn it into an editable deck, then export a PPTX for ' + P.en + '. This is our current route, not necessarily the only possible one.'),
    };
  }


  const GEOMETRY_KEYS = ['x', 'y', 'w', 'h'];
  const STYLE_KEYS = ['fontSize', 'color', 'bold', 'italic', 'underline', 'fontFamily', 'align', 'dir', 'opacity', 'shape', 'radius', 'stroke', 'strokeWidth'];
  const RUN_STYLE_KEYS = ['bold', 'italic', 'underline', 'color', 'fontSize', 'fontFamily'];
  function hasRichRuns(o) {
    return !!(o && o.type === 'text' && Array.isArray(o.paragraphs) && o.paragraphs.some(p => p && Array.isArray(p.runs) && p.runs.some(r => r && RUN_STYLE_KEYS.some(k => r[k] !== undefined))));
  }
  function countRich(deck) {
    let n = 0;
    for (const s of ((deck && deck.slides) || [])) for (const o of ((s && s.objects) || [])) if (hasRichRuns(o)) n++;
    return n;
  }

  function textObjects(slide) {
    return ((slide && slide.objects) || []).filter(o => o && o.type === 'text').map(o => ({
      id: typeof o.id === 'string' ? o.id : '',
      text: String(o.text == null ? '' : o.text).trim(),
      lists: JSON.stringify(o.paragraphs?.flatMap((p, index) => p?.list ? [[index, p.list, p.level ?? 0]] : []) || []),
    }));
  }

  function texts(slide) {
    return ((slide && slide.objects) || []).filter(o => o && o.type === 'text').map(o => String(o.text == null ? '' : o.text).trim());
  }

  /* Honest text-level comparison of an improved deck against the deck that was sent.
     It cannot judge relevance, facts or design. It reports what changed and which objects the
     local review flagged that came back with identical text, so a person can decide if they belong. */
  function compareDecks(before, after, issues) {
    const bs = (before && before.slides) || [], as = (after && after.slides) || [];
    const slides = [];
    const MAX_SHOWN = 4, MAX_CHARS = 140;
    const cap = t => { const x = String(t); return x.length > MAX_CHARS ? x.slice(0, MAX_CHARS) + '...' : x; };
    // A pair whose old and new text share the first MAX_CHARS characters would look identical when capped.
    // Then show a window that starts shortly before the first difference. differsAt is 1-based, counted in
    // JavaScript UTF-16 code units (not code points). This is a pointer to the first difference, not a full diff.
    const pairView = (x, y) => {
      if (x === y || cap(x) !== cap(y)) return { before: cap(x), after: cap(y) };
      let d = 0; const n = Math.min(x.length, y.length);
      while (d < n && x.charCodeAt(d) === y.charCodeAt(d)) d++;
      let start = Math.max(0, d - 20);
      if (start > 0 && start < x.length && /[\uDC00-\uDFFF]/.test(x[start])) start--;
      const win = t => (start > 0 ? '...' : '') + t.slice(start, start + MAX_CHARS) + (t.length > start + MAX_CHARS ? '...' : '');
      return { before: win(x), after: win(y), differsAt: d + 1 };
    };
    // Slides are paired by identical non-empty slide id first. Slides left without an id match are paired by
    // position among the unmatched ones only (matchedBy 'position'). A slide is never paired twice.
    const sid = sl => (sl && typeof sl.id === 'string' ? sl.id : '');
    const beforeById = new Map();
    bs.forEach((sl, k) => { const id = sid(sl); if (id && !beforeById.has(id)) beforeById.set(id, k); });
    const usedBefore = new Set(), partner = new Array(as.length).fill(-1), how = new Array(as.length).fill('');
    as.forEach((sl, k) => { const id = sid(sl), m = id ? beforeById.get(id) : undefined; if (m !== undefined && !usedBefore.has(m)) { usedBefore.add(m); partner[k] = m; how[k] = 'id'; } });
    const freeBefore = []; bs.forEach((_, k) => { if (!usedBefore.has(k)) freeBefore.push(k); });
    let fb = 0;
    as.forEach((_, k) => { if (partner[k] < 0 && fb < freeBefore.length) { partner[k] = freeBefore[fb++]; how[k] = 'position'; } });
    // moved = the slide's order among id-matched slides changed. An inserted or deleted neighbor alone does not count.
    const idB = [...as.keys()].filter(k => how[k] === 'id').map(k => partner[k]).sort((x, y) => x - y);
    const idA = [...as.keys()].filter(k => how[k] === 'id');
    const entries = as.map((_, k) => ({ bi: partner[k], ai: k, by: how[k] }));
    for (; fb < freeBefore.length; fb++) entries.push({ bi: freeBefore[fb], ai: -1, by: '' });
    for (const en of entries) {
      const i = en.ai >= 0 ? en.ai : en.bi;
      const b = textObjects(en.bi >= 0 ? bs[en.bi] : null), a = textObjects(en.ai >= 0 ? as[en.ai] : null);
      const beforeByObjectId = new Map(b.filter(o => o.id).map(o => [o.id, o]));
      const listChanges = a.filter(o => beforeByObjectId.has(o.id) && beforeByObjectId.get(o.id).lists !== o.lists).length;
      const left = a.slice();
      let kept = 0;
      const gone = [];
      for (const t of b) { const k = left.findIndex(x => x.text === t.text); if (k >= 0) { left.splice(k, 1); kept++; } else gone.push(t); }
      // Pair a replaced text with its new text only when both objects carry the same non-empty id.
      const pairs = [];
      const onlyGone = [];
      for (const g of gone) {
        const k = g.id ? left.findIndex(x => x.id === g.id) : -1;
        if (k >= 0) { pairs.push(pairView(g.text, left[k].text)); left.splice(k, 1); } else onlyGone.push(g);
      }
      // Everything that is not plain text: notes, picture crop, rotation, picture source and shapes/pictures that vanished. Reported, never judged.
      const other = [];
      const bsl = en.bi >= 0 ? bs[en.bi] : null, asl = en.ai >= 0 ? as[en.ai] : null;
      if (bsl && asl) {
        const nb = String(bsl.notes == null ? '' : bsl.notes).trim(), na = String(asl.notes == null ? '' : asl.notes).trim();
        if (nb && !na) other.push({ kind: 'notes-removed' }); else if (nb !== na) other.push({ kind: 'notes-changed' });
        const nonText = sl => (sl.objects || []).filter(o => o && o.type !== 'text');
        const nbObjs = nonText(bsl), naObjs = nonText(asl);
        if (nbObjs.length !== naObjs.length) other.push({ kind: 'objects-count', before: nbObjs.length, after: naObjs.length });
        let geo = 0, sty = 0;
        const numEq = (x, y) => (Number(x) || 0) === (Number(y) || 0);
        const afterById = new Map((asl.objects || []).filter(o => o && typeof o.id === 'string' && o.id).map(o => [o.id, o]));
        for (const ob of (bsl.objects || [])) {
          const oa = ob && typeof ob.id === 'string' ? afterById.get(ob.id) : null;
          if (!oa) continue;
          const same = (x, y) => JSON.stringify(x == null ? null : x) === JSON.stringify(y == null ? null : y);
          const cb = ob.crop && Object.values(ob.crop).some(v => v), ca = oa.crop && Object.values(oa.crop).some(v => v);
          if (cb && !same(ob.crop, oa.crop)) other.push({ kind: ca ? 'crop-changed' : 'crop-removed' });
          if ((ob.rotation || 0) !== (oa.rotation || 0)) other.push({ kind: 'rotation-changed' });
          if (ob.type === 'image' && ob.src && ob.src !== oa.src) other.push({ kind: 'image-source-changed' });
          geo += GEOMETRY_KEYS.some(k => !numEq(ob[k], oa[k])) ? 1 : 0;
          sty += STYLE_KEYS.some(k => !same(ob[k], oa[k])) ? 1 : 0;
        }
        if (geo) other.push({ kind: 'geometry-changed', count: geo });
        if (sty) other.push({ kind: 'style-changed', count: sty });
        if (bsl.background !== asl.background) other.push({ kind: 'background-changed' });
        const idsB = new Set(nbObjs.map(o => o && o.id).filter(Boolean)), idsA = new Set(naObjs.map(o => o && o.id).filter(Boolean));
        if (nbObjs.length === naObjs.length && ([...idsB].some(i => !idsA.has(i)) || [...idsA].some(i => !idsB.has(i)))) other.push({ kind: 'objects-replaced' });
      }
      slides.push({
        index: i, beforeIndex: en.bi, matchedBy: en.by, moved: en.by === 'id' && idB.indexOf(en.bi) !== idA.indexOf(en.ai), existsBefore: en.bi >= 0, existsAfter: en.ai >= 0, kept, removed: gone.length, added: left.length + pairs.length,
        ...(listChanges ? { listChanges } : {}), ...(other.length ? { other } : {}), pairs: pairs.slice(0, MAX_SHOWN), removedTexts: onlyGone.slice(0, MAX_SHOWN).map(x => cap(x.text)), addedTexts: left.slice(0, MAX_SHOWN).map(x => cap(x.text)),
        hiddenCount: Math.max(0, pairs.length - MAX_SHOWN) + Math.max(0, onlyGone.length - MAX_SHOWN) + Math.max(0, left.length - MAX_SHOWN),
      });
    }
    const carried = [];
    const seen = new Set();
    for (const it of (Array.isArray(issues) ? issues : [])) {
      if (!Number.isInteger(it && it.slideIndex) || !Number.isInteger(it.objectIndex)) continue;
      if (!['outside-slide', 'clipped-text', 'small-text', 'invalid-geometry'].includes(it.code)) continue;
      const o = bs[it.slideIndex] && bs[it.slideIndex].objects && bs[it.slideIndex].objects[it.objectIndex];
      if (!o || o.type !== 'text') continue;
      const t = String(o.text == null ? '' : o.text).trim();
      const key = it.slideIndex + '|' + it.objectIndex;
      if (!t || seen.has(key)) continue;
      const si = as.findIndex(s => texts(s).includes(t));
      if (si >= 0) { seen.add(key); carried.push({ slideBefore: it.slideIndex + 1, slideAfter: si + 1, code: clean(it.code, 60), text: t.slice(0, 80) }); }
    }
    const cn = d => (d && Array.isArray(d.comments) ? d.comments.length : 0);
    // Comments matched by id: a replaced text, a flipped resolved flag, ids that vanished or appeared (same count included).
    const cmap = d => new Map((d && Array.isArray(d.comments) ? d.comments : []).filter(c => c && typeof c.id === 'string').map(c => [c.id, c]));
    const cB = cmap(before), cA = cmap(after);
    let cChanged = 0, cRemoved = 0, cAdded = 0;
    for (const [id, c] of cB) { const n = cA.get(id); if (!n) cRemoved++; else if (n.text !== c.text || n.resolved !== c.resolved) cChanged++; }
    for (const id of cA.keys()) if (!cB.has(id)) cAdded++;
    return { slidesBefore: bs.length, slidesAfter: as.length, slides, carried, commentsBefore: cn(before), commentsAfter: cn(after), commentsChanged: cChanged, commentsRemoved: cRemoved, commentsAdded: cAdded, richBefore: countRich(before), richAfter: countRich(after) };
  }

  /* Font names in an AI reply that the editor does not have. The editor shows them as Arial. */
  function unsupportedFonts(raw) {
    const found = new Set();
    for (const s of ((raw && raw.slides) || [])) for (const o of ((s && s.objects) || [])) {
      if (o && o.type === 'text' && o.fontFamily != null && !SUPPORTED_FONTS.includes(o.fontFamily)) found.add(clean(o.fontFamily, 40));
    }
    return Array.from(found);
  }

  return { buildGuide, compareDecks, unsupportedFonts, SUPPORTED_FONTS, PLATFORMS: Object.keys(PLATFORMS), MAX_DECK_CHARS };
});
