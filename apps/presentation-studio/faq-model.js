// K182: built-in FAQ help. No model, no network: retrieval runs locally over the curated entries below.
// Answers must stay honest about what the app does (no "secure", no fidelity promises; PowerPoint playback is not tested).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AIStudioFaq = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const LIMITS = Object.freeze({ questionChars: 500 });
  const CONTACT_META = 'ai-studio-support-contact';
  const rich = () => (typeof module === 'object' && module.exports) ? require('./richtext.js') : (typeof window !== 'undefined' ? window.AIStudioRich : null);
  const clean = (s) => { const R = rich(); const v = String(s == null ? '' : s); return R ? R.cleanText(v) : v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uFEFF]/g, ''); };

  // Each entry: stable id, search keys and the text in both languages. Keys are matched after normalization
  // (lowercase, punctuation stripped). Keys of 3 chars or less match whole words only, so "ai" does not hit "said".
  const FAQ = Object.freeze([
    { id: 'export-pptx', keys: { he: ['ייצוא', 'פאוורפוינט', 'powerpoint', 'pptx', 'להוריד'], en: ['export', 'powerpoint', 'pptx', 'download'] },
      q: { he: 'איך מייצאים ל־PowerPoint?', en: 'How do I export to PowerPoint?' },
      a: { he: 'בלחיצה על "ייצוא PPTX" בתפריט הקובץ מקבלים קובץ ‎.pptx להורדה. אנימציות כניסה מיוצאות באופן חלקי, וההפעלה ב־PowerPoint עצמו לא נבדקה. אפשר גם לשמור עותק ‎.json מלא של המצגת מאותו תפריט.', en: 'Use "Export PPTX" in the file menu to download a .pptx file. Entrance animations export only in part, and playback in PowerPoint itself was not tested. You can also save a full .json copy of the deck from the same menu.' } },
    { id: 'import-pptx', keys: { he: ['ייבוא', 'פתיחה', 'פותחים', 'pptx', 'pdf', 'קובץ', 'קובץ קיים'], en: ['import', 'open', 'pptx', 'pdf', 'existing'] },
      q: { he: 'איך פותחים קובץ PowerPoint או PDF קיים?', en: 'How do I open an existing PowerPoint or PDF file?' },
      a: { he: 'בוחרים את הקובץ בכפתור הייבוא בעמוד הבית. לפני הפתיחה מוצג מסך סקירה שמראה מה נכנס. הייבוא משחזר את התוכן, אבל אינו מבטיח זהות מלאה מול המקור, במיוחד באלמנטים מורכבים.', en: 'Pick the file with the import button on the home page. A review screen shows what comes in before it opens. Import reconstructs the content but does not promise a perfect match with the source, especially for complex elements.' } },
    { id: 'add-text', keys: { he: ['טקסט', 'כותרת', 'תיבת טקסט', 'לכתוב'], en: ['text', 'title', 'write', 'type'] },
      q: { he: 'איך מוסיפים ועורכים טקסט?', en: 'How do I add and edit text?' },
      a: { he: 'מוסיפים תיבת טקסט מסרגל ההוספה ולוחצים עליה כדי לכתוב ישירות בשקופית. הגופן, הגודל, הצבע והיישור נמצאים בלוח הצד כשהתיבה נבחרת.', en: 'Add a text box from the add toolbar, then click it to type directly on the slide. Font, size, color and alignment are in the side panel while the box is selected.' } },
    { id: 'shapes', keys: { he: ['צורה', 'צורות', 'אליפסה', 'חץ', 'מלבן', 'קו'], en: ['shape', 'ellipse', 'arrow', 'rectangle', 'line'] },
      q: { he: 'איך מוסיפים צורות וחצים?', en: 'How do I add shapes and arrows?' },
      a: { he: 'סרגל ההוספה כולל צורות: מלבן, אליפסה, קו עם חצים ועוד. אחרי הבחירה אפשר לשנות צבע, מסגרת, צל וסיבוב בלוח הצד.', en: 'The add toolbar has shapes: rectangle, ellipse, line with arrows and more. Once a shape is selected you can change its color, outline, shadow and rotation in the side panel.' } },
    { id: 'images', keys: { he: ['תמונה', 'תמונות', 'הוספת תמונה', 'חיתוך'], en: ['image', 'picture', 'photo', 'crop'] },
      q: { he: 'איך מוסיפים תמונות?', en: 'How do I add images?' },
      a: { he: 'מוסיפים תמונה מהמכונה מסרגל ההוספה. אפשר לגרור, לשנות גודל ולחתוך. תיאור התמונה (טקסט חלופי) נערך בלוח הצד.', en: 'Add an image from your machine with the add toolbar. You can drag, resize and crop it. The image description (alt text) is edited in the side panel.' } },
    { id: 'slides-manage', keys: { he: ['שקופית', 'שקופיות', 'הוספת שקופית', 'מחיקה', 'שכפול', 'סדר'], en: ['slide', 'slides', 'add', 'delete', 'duplicate', 'reorder'] },
      q: { he: 'איך מוסיפים, משכפלים ומסדרים שקופיות?', en: 'How do I add, duplicate and reorder slides?' },
      a: { he: 'ברצועת השקופיות משמאל: ‎+ מוסיף שקופית, ותפריט כל שקופית נותן שכפול, מחיקה והעברה למעלה או למטה. גם קיצורי המקלדת הרשומים בעזרה פועלים שם.', en: 'In the slide rail on the left: + adds a slide, and each slide\'s menu offers duplicate, delete and move up or down. The keyboard shortcuts listed under Help work there too.' } },
    { id: 'animations', keys: { he: ['אנימציה', 'אנימציות', 'כניסה', 'מעבר', 'תנועה'], en: ['animation', 'entrance', 'transition', 'motion'] },
      q: { he: 'איך מוסיפים אנימציות ומעברים?', en: 'How do I add animations and transitions?' },
      a: { he: 'לאלמנט נבחר מוסיפים אנימציית כניסה בלוח הצד, ולשקופית קובעים מעבר בהגדרות השקופית. בייצוא ל־PPTX האנימציות נשמרות רק באופן חלקי, וההפעלה ב־PowerPoint לא נבדקה.', en: 'A selected object gets an entrance animation from the side panel, and a slide gets a transition in the slide settings. PPTX export keeps animations only in part, and playback in PowerPoint was not tested.' } },
    { id: 'present', keys: { he: ['הצגה', 'להציג', 'מציגים', 'מסך מלא', 'f5', 'מנוהל מצגת'], en: ['present', 'slideshow', 'full screen', 'f5', 'presenter'] },
      q: { he: 'איך מציגים את המצגת?', en: 'How do I present the deck?' },
      a: { he: '‎F5 או כפתור "מצב הצגה" פותח את ההצגה במסך מלא. חצים או מקש רווח מקדמים, ו־Escape יוצא. קיימת גם קונסולת מציג עם הערות ותזמון.', en: 'F5 or the "Present" button opens the slideshow full screen. Arrows or the space bar advance, Escape exits. A presenter console with notes and timing is also available.' } },
    { id: 'notes-comments', keys: { he: ['הערות', 'הערות דובר', 'תגובה', 'תגובות'], en: ['notes', 'speaker notes', 'comment', 'comments'] },
      q: { he: 'איפה הערות הדובר והתגובות?', en: 'Where are speaker notes and comments?' },
      a: { he: 'הערות דובר נכתבות לכל שקופית בלוח ההערות. תגובות מנוהלות בפאנל התגובות, אפשר לפתור או להסתיר פתורות. תגובה שהייבוא לא הצליח לשמור מוצגת בהודעה גלויה בטעינה, לעולם לא בשקט.', en: 'Speaker notes are written per slide in the notes panel. Comments are managed in the comments panel, where you can resolve them or hide resolved ones. A comment the import could not keep is reported in a visible notice on load, never silently.' } },
    { id: 'backup', keys: { he: ['גיבוי', 'מגבים', 'שחזור', 'משחזרים', 'ספרייה', 'גיבויים'], en: ['backup', 'restore', 'library', 'backups'] },
      q: { he: 'איך מגבים ומשחזרים מצגות?', en: 'How do I back up and restore decks?' },
      a: { he: 'ספריית המצגות נשמרת בדפדפן. מתפריט הספרייה אפשר להוריד גיבוי מוצפן ולשחזר אותו מאוחר יותר. שומרים את קובץ הגיבוי במקום משלכם; השחזור דורש את הסיסמה שנבחרה בגיבוי.', en: 'The project library is stored in the browser. From the library menu you can download an encrypted backup and restore it later. Keep the backup file somewhere of your own; restoring needs the password chosen at backup time.' } },
    { id: 'shortcuts', keys: { he: ['קיצור', 'קיצורי מקלדת', 'מקלדת'], en: ['shortcut', 'keyboard', 'hotkey'] },
      q: { he: 'איפה רשימת קיצורי המקלדת?', en: 'Where is the keyboard shortcut list?' },
      a: { he: 'בלוח הצד, תחת "עזרה", הכפתור "קיצורי מקלדת" פותח את הרשימה המלאה. חלק מהמקשים עלולים להיתפס על ידי הדפדפן או מערכת ההפעלה.', en: 'In the side panel under "Help", the "Keyboard shortcuts" button opens the full list. Some keys may be taken by the browser or operating system.' } },
    { id: 'ask-ai', keys: { he: ['בינה מלאכותית', 'מודל', 'gpt', 'ai', 'מפתח'], en: ['ai', 'gpt', 'model', 'api key', 'free model'] },
      q: { he: 'איך עובד "שאל AI"?', en: 'How does "Ask AI" work?' },
      a: { he: '"שאל AI" שולח את הבקשה לספק שאתם בוחרים עם מפתח API משלכם, רק אחרי לחיצה על "שלח" וסימון האישור. יש גם אפשרות חינמית (Nemotron דרך OpenRouter); נקודות חינמיות עשויות לשמור בקשות, ומגבלות קצב חלות. התשובה נפתחת בסקירת ייבוא רגילה ואינה מוחלת לבד. הבוט הזה, לעומת זאת, עונה מתוך רשימת שאלות מובנית בלבד, בלי AI ובלי שליחת דבר.', en: '"Ask AI" sends your request to a provider you choose with your own API key, only after you press Send and tick the consent box. A free option exists (Nemotron via OpenRouter); free endpoints may keep prompts and rate limits apply. The reply opens in the normal import review and is never applied by itself. This help bot, by contrast, answers from a built-in FAQ only, with no AI and nothing sent anywhere.' } },
    { id: 'charts', keys: { he: ['תרשים', 'גרף', 'עמודות', 'נתונים'], en: ['chart', 'graph', 'column', 'data'] },
      q: { he: 'איך מוסיפים תרשימים ונתונים?', en: 'How do I add charts and data?' },
      a: { he: 'סרגל ההוספה כולל תרשים עמודות (כולל מוערם) ופסי נתונים. הערכים והתוויות נערכים בלוח הצד אחרי בחירת התרשים.', en: 'The add toolbar has a column chart (including stacked) and data bars. Values and labels are edited in the side panel after selecting the chart.' } },
    { id: 'brand', keys: { he: ['לוגו', 'מותג', 'מיתוג', 'מספר שקופית', 'מספרי שקופיות'], en: ['logo', 'brand', 'slide number'] },
      q: { he: 'איך מוסיפים לוגו ומספרי שקופיות?', en: 'How do I add a logo and slide numbers?' },
      a: { he: 'ערכת המותג שומרת צבעים ולוגו לשימוש חוזר, וחותמת הלוגו מוסיפה אותו לכל השקופיות בבת אחת. מספרי שקופיות מופעלים מדווח ההגדרות שלהם.', en: 'The brand kit stores colors and a logo for reuse, and the logo stamp adds it to every slide at once. Slide numbers are turned on from their own settings dialog.' } },
    { id: 'language-theme', keys: { he: ['שפה', 'אנגלית', 'עברית', 'ערכת נושא', 'כהה', 'בהיר'], en: ['language', 'english', 'hebrew', 'theme', 'dark', 'light'] },
      q: { he: 'איך מחליפים שפה או ערכת נושא?', en: 'How do I switch language or theme?' },
      a: { he: 'כפתור השפה בעמוד הבית מחליף בין עברית לאנגלית, כולל כיוון הממשק. ערכת הנושא (בהירה או כהה) מוחלפת בכפתור ערכת הנושא.', en: 'The language button on the home page switches between Hebrew and English, including the interface direction. The theme (light or dark) is switched with the theme button.' } }
  ]);

  // Lowercase, punctuation stripped, whitespace collapsed. Hebrew and Latin letters and digits are kept.
  function normalize(s) {
    return clean(s).slice(0, LIMITS.questionChars).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  function score(questionNorm, entry) {
    if (!questionNorm) return 0;
    const words = new Set(questionNorm.split(' '));
    const seen = new Set();
    let total = 0;
    for (const lang of ['he', 'en']) {
      for (const rawKey of entry.keys[lang]) {
        const key = normalize(rawKey);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const hit = key.length <= 3 ? words.has(key) : questionNorm.includes(key);
        if (hit) total += key.length;
      }
    }
    return total;
  }

  // Returns { entry, score } for the best matching FAQ entry, or null when nothing matches.
  function answer(question, lang) {
    const norm = normalize(question);
    if (!norm) return null;
    let best = null, bestScore = 0;
    for (const entry of FAQ) {
      const s = score(norm, entry);
      if (s > bestScore) { best = entry; bestScore = s; }
    }
    if (!best) return null;
    const l = lang === 'he' ? 'he' : 'en';
    return { id: best.id, q: best.q[l], a: best.a[l], score: bestScore };
  }

  // The contact route is a config value: <meta name="ai-studio-support-contact" content="...">. Until it is set to a
  // valid https URL or mailto address, the fallback shows no link at all (per main, 01:40: hidden until set).
  function contactRoute(doc) {
    const d = doc || (typeof document !== 'undefined' ? document : null);
    if (!d || !d.querySelector) return null;
    const m = d.querySelector('meta[name="' + CONTACT_META + '"]');
    const v = m && typeof m.content === 'string' ? m.content.trim() : '';
    if (/^https:\/\/[^\s"<>]{1,300}$/.test(v)) return { kind: 'link', href: v };
    if (/^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(v)) return { kind: 'email', href: v };
    return null;
  }

  return Object.freeze({ FAQ, LIMITS, CONTACT_META, normalize, answer, contactRoute });
});
