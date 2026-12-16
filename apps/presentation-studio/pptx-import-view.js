/* Presentation Studio PPTX import staging: pure view-model over the mapper result.
   No DOM, no storage, no network. The result is always a partial import: the renderer model does not read theme,
   notes or slide backgrounds, so nothing here can say "complete". */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AIStudioPptxView = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const splitWhy = (why) => String(why || '').split(';').map((s) => s.trim()).filter(Boolean);
  const LUM = '(?:lumMod|lumOff) -?\\d{1,12}(?:, (?:lumMod|lumOff) -?\\d{1,12}){0,3}';
  const KEPT_SCHEME = new RegExp('^(?:solid fill|line) scheme [A-Za-z0-9]+ resolved through the slide master theme/clrMap to #[0-9A-F]{6}$');
  const KEPT_SCHEME_LUM = new RegExp('^solid fill scheme [A-Za-z0-9]+ with ' + LUM + ' resolved through the slide master theme/clrMap to #[0-9A-F]{6}$');
  const KEPT_SRGB_LUM = new RegExp('^solid fill srgb #?[0-9A-Fa-f]{6} with ' + LUM + ' mapped to #[0-9A-F]{6}$');
  const KEPT_RADIUS = /^corner radius from adj \d+ \([^)]*\) = \d+(\.\d+)?px$/;
  const KEPT_FILL_ALPHA = /^solid fill alpha \d+(?:\.\d+)?% mapped to shape opacity (?:\d+(?:\.\d+)?|0), base colour unchanged$/;
  const KEPT_RUN_COLOUR_INHERIT = /^run colour inherited from .+ \(level \d+\)$/;
  const KEPT_RUN_TYPEFACE_INHERIT = /^run typeface inherited from .+ \(level \d+\)$/;
  const KEPT_PARAGRAPH_INHERIT_SUBSET = /^paragraph \d+: .+ \(supported inheritance subset\)$/;
  const KEPT_THEME_FONT_RESOLVED = /^theme font reference \S+ resolved to .+$/;
  const isKeptColour = s => KEPT_SCHEME.test(s) || KEPT_SCHEME_LUM.test(s) || KEPT_SRGB_LUM.test(s);
  const isKeptRadius = s => KEPT_RADIUS.test(s);
  const isKeptFillAlpha = s => KEPT_FILL_ALPHA.test(s);
  const isKeptRunColourInherit = s => KEPT_RUN_COLOUR_INHERIT.test(s);
  const isKeptRunTypefaceInherit = s => KEPT_RUN_TYPEFACE_INHERIT.test(s);
  const isKeptParagraphInheritSubset = s => KEPT_PARAGRAPH_INHERIT_SUBSET.test(s);
  const isKeptThemeFontResolved = s => KEPT_THEME_FONT_RESOLVED.test(s);
  const isKeptListCarried = s => /list carried: /.test(s);
  const isKeptLineHeightSet = s => /line height set to /.test(s);
  const isKeptBarPlaced = s => /bar placed at y /.test(s);
  const isKeptSlideNumCarried = s => /slide-number field carried as a Studio slide number/.test(s);
  const isKeptInsets = s => /^text insets carried as Studio padding/.test(s);
  // PM-18c: with the alt flag on, a picture whose alt text came from the file is kept provenance, not a loss.
  const isKeptAlt = s => /^picture embedded as data URL$|^alt text carried from the file$/.test(s);
  const isKeptProvenance = s =>
    isKeptAlt(s) ||
    isKeptInsets(s) ||
    isKeptColour(s) ||
    isKeptRadius(s) ||
    isKeptFillAlpha(s) ||
    isKeptRunColourInherit(s) ||
    isKeptRunTypefaceInherit(s) ||
    isKeptParagraphInheritSubset(s) ||
    isKeptThemeFontResolved(s) ||
    isKeptListCarried(s) ||
    isKeptLineHeightSet(s) ||
    isKeptBarPlaced(s) ||
    isKeptSlideNumCarried(s) ||
    /child object\(s\) imported/.test(s) ||
    /group rotation .+ applied to each child/.test(s);
  const hasLoss = r => r.losses.some(s => !isKeptProvenance(s));
  const isPlaceholder = (s) => /placeholder/i.test(s);

  // Plain-language grouping. Order matters: first match wins. Raw strings stay in rows and the ledger for the technical view.
  const LOSS_GROUPS = [
    ['listunknown', /list state not determined/i, 'לא ניתן היה לקבוע אם בפסקאות יש תבליטים או מספור (לא נוחש)', 'Could not determine whether some paragraphs have bullets or numbering (not guessed)'],
    ['effectunknown', /shape effects not determined/i, 'לא ניתן היה לקבוע אם לצורות יש צל או אפקט אחר (לא נוחש). נבדקו צורות, תיבות טקסט, תמונות, קווי חיבור וטקסט בתוך תאי טבלה; לא נבדקו מסגרת הטבלה עצמה, תרשימים ומסגרת הקבוצה עצמה (רכיבי הקבוצה נבדקו)', 'Could not determine whether some shapes have a shadow or other effect (not guessed). Shapes, text boxes, pictures, connector lines and text inside table cells were checked; the table frame itself, charts and the group frame itself were not (shapes inside groups were checked)'],
    ['effect', /shape effects not carried/i, 'צללים ואפקטים אחרים של צורות לא נשמרו (הצורה נשארת בלי האפקט). נבדקו צורות, תיבות טקסט, תמונות, קווי חיבור וטקסט בתוך תאי טבלה; לא נבדקו מסגרת הטבלה עצמה, תרשימים ומסגרת הקבוצה עצמה (רכיבי הקבוצה נבדקו)', 'Shape shadows and other effects were not kept (the shape is drawn without them). Shapes, text boxes, pictures, connector lines and text inside table cells were checked; the table frame itself, charts and the group frame itself were not (shapes inside groups were checked)'],
    ['charfmtunknown', /character formatting not determined/i, 'לא ניתן היה לקבוע אם לחלק מהטקסט יש עיצוב תווים מיוחד (לא נוחש). נבדקו רק תיבות טקסט וצורות עם טקסט, לא תאי טבלה ולא סגנונות שירשו מפריסה או מתבנית', 'Could not determine whether some text has special character formatting (not guessed). Only text boxes and shapes with text were checked, not table cells or styles inherited from layout or master'],
    ['charfmt', /character formatting not carried/i, 'עיצוב תווים מיוחד לא נשמר (כתב עילי או תחתון, ריווח אותיות, אותיות קטנות או גדולות, הדגשת טקסט). הטקסט עצמו נשאר. נבדקו רק תיבות טקסט וצורות עם טקסט, לא תאי טבלה ולא סגנונות שירשו מפריסה או מתבנית', 'Special character formatting was not kept (superscript or subscript, letter spacing, caps styles, text highlight). The text itself is kept. Only text boxes and shapes with text were checked, not table cells or styles inherited from layout or master'],
    ['liststyle', /^(?:paragraph \d+ )?bullet character .* not carried: shown as Studio|^paragraph \d+ list indent level \d+ shown as level 2/i, 'חלק מסימני התבליט או מההזחות ברשימות השתנו בייבוא.', 'Some bullet symbols or list indents changed during import.'],
    ['listmarkers', /^paragraph \d+ list formatting not carried: (?:numbered|picture bullet) .*\(text kept as a plain paragraph[;)]/i, 'חלק מפריטי הרשימה יובאו כפסקאות רגילות, בלי התבליטים או המספור שלהם.', 'Some list items were imported as plain paragraphs, without their bullets or numbering.'],
    ['unmarkedindent', /^paragraph \d+ list formatting not carried: indent level [1-9]\d* \(no bullet; level not represented\)$/, 'בחלק מהפסקאות ללא תבליטים או מספור, ההזחה לא נשמרה בייבוא.', 'Some paragraphs without bullets or numbering lost their indentation during import.'],
    ['placeholder', /placeholder/i, 'צבע מחליף: מילוי או צבע שלא נקרא הוחלף באפור', 'Placeholder colour used where the original fill was not read'],
    ['anchor', /vertical anchor|no live anchor semantics retained/i, 'יישור אנכי של טקסט בתוך התיבה לא נתמך', 'Vertical text alignment inside boxes is not supported'],
    ['tableauto', /table row\(s\) have automatic height/i, 'גובה שורות בטבלה היה אוטומטי בקובץ: הגובה נקבע לפי מסגרת הטבלה ולא נמדד מהטקסט', 'Table row heights were automatic in the file: set from the table frame, not measured from the text'],
    ['tablelower', /table lowered to separate cell objects|cell\(s\) lowered to rect\+text|borders and styles not read|text set to white on/i, 'טבלה הורדה לתאי מלבן וטקסט נפרדים (אין סוג טבלה ב-Studio): מבנה הטבלה, הגבולות והסגנונות לא נשמרו', 'Table lowered to separate rect and text cells (Studio has no table type): table structure, borders and styles were not kept'],
    ['outlinepos', /the editor draws it inside the box, PowerPoint centres it on the edge/i, 'קו מתאר מצויר בתוך התיבה ב-Studio, ואילו PowerPoint ממרכז אותו על הקצה (העובי הנראה עשוי להיות שונה מעט)', 'Outlines are drawn inside the box in Studio, while PowerPoint centres them on the edge (visible thickness can differ slightly)'],
    ['tablemerge', /merge continuation cell\(s\) covered by their origin cell/i, 'תאים ממוזגים בטבלה נשמרו כתא אחד גדול על פני השטח הממוזג; לתאים המכוסים אין אובייקט נפרד', 'Merged table cells keep their merged area as one larger cell; the covered cells have no separate object'],
    ['fill', /fill|outline/i, 'מילוי וקו מתאר של תיבות וצורות לא נשמרו במלואם', 'Fills and outlines were not fully kept'],
    ['linemoved', /line bar moved|line centred at y .* would leave the slide/i, 'קו שהיה בקצה השקף הוזז מעט כדי להישאר בתוך השקף', 'A line at the slide edge was moved slightly to stay inside the slide'],
    ['lineangle', /line drawn as a horizontal bar: angle/i, 'קווים כמעט אופקיים או מסובבים צוירו כפס אופקי: הזווית וההיפוך לא נשמרו, וגם סגנון הקו והחצים', 'Nearly flat or rotated lines were drawn as a horizontal bar: angle and flips not kept (nor dash style or arrowheads)'],
    ['linevert', /^vertical line of length [\d.]+ drawn as an upright bar/i, 'קווים אנכיים נשמרו במיקום ובאורך שלהם אך צוירו כמלבן צר ולא כאובייקט קו', 'Vertical lines keep their position and length but are drawn as a thin upright rectangle, not as a line object'],
    ['linecolour', /^line colour unresolved/i, 'צבע קו לא נקרא מהקובץ: הקו צויר בצבע ברירת מחדל', 'Line colour was not read from the file: the line is drawn in a fallback colour'],
    ['linerot', /^line of length [\d.]+ drawn as a bar rotated/i, 'קווים מסובבים נשמרו בזווית שלהם אך צוירו כמלבן צר מסובב ולא כאובייקט קו', 'Rotated lines keep their angle but are drawn as a thin rotated rectangle, not as a line object'],
    ['line', /line drawn/i, 'קווים צוירו כפס פשוט: סגנון הקו (מקווקו) והחצים לא נשמרו', 'Lines were drawn as a plain bar: dash style and arrowheads not kept'],
    ['picturefx', /picture transparency, recolour/i, 'שקיפות, צביעה מחדש ואפקטים אחרים של תמונה לא נקראו מהקובץ (לא נוחש): התמונה מיובאת באטימות מלאה בלעדיהם', 'Picture transparency, recolour and other picture effects were not read from the file (not guessed): the picture imports at full opacity without them'],
    ['picturealttext', /picture embedded as data URL \(alt text not carried\)/, 'טקסט חלופי לתמונה לא נשמר (התמונה עצמה מוטמעת)', 'Picture alt text was not carried (the picture itself is embedded)'],
    ['shapesplit', /split into shape|text frame is a separate object/i, 'צורה עם טקסט פוצלה לשני אובייקטים נפרדים: צורה ותיבת טקסט (שניהם ניתנים לעריכה)', 'A shape with text was split into two separate objects: a shape and a text box (both editable)'],
    ['textframe', /text insets lowered into editable geometry|ellipse text rectangle \(inscribed\) lowered into text-frame geometry|no live inset semantics retained/i, 'גיאומטריית מסגרת הטקסט הותאמה (הזחות או מלבן טקסט באליפסה נכנסו לגיאומטריה הניתנת לעריכה; לא נשמרו כללי הזחה חיים)', 'Text frame geometry was adjusted (insets or inscribed ellipse text box baked into editable geometry; live inset semantics not retained)'],
    ['shape', /geometry|corner radius|flip|shape3d|as rect/i, 'צורות מיוחדות, פינות מעוגלות והיפוך הפכו לצורות פשוטות', 'Special shapes, rounded corners and flips became plain shapes'],
    ['paraline', /spacing\/line-height \{(?=[^}]*lnSpc_)(?:(?!spc(?:Bef|Aft)_)[^}])*\}/i, 'מרווח שורות (למשל 90% או 1.5) לא נשמר: גובה השורה בתיבה קבוע (הטקסט נשאר כגוף טקסט אחד הניתן לעריכה)', 'Line spacing (for example 90% or 1.5) was not kept: line height in text boxes is fixed (text stays as one editable text body)'],
    ['paragap', /spacing\/line-height \{(?=[^}]*spc(?:Bef|Aft)_)(?:(?!lnSpc_)[^}])*\}/i, 'רווח לפני או אחרי פסקאות לא נשמר (הטקסט נשאר כגוף טקסט אחד הניתן לעריכה)', 'Space before or after paragraphs was not kept (text stays as one editable text body)'],
    ['paraspace', /spacing\/line-height/i, 'ריווח מדויק בין פסקאות וגובה שורה לא נשמרו (הטקסט נשאר כגוף טקסט אחד הניתן לעריכה)', 'Exact paragraph spacing and line height were not kept (text stays as one editable text body)'],
    ['droppedpartsunknown', /video, audio or comment state not determined|embedded font state not determined|dropped package-part state not determined|OLE object state not determined/i, 'לא ניתן היה לקבוע אם בקובץ יש וידאו, אודיו, הערות, גופנים מוטמעים או אובייקטי OLE (לא נוחש)', 'Could not determine whether the file has video, audio, comments, embedded fonts or OLE objects (not guessed)'],
    ['droppedmedia', /video not carried|audio not carried/i, 'וידאו או אודיו בקובץ לא נשמרו (התמונה המצורפת מיובאת כתמונה סטטית)', 'Video or audio in the file was not kept (the attached picture imports as a static image)'],
    ['droppedcomments', /comment\(s\) not carried/i, 'הערות שהיו בקובץ לא נשמרו (אפשר להוסיף הערות מחדש ב-Studio)', 'Comments in the file were not kept (comments can be added again in Studio)'],
    ['droppedfonts', /embedded font\(s\) not carried/i, 'גופנים מוטמעים בקובץ לא נשמרו (טקסט שהיה מוגדר בהם מוצג בגופן חלופי)', 'Fonts embedded in the file were not kept (text set in them uses a fallback font)'],
    ['fontmissing', /^font .+ not in PS list$/i, 'גופנים שאינם ברשימת הגופנים של Studio לא נשמרו: הטקסט מוצג בגופן ברירת המחדל (Arial)', "Fonts that are not in Studio's font list were not kept: the text uses the default font (Arial)"],
    ['font', /typeface|^lang$|font|theme/i, 'גופני ערכת נושא ושפת הטקסט לא נשמרו', 'Theme fonts and text language were not kept'],
    ['slidefxunknown', /slide transition not determined|animations or timed effects not determined|transition\/animation state not determined/i, 'לא ניתן היה לקבוע אם לשקפים יש מעבר או אנימציה (לא נוחש)', 'Could not determine whether slides have a transition or animation (not guessed)'],
    ['slidefx', /slide transition \(.+\) not carried|animations or timed effects not carried/i, 'מעברי שקפים ואנימציות לא נשמרו (הייבוא סטטי; אפשר להגדיר מחדש במצב הצגה)', 'Slide transitions and animations were not kept (the import is static; they can be set again in Present mode)'],
    ['groupflat', /grouping \(PS has no group type/i, 'קיבוץ אובייקטים לא נשמר (רכיבי הקבוצה יובאו כפריטים נפרדים)', 'Object grouping was not kept (group members were imported as separate items)'],
    ['slidenum', /slide-number field\(s\) imported as static text/i, 'שדות מספר שקופית יובאו כטקסט קבוע ולא מתעדכנים (אפשר להחזיר מספור ב-Studio)', 'Slide-number fields imported as static text and no longer update (numbering can be set again in Studio)'],
    ['sections', /sections are not carried/i, 'מקטעים (sections) בקובץ לא נשמרו', 'Sections in the file were not carried'],
    ['customshows', /custom shows are not carried/i, 'מצגות מותאמות (custom shows) לא נשמרו; כל השקופיות מיובאות בסדר הקובץ', 'Custom shows were not carried; every slide imports in file order'],
    ['hyperlink', /^hyperlink\b.*link target not imported/i, 'קישורים (hyperlinks) בטקסט לא נשמרו: הטקסט נשאר כטקסט רגיל בלי כתובת היעד', 'Hyperlinks in text were not kept: the text stays as plain text without its link target'],
    ['inherit', /inherited|unresolved|not stated/i, 'גודל, יישור או כיוון טקסט שלא צוינו בקובץ נקבעו בברירת מחדל (יישור וכיוון לפי כתב הטקסט, לא נקראו מהקובץ)', 'Text size, alignment or direction not stated in the file were set by fallback (alignment and direction from the text script, not read from the file)'],
  ];
  const REFUSED_GROUPS = [
    ['picturetype', /image type not supported/i, 'תמונות בפורמט ש-Studio לא יכול לקרוא (רק PNG, JPEG, WEBP)', 'Pictures in a format Studio cannot read (only PNG, JPEG, WEBP)'],
    ['picturesize', /image larger than/i, 'תמונות גדולות מ-4 MB', 'Pictures larger than 4 MB'],
    ['picturemedia', /media bytes not provided|no resolvable image part|external or missing relationship/i, 'תמונות שלא ניתן היה לקרוא את נתוני התמונה שלהן', 'Pictures whose image data could not be read'],
    ['picture', /picture/i, 'תמונות', 'pictures'],
    ['group', /group/i, 'קבוצות', 'groups'],
    ['table', /table/i, 'טבלאות', 'tables'],
    ['chart', /chart|diagram|unsupported/i, 'תרשימים ואובייקטים לא נתמכים', 'charts and unsupported objects'],
    ['hidden', /hidden/i, 'אובייקטים מוסתרים', 'hidden objects'],
  ];
  function groupSummary(rows, docNotes) {
    // Slide-level losses the mapper records as docNotes (transitions/animations) join the summary as synthetic rows.
    const extra = (Array.isArray(docNotes) ? docNotes : []).filter((s) => /slide transition \(.+\) not carried|animations or timed effects not carried|slide transition not determined|animations or timed effects not determined|transition\/animation state not determined|video not carried|audio not carried|comment\(s\) not carried|embedded font\(s\) not carried|video, audio or comment state not determined|embedded font state not determined|dropped package-part state not determined|OLE object state not determined|slide-number field\(s\) imported as static text|sections are not carried|custom shows are not carried/.test(s)).map((s) => ({ result: 'transformed', losses: [s] }));
    rows = rows.concat(extra);
    const lossCount = new Map(); const refCount = new Map();
    for (const r of rows) {
      if (r.result === 'refused') {
        const why = r.losses.join(' ');
        const g = REFUSED_GROUPS.find((x) => x[1].test(why)) || ['other', null, 'אובייקטים אחרים', 'other objects'];
        refCount.set(g[0], { he: g[2], en: g[3], n: ((refCount.get(g[0]) || {}).n || 0) + 1 });
        continue;
      }
      const seen = new Set();
      for (const l of r.losses) {
        // Kept provenance notes stay visible in technical rows, but are not losses.
        if (isKeptProvenance(l) || l.startsWith('exact list indent distances (marL/indent) not carried:')) continue;
        const g = LOSS_GROUPS.find((x) => x[1].test(l)) || ['other', null, 'שינויים נוספים במאפייני האובייקט', 'Other property changes'];
        if (seen.has(g[0])) continue; seen.add(g[0]);
        lossCount.set(g[0], { he: g[2], en: g[3], n: ((lossCount.get(g[0]) || {}).n || 0) + 1 });
      }
    }
    return { refused: [...refCount.values()], losses: [...lossCount.values()] };
  }

  function buildStaging(map, fileName) {
    const slidesOut = (map && map.draft && map.draft.slides) || [];
    const ledger = Array.isArray(map && map.ledger) ? map.ledger : [];
    const objects = ledger.length;
    const count = (r) => ledger.filter((l) => l.result === r).length;
    const refused = count('refused');
    const rows = ledger.map((l) => {
      const losses = [...(Array.isArray(l.dropped) ? l.dropped : []), ...splitWhy(l.why)];
      // Source id -> output ids: the mapper names outputs i<slide>_<sourceId>, optionally with a suffix for a split shape.
      const pre = 'i' + l.slide + '_' + l.id;
      // A converted slide-number field is renamed to slidenum:v1:i<slide>_<sourceId>; match that id too.
      const outputIds = ((slidesOut[l.slide] && slidesOut[l.slide].objects) || []).map((o) => String(o.id)).filter((id) => id === pre || id.startsWith(pre + '_') || id === 'slidenum:v1:' + pre);
      const rg = l.result === 'refused' ? (REFUSED_GROUPS.find((x) => x[1].test(losses.join(' '))) || null) : null;
      return { reasonKey: rg ? rg[0] : (l.result === 'refused' ? 'other' : ''), slide: l.slide + 1, id: String(l.id), name: String(l.name || ''), kind: String(l.kind || ''), result: l.result, losses, placeholder: losses.some(isPlaceholder), outputIds };
    });
    const inOrder = rows.slice();
    // Refused objects first, then objects with losses, then clean ones: the user reads the damage before the rest.
    const rank = (r) => (r.result === 'refused' ? 0 : hasLoss(r) ? 1 : 2);
    rows.sort((a, b) => rank(a) - rank(b) || a.slide - b.slide);
    const mappedObjects = objects - refused;
    const groupsBase = groupSummary(rows, map && map.docNotes);
    const KEPT_GROUP_ENTRIES = [
      [isKeptInsets, 'שולי הטקסט נשמרו כריפוד Studio (ללא פקדי עריכה לשוליים)', 'Text insets kept as Studio padding (no inset editing controls)'],
      [isKeptRadius, 'פינות מעוגלות נשמרו כערך רדיוס (ערכים מעל חצי הצלע הקצרה מוגבלים לחצי)', 'Rounded corners kept as a radius (values above half of the shorter side are capped to half)'],
      [isKeptFillAlpha, 'שקיפות מילוי מוצק הוחלה כאטימות צורה (צבע הבסיס ללא שינוי)', 'Solid fill transparency was applied as shape opacity (base colour unchanged)'],
      [isKeptRunColourInherit, 'צבע ריצה שירש מהפריסה/מאסטר נפתר והוחל', 'Inherited run colour was resolved and applied'],
      [isKeptRunTypefaceInherit, 'גופן ריצה שירש מהפריסה/מאסטר נפתר לגופן Studio', 'Inherited run typeface was resolved to a Studio font'],
      [isKeptParagraphInheritSubset, 'תכונות פסקה נתמכות שירשו מסומנות בנפרד (לא ברירת מחדל)', 'Supported paragraph inheritance is noted separately (not a layout default)'],
      [isKeptThemeFontResolved, 'מאזכר גופן ערכת נושא נפתר לגופן Studio', 'Theme font reference was resolved to a Studio font'],
      [isKeptLineHeightSet, 'עובי הפס שמייצג את הקו נקבע (ערך 0 בקובץ היה הופך ל־100)', 'The thickness of the bar standing in for a line was set (a 0 in the file would become 100)'],
      [isKeptBarPlaced, 'הפס המייצג קו הוצב בגובה המפורט בשורה הטכנית', 'The bar standing in for a line was placed at the y noted in the technical row'],
      [isKeptSlideNumCarried, 'שדה מספר שקופית נשמר כמספור Studio (המיקום נשמר מהקובץ; המספר מתעדכן כשמריצים שוב את כלי מספרי השקופיות)', 'Slide-number field kept as a Studio slide number (position kept from the file; the number updates when you run the slide numbers tool again)'],
    ];
    const kept = KEPT_GROUP_ENTRIES.map(([test, he, en]) => {
      const n = rows.filter((r) => r.losses.some(test)).length;
      return n ? { he, en, n } : null;
    }).filter(Boolean);
    const groups = { ...groupsBase, kept };
    return {
      fileName: String(fileName || ''),
      partial: true, // never false
      slides: (map && map.draft && map.draft.slides ? map.draft.slides.length : 0),
      counts: { objects, mapped: mappedObjects, refused, withLosses: rows.filter((r) => r.result !== 'refused' && hasLoss(r)).length, placeholders: rows.filter((r) => r.placeholder).length },
      groups,
      blockedReason: mappedObjects > 0 ? '' : 'none-mappable',
      docNotes: Array.isArray(map && map.docNotes) ? map.docNotes.slice() : [],
      rows,
      canAccept: !!(map && map.draft && map.draft.slides && map.draft.slides.length && mappedObjects > 0),
      ledgerJson: JSON.stringify({ file: String(fileName || ''), verdict: map && map.verdict, docNotes: map && map.docNotes, ledger: inOrder.map((r, i) => ({ ...ledger[i], outputIds: r.outputIds })) }, null, 2),
    };
  }

  return { buildStaging };
});
