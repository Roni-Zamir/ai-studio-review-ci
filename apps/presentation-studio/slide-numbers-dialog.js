(function () {
  'use strict';

  let active = false;

  function readInteger(control) {
    return /^[0-9]+$/.test(control.value) ? Number(control.value) : NaN;
  }

  function open({ locale, tx, slides, backgrounds, uid, returnFocus, apply, canvasW }) {
    if (active) return;
    active = true;

    const { LIMITS, plan } = window.AIStudioSlideNumbers;
    const deckIsRtl = locale === 'he-IL';
    const previousFocus = returnFocus || document.activeElement;
    let closed = false;
    let applying = false;
    let reviewed = null;
    let reviewRead = false;

    function element(tag, id, text) {
      const node = document.createElement(tag);
      if (id) node.id = id;
      if (text) node.textContent = text;
      return node;
    }

    const back = element('div');
    back.className = 'modal-backdrop';
    back.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#19263D80;z-index:9999';
    const box = element('section', 'slideNumbersDialog');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'slideNumbersHeading');
    box.dir = tx('rtl', 'ltr');
    box.style.cssText = 'background:#F6F7FB;color:#19263D;border-radius:14px;display:flex;flex-direction:column;width:min(760px,94vw);max-height:92vh;max-height:min(92vh, 92dvh);overflow:hidden;font:15px system-ui;box-sizing:border-box';
    back.append(box);

    const style = element('style');
    style.textContent = [
      '#slideNumbersDialog h2 { margin: 0; font-size: 1.35em }',
      '#slideNumbersDialog [hidden] { display:none !important }',
      '#slideNumbersDialog .slide-numbers-header,#slideNumbersDialog .slide-numbers-footer { flex:none; display:flex; gap:10px; padding:12px 16px }',
      '#slideNumbersDialog .slide-numbers-header { align-items:center; justify-content:space-between; border-block-end:1px solid #BDC6D6 }',
      '#slideNumbersDialog .slide-numbers-body { flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:0 16px }',
      '#slideNumbersDialog .slide-numbers-footer { justify-content:flex-end; flex-wrap:wrap; border-block-start:1px solid #BDC6D6 }',
      '#slideNumbersDialog h3 { margin: 0 0 8px; font-size: 1em }',
      '#slideNumbersDialog p { line-height: 1.5 }',
      '#slideNumbersDialog .slide-numbers-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:24px }',
      '#slideNumbersDialog label { display:block; margin-bottom:12px }',
      '#slideNumbersDialog label > span { display:block; margin-bottom:4px }',
      '#slideNumbersDialog input:not([type=checkbox]),#slideNumbersDialog select { display:block; box-sizing:border-box; width:100%; padding:7px; border:1px solid #7D8AA0; border-radius:6px; background:white; color:inherit; font:inherit }',
      '#slideNumbersDialog button { font:600 14px system-ui; padding:9px 14px; border:1px solid #7D8AA0; border-radius:7px; background:white; color:inherit; cursor:pointer }',
      '#slideNumbersDialog #slideNumbersApply { background:#5148C2; color:white; border-color:#5148C2 }',
      '#slideNumbersDialog button:disabled { opacity:.5; cursor:default }',
      '#slideNumbersDialog :focus-visible { outline:3px solid #5148C2; outline-offset:2px }',
      '#slideNumbersDialog #slideNumbersReviewList { white-space:pre-line; font-family:ui-monospace,monospace; font-size:13px; max-height:40vh; overflow:auto; margin:0; padding:8px; background:#fff; border:1px solid #BDC6D6; border-radius:6px }',
      '@media(max-width:620px) { #slideNumbersDialog .slide-numbers-grid { grid-template-columns:minmax(0,1fr); gap:10px } }'
    ].join('\n');

    const heading = element('h2', 'slideNumbersHeading', tx('הוספה או ריענון מספרי שקופיות', 'Add or refresh slide numbers'));
    const note = element('p', null, tx(
      'מספרים הם תיבות טקסט סטטיות (לא שדות שקופית אוטומטיים של PowerPoint). הם מתעדכנים רק כשמריצים שוב את הכלי. מספר שערכתם או הזזתם נשאר כפי שהוא. תיבות קיימות עם מזהה שמתחיל ב-slidenum:v1: נחשבות של הכלי לפי מוסכמת שמות בלבד, לא לפי אימות. הסקירה מפרטת כל אחת מהן.',
      'Numbers are static text boxes, not PowerPoint slide-number fields. They update only when you run this tool again. Numbers you edited or moved keep their look. Existing text boxes whose id starts with slidenum:v1: are treated as this tool\'s by that naming convention only, not by authentication. The review lists each one.'
    ));

    const grid = element('div');
    grid.className = 'slide-numbers-grid';
    const controls = element('div');
    const reviewColumn = element('div');
    grid.append(controls, reviewColumn);

    function field(control, name) {
      const label = element('label');
      label.append(element('span', null, name), control);
      controls.append(label);
      return control;
    }

    const corner = field(element('select', 'slideNumbers-corner'), tx('פינה', 'Corner'));
    const start = deckIsRtl ? tx('ימין', 'right') : tx('שמאל', 'left');
    const end = deckIsRtl ? tx('שמאל', 'left') : tx('ימין', 'right');
    for (const [value, label] of [
      ['top-start', tx('למעלה, התחלה (' + start + ')', 'Top, start (' + start + ')')],
      ['top-end', tx('למעלה, סוף (' + end + ')', 'Top, end (' + end + ')')],
      ['bottom-start', tx('למטה, התחלה (' + start + ')', 'Bottom, start (' + start + ')')],
      ['bottom-end', tx('למטה, סוף (' + end + ')', 'Bottom, end (' + end + ')')]
    ]) {
      const option = element('option', null, label);
      option.value = value;
      corner.append(option);
    }
    // The default must be set after the options exist; setting it earlier silently left the first option (top, start) selected.
    corner.value = 'bottom-end';

    function numberField(id, label, min, max, value) {
      const control = field(element('input', id), label);
      control.type = 'number';
      control.dir = 'ltr';
      control.min = min;
      control.max = max;
      control.step = 1;
      control.value = value;
      return control;
    }

    const margin = numberField('slideNumbers-margin', tx('מרחק מהקצה (פיקסלים)', 'Margin (pixels)'),
      LIMITS.marginMin, LIMITS.marginMax, LIMITS.marginDefault);
    const fontSize = numberField('slideNumbers-fontSize', tx('גודל גופן', 'Font size'),
      LIMITS.fontSizeMin, LIMITS.fontSizeMax, LIMITS.fontSizeDefault);
    const skipFirst = element('input', 'slideNumbers-skipFirst');
    skipFirst.type = 'checkbox';
    skipFirst.checked = true;
    const skipLabel = element('label');
    skipLabel.append(skipFirst, document.createTextNode(' ' + tx('דלג על השקופית הראשונה', 'Skip the first slide')));
    controls.append(skipLabel);

    const reviewList = element('pre', 'slideNumbersReviewList');
    reviewList.setAttribute('role', 'status');
    const ack = element('input', 'slideNumbersAck');
    ack.type = 'checkbox';
    const ackLabel = element('label', 'slideNumbersAckLabel');
    ackLabel.hidden = true;
    ackLabel.append(ack, document.createTextNode(' '));
    const ackText = document.createTextNode('');
    ackLabel.append(ackText);
    reviewColumn.append(element('h3', null, tx('סקירה לפני הוספה', 'Review before apply')), reviewList, ackLabel);

    const errors = element('p', 'slideNumbersErrors');
    errors.setAttribute('aria-live', 'polite');
    errors.style.cssText = 'white-space:pre-line;color:#9C2237';
    const header = element('div');
    header.className = 'slide-numbers-header';
    const middle = element('div');
    middle.className = 'slide-numbers-body';
    middle.tabIndex = -1;
    middle.append(note, grid, errors);
    const footer = element('div');
    footer.className = 'slide-numbers-footer';

    function button(id, label, action) {
      const control = element('button', id, label);
      control.type = 'button';
      control.addEventListener('click', action);
      return control;
    }

    const closeLabel = tx('סגור', 'Close');
    const closeButton = button('slideNumbersClose', closeLabel, close);
    closeButton.setAttribute('aria-label', closeLabel);
    header.append(heading, closeButton);

    const reviewButton = button('slideNumbersReview', tx('בדיקה', 'Review'), review);
    const applyButton = button('slideNumbersApply', tx('הוספה', 'Apply'), confirm);
    const cancel = button('slideNumbersCancel', tx('ביטול', 'Cancel'), close);
    applyButton.disabled = true;
    footer.append(reviewButton, applyButton, cancel);
    box.append(style, header, middle, footer);

    const errorMessages = {
      'input-invalid': tx('לא ניתן לבדוק את ההגדרות.', 'Could not review these settings.'),
      'no-slides': tx('אין שקופיות במצגת.', 'This deck has no slides.'),
      'slides-invalid': tx('נתוני השקופיות אינם תקינים.', 'The deck contains invalid slide data.'),
      'locale-invalid': tx('שפת המצגת חייבת להיות עברית או אנגלית (ארה״ב).', 'Use a Hebrew or US English deck.'),
      'corner-invalid': tx('בחרו פינה בשקופית.', 'Choose a slide corner.'),
      'margin-invalid': tx('המרחק מהקצה חייב להיות מספר שלם בין 16 ל־120 פיקסלים.', 'Margin must be a whole number from 16 to 120 pixels.'),
      'font-size-invalid': tx('גודל הגופן חייב להיות מספר שלם בין 12 ל־48.', 'Font size must be a whole number from 12 to 48 pixels.'),
      'skip-first-invalid': tx('יש לבחור אם לדלג על השקופית הראשונה.', 'Choose whether to skip the first slide.'),
      'uid-invalid': tx('לא ניתן להקצות מזהה לתיבת המספר. נסו לבדוק שוב.', 'Could not assign a number box ID. Review again.')
    };

    function invalidate() {
      reviewed = null;
      reviewRead = false;
      applyButton.disabled = true;
      reviewList.textContent = '';
      errors.textContent = '';
      ack.checked = false;
      ackLabel.hidden = true;
    }

    for (const control of [corner, margin, fontSize, skipFirst]) {
      control.addEventListener('input', invalidate);
      control.addEventListener('change', invalidate);
    }

    function excerpt(text) {
      return String(text).replace(/\s+/g, ' ').trim().slice(0, 24);
    }

    function formatReview(result) {
      const lines = [];
      const slideNum = i => i + 1;
      for (const entry of result.review) {
        if (entry.action !== 'add') continue;
        const s = slideNum(entry.slideIndex);
        lines.push(tx('שקופית ' + s + ': הוסף ' + entry.to, 'Slide ' + s + ': add ' + entry.to));
      }
      if (result.existing.length) {
        lines.push('');
        lines.push(tx(
          'נמצאו ' + result.existing.length + ' אובייקטים קיימים עם קידומת המזהה השמורה (slidenum:v1:). הכלי לא יכול לאמת שהוא יצר אותם: הקידומת היא מוסכמת שמות ולא אימות, וקובץ שייבאתם יכול להכיל אותה.',
          'Found ' + result.existing.length + ' existing object(s) with the reserved id prefix (slidenum:v1:). The tool cannot verify that it created them: the prefix is a naming convention, not authentication, and a file you imported can contain it.'
        ));
        for (const entry of result.existing) {
          const s = slideNum(entry.slideIndex);
          const what = entry.kind === 'text'
            ? tx('תיבת טקסט "' + excerpt(entry.text) + '"', 'text box "' + excerpt(entry.text) + '"')
            : tx('אובייקט (' + entry.type + ')', entry.type + ' object');
          const mark = tx('קיים, זוהה לפי מזהה בלבד', 'existing, matched by id only');
          let outcome;
          if (entry.action === 'renumber') {
            const update = result.updates.find(u => u.id === entry.id && u.slideIndex === entry.slideIndex);
            outcome = tx('הטקסט ישתנה ל-' + (update ? update.to : ''), 'text will change to ' + (update ? update.to : ''));
          } else if (entry.reason === 'edited-non-numeric') {
            outcome = tx('לא ישתנה (נערך)', 'left alone (edited)');
          } else if (entry.reason === 'already-correct') {
            outcome = tx('לא ישתנה (המספר נכון)', 'left alone (already correct)');
          } else if (entry.reason === 'skip-first') {
            outcome = tx('לא ישתנה (דילוג על ראשונה)', 'left alone (skip first)');
          } else if (entry.reason === 'formatted-text') {
            outcome = tx('לא ישתנה (טקסט מעוצב)', 'left alone (formatted text)');
          } else {
            outcome = tx('לא ישתנה (לא טקסט)', 'not touched (not a text box)');
          }
          lines.push(tx('שקופית ' + s + ': ' + what + ' (' + mark + '): ' + outcome,
            'Slide ' + s + ': ' + what + ' (' + mark + '): ' + outcome));
        }
      }
      if (result.overlaps.length) {
        lines.push('');
        lines.push(tx('חפיפות עם אובייקטים קיימים (לא יוסרו ולא יוזזו):', 'Overlaps with existing objects (not moved or removed):'));
        for (const o of result.overlaps) {
          const names = o.objects.map(x => x.type === 'text' ? '"' + excerpt(x.label) + '"' : x.label).join(', ');
          lines.push(tx('שקופית ' + slideNum(o.slideIndex) + ': ' + names, 'Slide ' + slideNum(o.slideIndex) + ': ' + names));
        }
      }
      return lines.join('\n');
    }

    function updateApply() {
      const hasWork = !!reviewed && (reviewed.additions.length > 0 || reviewed.updates.length > 0);
      applyButton.disabled = !hasWork || (reviewed.updates.length > 0 && !ack.checked);
    }
    ack.addEventListener('change', updateApply);

    function review() {
      if (closed || applying) return;
      invalidate();
      const result = plan({
        slides,
        locale,
        corner: corner.value,
        marginPx: readInteger(margin),
        fontSize: readInteger(fontSize),
        skipFirst: skipFirst.checked,
        backgrounds,
        canvasW
      }, { uid });
      if (!result.ok) {
        errors.textContent = result.errors.map(code => errorMessages[code] || errorMessages['input-invalid']).join('\n');
        return;
      }

      reviewList.textContent = formatReview(result);
      reviewed = { additions: result.additions, updates: result.updates };
      reviewRead = true;
      const hasWork = result.additions.length > 0 || result.updates.length > 0;
      if (result.updates.length > 0) {
        ackText.textContent = tx(
          'אני מבין/ה ש-' + result.updates.length + ' תיבות טקסט קיימות, שזוהו לפי מזהה בלבד, ישנו את הטקסט שלהן.',
          'I understand that ' + result.updates.length + ' existing text box(es), matched only by their id, will have their text changed.'
        );
        ackLabel.hidden = false;
      }
      updateApply();
      if (!hasWork) {
        reviewList.textContent += '\n' + tx('אין שינויים להחלה.', 'Nothing to apply.');
      }
    }

    function confirm() {
      if (closed || !reviewed || !reviewRead || applyButton.disabled) return;
      applying = true;
      const payload = reviewed;
      reviewed = null;
      applyButton.disabled = true;
      try {
        apply(payload);
      } finally {
        close();
      }
    }

    const inert = new Map();
    for (const sibling of document.body.children) {
      inert.set(sibling, sibling.getAttribute('inert'));
      sibling.inert = true;
    }

    function key(event) {
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        const enabled = [closeButton, corner, margin, fontSize, skipFirst, reviewButton, ack, applyButton, cancel]
          .filter(control => !control.disabled && !control.closest('[hidden]'));
        const index = enabled.indexOf(document.activeElement);
        if (index < 0 || (event.shiftKey ? index === 0 : index === enabled.length - 1)) {
          event.preventDefault();
          enabled[event.shiftKey ? enabled.length - 1 : 0].focus();
        }
      }
    }

    function close() {
      if (closed) return;
      closed = true;
      reviewed = null;
      document.removeEventListener('keydown', key, true);
      back.remove();
      for (const [sibling, prior] of inert) {
        if (prior === null) sibling.removeAttribute('inert');
        else sibling.setAttribute('inert', prior);
      }
      active = false;
      const focusTarget = typeof previousFocus === 'function' ? previousFocus() : previousFocus;
      if (focusTarget?.isConnected) focusTarget.focus();
    }

    document.addEventListener('keydown', key, true);
    document.body.append(back);
    corner.focus();
  }

  window.AIStudioSlideNumbersDialog = { open };
})();