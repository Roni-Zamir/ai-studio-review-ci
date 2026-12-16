(function (root, factory) { if (typeof module === 'object' && module.exports) module.exports = factory(); else root.HomeModel = factory(); })(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PLATFORMS = [
    { id: 'presentation', href: '/', ready: true, icon: '▦', hue: 262 },
    { id: 'image', href: null, ready: false, icon: '◐', hue: 190 },
    { id: 'video', href: null, ready: false, icon: '▶', hue: 20 },
    { id: 'code', href: null, ready: false, icon: '</>', hue: 160 },
    { id: 'document', href: null, ready: false, icon: '☰', hue: 45 },
    { id: 'audio', href: null, ready: false, icon: '♪', hue: 300 },
    { id: 'quiz', href: null, ready: false, icon: '?', hue: 330 }
  ];
  const GALLERY = [
    { id: 'g1', platform: 'presentation', type: 'pptx', title: { he: 'מצגת משקיעים (דוגמה)', en: 'Investor deck (sample)' }, when: { he: 'לפני שעה', en: '1 hour ago' } },
    { id: 'g2', platform: 'presentation', type: 'html', title: { he: 'השקת מוצר (דוגמה)', en: 'Product launch (sample)' }, when: { he: 'אתמול', en: 'Yesterday' } },
    { id: 'g3', platform: 'presentation', type: 'pptx', title: { he: 'דוח רבעוני (דוגמה)', en: 'Quarterly report (sample)' }, when: { he: 'לפני 3 ימים', en: '3 days ago' } },
    { id: 'g4', platform: 'presentation', type: 'pdf', title: { he: 'הצעת מחיר (דוגמה)', en: 'Price proposal (sample)' }, when: { he: 'השבוע', en: 'This week' } }
  ];
  const TYPES = ['all', 'pptx', 'pdf', 'html'];
  const LANGS = { he: { dir: 'rtl', name: 'עברית' }, en: { dir: 'ltr', name: 'English' } };
  const T = {
    he: {
      brand: 'AI Studio', menu: 'תפריט', close: 'סגירה', browse: 'עיון בכלים', lang: 'שפה', home: 'בית', gallery: 'הגלריה שלי', tools: 'כלים',
      mockBadge: 'הדגמה מקומית בלבד, אין חשבונות אמיתיים', assumed: 'רק "מצגות" פעיל כרגע, השאר בדרך',
      heroTitle: 'ליצור תוכן ששווה זהב, צעד אחר צעד', heroText: 'AI Studio הוא המקום המושלם לבניית מצגות, סרטונים ומסמכים עם בינה מלאכותית, מהרגע בו נולד הרעיון עד לתוצר הסופי. בוחרים כלי, והמערכת מלווה אתכם לאורך כל הדרך',
      start: 'התחלת יצירה', galleryTitle: 'הגלריה האישית', galleryNote: 'פריטי דוגמה בלבד. בגרסה האמיתית יופיעו כאן העבודות ששמרתם בענן.',
      filterType: 'סוג קובץ', filterPlatform: 'פלטפורמה', all: 'הכול', empty: 'אין פריטים לסינון הזה', toolsTitle: 'הפלטפורמות שלנו',
      open: 'פתיחה', soon: 'בקרוב', comingSoon: 'בקרוב',
      p_presentation: ['מצגות', 'בונים מצגת מלאה עם עורך חזותי, ייבוא PPTX וייצוא'], p_image: ['תמונות', 'בקרוב'], p_video: ['וידאו', 'בקרוב'], p_code: ['קוד', 'בקרוב'], p_document: ['מסמכים', 'בקרוב'], p_audio: ['אודיו', 'בקרוב'], p_quiz: ['חידונים', 'בקרוב'],
      type_pptx: 'PPTX', type_pdf: 'PDF', type_html: 'HTML',
      inviteTitle: 'הוזמנתם לנסות את AI Studio', inviteText: 'זו הדגמה של AI Studio. ההזמנה מיועדת לכם בלבד.', inviteCheck: 'בודקים את ההזמנה', inviteOk: 'ההזמנה תקינה', inviteBad: 'קישור ההזמנה אינו תקין. בדקו שהעתקתם אותו במלואו', inviteContinue: 'המשך להתחברות',
      signinTitle: 'התחברות', user: 'שם משתמש', pass: 'סיסמה', captcha: 'אני לא רובוט (הדגמה)', signin: 'התחברות', needAll: 'צריך למלא שם משתמש וסיסמה ולסמן את האימות', twofaTitle: 'אימות דו‑שלבי', twofaText: 'הזינו קוד בן 6 ספרות (בהדגמה כל 6 ספרות מתקבלות)', twofaBad: 'הקוד צריך להיות 6 ספרות', verify: 'אימות',
      onbTitle: 'מתחילים', onb1: 'מכינים את המרחב שלכם', onb2: 'בוחרים כלי ראשון', onb3: 'מוכנים ליצור', enter: 'כניסה ל‑AI Studio', skip: 'דילוג',
      mockNote: 'שום דבר לא נשמר ולא נשלח. זו תצוגה בלבד.'
    },
    en: {
      brand: 'AI Studio', menu: 'Menu', close: 'Close', browse: 'Browse tools', lang: 'Language', home: 'Home', gallery: 'My gallery', tools: 'Tools',
      mockBadge: 'Local demo only, no real accounts', assumed: 'Only Presentations is live for now, the rest are on the way',
      heroTitle: 'Make work worth paying for, step by step', heroText: 'AI Studio is one place to build presentations, videos and documents with AI, from the first idea to the finished file. Pick a tool and it guides you the whole way.',
      start: 'Start creating', galleryTitle: 'Personal gallery', galleryNote: 'Sample items only. The real version will show the work you saved in the cloud.',
      filterType: 'File type', filterPlatform: 'Platform', all: 'All', empty: 'Nothing matches this filter', toolsTitle: 'Our platforms',
      open: 'Open', soon: 'Soon', comingSoon: 'Coming soon',
      p_presentation: ['Presentations', 'Build a full deck with a visual editor, PPTX import and export'], p_image: ['Images', 'Coming soon'], p_video: ['Video', 'Coming soon'], p_code: ['Code', 'Coming soon'], p_document: ['Documents', 'Coming soon'], p_audio: ['Audio', 'Coming soon'], p_quiz: ['Quizzes', 'Coming soon'],
      type_pptx: 'PPTX', type_pdf: 'PDF', type_html: 'HTML',
      inviteTitle: 'You were invited to try AI Studio', inviteText: 'This is a demo of AI Studio. The invitation is meant for you only.', inviteCheck: 'Checking your invitation', inviteOk: 'Invitation is valid', inviteBad: 'This invitation link is not valid. Check that you copied all of it', inviteContinue: 'Continue to sign in',
      signinTitle: 'Sign in', user: 'Username', pass: 'Password', captcha: 'I am not a robot (demo)', signin: 'Sign in', needAll: 'Enter a username and password and tick the check', twofaTitle: 'Two-step verification', twofaText: 'Enter a 6-digit code (in this demo any 6 digits are accepted)', twofaBad: 'The code must be 6 digits', verify: 'Verify',
      onbTitle: 'Getting started', onb1: 'Preparing your space', onb2: 'Choosing a first tool', onb3: 'Ready to create', enter: 'Enter AI Studio', skip: 'Skip',
      mockNote: 'Nothing is saved or sent. This is a display only.'
    }
  };
  function t(lang, key) { const l = T[lang] || T.he; return l[key] != null ? l[key] : T.he[key]; }
  // Short invite codes: 4+4 lowercase letters/digits, no look-alikes. MOCK check, format only.
  function inviteCodeOk(code) { return typeof code === 'string' && /^[a-hjkmnp-z2-9]{4}-[a-hjkmnp-z2-9]{4}$/.test(code); }
  function codeFromHash(hash) { const m = /^#\/invite\/([^/?#]+)\/?$/.exec(hash || ''); return m ? m[1] : null; }
  function codeFromLocation(path, hash) { const a = codeFromPath(path); return a !== null ? a : codeFromHash(hash); }
  function codeFromPath(path) { const m = /^\/invite\/([^/?#]+)\/?$/.exec(path || ''); return m ? m[1] : null; }
  function filterGallery(items, type, platform) { return items.filter(i => (type === 'all' || i.type === type) && (platform === 'all' || i.platform === platform)); }
  function signinCheck(f) { return !!(f && String(f.user || '').trim() && String(f.pass || '').length >= 1 && f.captcha === true); }
  function twofaOk(code) { return /^\d{6}$/.test(String(code || '')); }
  return { PLATFORMS, GALLERY, TYPES, LANGS, T, t, inviteCodeOk, codeFromPath, codeFromHash, codeFromLocation, filterGallery, signinCheck, twofaOk };
});
