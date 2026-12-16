(function () {
  'use strict';

  const maxFileBytes = 1400000;
  const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
  let active = false;

  function readInteger(control) {
    return /^[0-9]+$/.test(control.value) ? Number(control.value) : NaN;
  }

  function open({ locale, tx, slides, uid, returnFocus, apply, canvasW }) {
    if (active) return;
    active = true;

    const { LIMITS, plan } = window.AIStudioLogoStamp;
    const deckIsRtl = locale === 'he-IL';
    const previousFocus = returnFocus || document.activeElement;
    let closed = false;
    let applying = false;
    let fileRevision = 0;
    let logo = null;
    let reviewed = null;

    function element(tag, id, text) {
      const node = document.createElement(tag);
      if (id) node.id = id;
      if (text) node.textContent = text;
      return node;
    }

    const back = element('div');
    back.className = 'modal-backdrop';
    back.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:#19263D80;z-index:9999';
    const box = element('section', 'logoStampDialog');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'logoStampHeading');
    box.dir = tx('rtl', 'ltr');
    box.style.cssText = 'background:#F6F7FB;color:#19263D;border-radius:14px;display:flex;flex-direction:column;width:min(760px,94vw);max-height:92vh;max-height:min(92vh, 92dvh);overflow:hidden;font:15px system-ui;box-sizing:border-box';
    back.append(box);

    const style = element('style');
    style.textContent = [
      '#logoStampDialog h2 { margin: 0; font-size: 1.35em }',
      '#logoStampDialog .logo-stamp-header,#logoStampDialog .logo-stamp-footer { flex:none; display:flex; gap:10px; padding:12px 16px }',
      '#logoStampDialog .logo-stamp-header { align-items:center; justify-content:space-between; border-block-end:1px solid #BDC6D6 }',
      '#logoStampDialog .logo-stamp-body { flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:0 16px }',
      '#logoStampDialog .logo-stamp-footer { justify-content:flex-end; flex-wrap:wrap; border-block-start:1px solid #BDC6D6 }',
      '#logoStampDialog h3 { margin: 0 0 8px; font-size: 1em }',
      '#logoStampDialog p { line-height: 1.5 }',
      '#logoStampDialog .logo-stamp-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:24px }',
      '#logoStampDialog label { display:block; margin-bottom:12px }',
      '#logoStampDialog label > span { display:block; margin-bottom:4px }',
      '#logoStampDialog input:not([type=checkbox]),#logoStampDialog select { display:block; box-sizing:border-box; width:100%; padding:7px; border:1px solid #7D8AA0; border-radius:6px; background:white; color:inherit; font:inherit }',
      '#logoStampDialog button { font:600 14px system-ui; padding:9px 14px; border:1px solid #7D8AA0; border-radius:7px; background:white; color:inherit; cursor:pointer }',
      '#logoStampDialog #logoStampApply { background:#5148C2; color:white; border-color:#5148C2 }',
      '#logoStampDialog button:disabled { opacity:.5; cursor:default }',
      '#logoStampDialog :focus-visible { outline:3px solid #5148C2; outline-offset:2px }',
      '@media(max-width:620px) { #logoStampDialog .logo-stamp-grid { grid-template-columns:minmax(0,1fr); gap:10px } }'
    ].join('\n');

    const heading = element('h2', 'logoStampHeading', tx('הוספת לוגו לשקופיות', 'Add logo to slides'));
    const note = element('p', null, tx(
      'הלוגו מתווסף כתמונה רגילה בכל שקופית ואינו רכיב של תבנית האב. כדי לשנות או למחוק אותו, ערכו כל שקופית בנפרד. חזרה על אותן הגדרות לא מוסיפה תמונה. שינוי ההגדרות מוסיף עותק נוסף.',
      'The logo is added as an ordinary picture on each slide. It is separate from the master slide. Edit or delete it on each slide. Identical settings add nothing again. Changed settings add another logo.'
    ));

    const grid = element('div');
    grid.className = 'logo-stamp-grid';
    const controls = element('div');
    const previewColumn = element('div');
    grid.append(controls, previewColumn);

    function field(control, name) {
      const label = element('label');
      label.append(element('span', null, name), control);
      controls.append(label);
      return control;
    }

    const file = field(element('input', 'logoStamp-file'), tx('קובץ תמונה', 'Image file'));
    file.type = 'file';
    file.accept = imageTypes.join(',');
    const corner = field(element('select', 'logoStamp-corner'), tx('פינה', 'Corner'));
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

    const width = numberField('logoStamp-width', tx('רוחב (פיקסלים)', 'Width (pixels)'),
      LIMITS.widthMin, LIMITS.widthMax, 160);
    const margin = numberField('logoStamp-margin', tx('מרחק מהקצה (פיקסלים)', 'Margin (pixels)'),
      LIMITS.marginMin, LIMITS.marginMax, 40);
    const skipFirst = element('input', 'logoStamp-skipFirst');
    skipFirst.type = 'checkbox';
    skipFirst.checked = true;
    const skipLabel = element('label');
    skipLabel.append(skipFirst, document.createTextNode(' ' + tx('דלג על השקופית הראשונה', 'Skip the first slide')));
    controls.append(skipLabel);

    const preview = element('div', 'logoStampPreview');
    preview.setAttribute('aria-hidden', 'true');
    preview.style.cssText = 'position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:white;outline:1px solid #7D8AA0';
    const summary = element('p', 'logoStampSummary');
    summary.setAttribute('role', 'status');
    summary.style.whiteSpace = 'pre-line';
    previewColumn.append(element('h3', null, tx('תצוגה להמחשה', 'Placement preview')), preview, summary);

    const errors = element('p', 'logoStampErrors');
    errors.setAttribute('aria-live', 'polite');
    errors.style.cssText = 'white-space:pre-line;color:#9C2237';
    const header = element('div');
    header.className = 'logo-stamp-header';
    const middle = element('div');
    middle.className = 'logo-stamp-body';
    middle.tabIndex = -1;
    middle.append(note, grid, errors);
    const footer = element('div');
    footer.className = 'logo-stamp-footer';

    function button(id, label, action) {
      const control = element('button', id, label);
      control.type = 'button';
      control.addEventListener('click', action);
      return control;
    }

    const closeLabel = tx('סגור', 'Close');
    const closeButton = button('logoStampClose', closeLabel, close);
    closeButton.setAttribute('aria-label', closeLabel);
    header.append(heading, closeButton);

    const reviewButton = button('logoStampReview', tx('בדיקה', 'Review'), review);
    const applyButton = button('logoStampApply', tx('הוספה', 'Apply'), confirm);
    const cancel = button('logoStampCancel', tx('ביטול', 'Cancel'), close);
    reviewButton.disabled = true;
    applyButton.disabled = true;
    footer.append(reviewButton, applyButton, cancel);
    box.append(style, header, middle, footer);

    const errorMessages = {
      'input-invalid': tx('לא ניתן לבדוק את ההגדרות.', 'Could not review these settings.'),
      'no-slides': tx('אין שקופיות במצגת.', 'This deck has no slides.'),
      'slides-invalid': tx('נתוני השקופיות אינם תקינים.', 'The deck contains invalid slide data.'),
      'logo-invalid': tx('בחרו תמונת PNG, JPEG או WebP תקינה.', 'Choose a valid PNG, JPEG or WebP image.'),
      'locale-invalid': tx('שפת המצגת חייבת להיות עברית או אנגלית (ארה״ב).', 'Use a Hebrew or US English deck.'),
      'corner-invalid': tx('בחרו פינה בשקופית.', 'Choose a slide corner.'),
      'width-invalid': tx('הרוחב חייב להיות מספר שלם בין 40 ל־400 פיקסלים.', 'Width must be a whole number from 40 to 400 pixels.'),
      'margin-invalid': tx('המרחק מהקצה חייב להיות מספר שלם בין 16 ל־120 פיקסלים.', 'Margin must be a whole number from 16 to 120 pixels.'),
      'height-invalid': tx('גובה הלוגו חייב להיות בין 20 ל־200 פיקסלים. שנו את הרוחב או בחרו תמונה אחרת.', 'Logo height must be 20 to 200 pixels. Change the width or choose another image.'),
      'skip-first-invalid': tx('יש לבחור אם לדלג על השקופית הראשונה.', 'Choose whether to skip the first slide.'),
      'uid-invalid': tx('לא ניתן להקצות מזהה לתמונה. נסו לבדוק שוב.', 'Could not assign an image ID. Review again.')
    };
    const decodeError = tx('לא ניתן לפענח את התמונה.', 'Could not decode the image.');

    function invalidate() {
      reviewed = null;
      applyButton.disabled = true;
      summary.textContent = '';
      preview.replaceChildren();
      errors.textContent = '';
    }

    for (const control of [corner, width, margin, skipFirst]) {
      control.addEventListener('input', invalidate);
      control.addEventListener('change', invalidate);
    }

    file.addEventListener('input', () => {
      fileRevision++;
      logo = null;
      reviewButton.disabled = true;
      invalidate();
    });
    file.addEventListener('change', () => {
      const revision = ++fileRevision;
      const current = () => !closed && revision === fileRevision;
      logo = null;
      reviewButton.disabled = true;
      invalidate();
      const selected = file.files[0];
      if (!selected) return;
      if (!imageTypes.includes(selected.type)) {
        errors.textContent = errorMessages['logo-invalid'];
        return;
      }
      if (selected.size > maxFileBytes) {
        errors.textContent = tx('גודל הקובץ המרבי הוא 1,400,000 בתים.', 'The image must be at most 1,400,000 bytes.');
        return;
      }

      function failed() {
        if (current()) errors.textContent = decodeError;
      }

      const reader = new FileReader();
      reader.onerror = failed;
      reader.onabort = failed;
      reader.onload = () => {
        if (!current()) return;
        const src = reader.result;
        if (typeof src !== 'string' || src.length > LIMITS.srcMax ||
            !src.startsWith('data:' + selected.type + ';base64,')) {
          errors.textContent = errorMessages['logo-invalid'];
          return;
        }
        const image = new Image();
        image.onerror = failed;
        image.onload = () => {
          if (!current()) return;
          const { naturalWidth: naturalW, naturalHeight: naturalH } = image;
          if (!naturalW || !naturalH) {
            failed();
            return;
          }
          logo = { src, naturalW, naturalH };
          reviewButton.disabled = false;
        };
        image.src = src;
      };
      try {
        reader.readAsDataURL(selected);
      } catch {
        failed();
      }
    });

    function review() {
      if (!logo || closed || applying) return;
      invalidate();
      const result = plan({
        slides, logo, locale, corner: corner.value, widthPx: readInteger(width),
        marginPx: readInteger(margin), skipFirst: skipFirst.checked, canvasW
      }, { uid });
      if (!result.ok) {
        errors.textContent = result.errors.map(code => errorMessages[code] || errorMessages['input-invalid']).join('\n');
        return;
      }

      const additions = result.additions;
      const first = result.skipped.filter(entry => entry.reason === 'first-slide').length;
      const existing = result.skipped.length - first;
      const overlap = result.overlaps.map(index => index + 1).join(', ') || tx('אין', 'none');
      summary.textContent = [
        tx('שקופיות להוספה: ' + additions.length, 'Slides to stamp: ' + additions.length),
        tx('דולגו: ' + result.skipped.length + ' (שקופית ראשונה: ' + first + ', כבר קיים: ' + existing + ')',
          'Skipped: ' + result.skipped.length + ' (first slide: ' + first + ', already present: ' + existing + ')'),
        tx('חפיפה בשקופיות: ' + overlap, 'Overlap on slides: ' + overlap),
        additions.length ? '' : tx('אין מה להוסיף.', 'Nothing to add.')
      ].filter(Boolean).join('\n');
      if (!additions.length) return;

      const { src, x, y, w, h } = additions[0].object;
      const img = element('img');
      img.alt = '';
      img.style.cssText = 'position:absolute;pointer-events:none';
      img.style.left = 100 * x / LIMITS.canvasW + '%';
      img.style.top = 100 * y / LIMITS.canvasH + '%';
      img.style.width = 100 * w / LIMITS.canvasW + '%';
      img.style.height = 100 * h / LIMITS.canvasH + '%';
      img.src = src;
      preview.append(img);
      reviewed = additions;
      applyButton.disabled = false;
    }

    function confirm() {
      if (closed || !reviewed) return;
      applying = true;
      const additions = reviewed;
      reviewed = null;
      applyButton.disabled = true;
      try {
        apply(additions);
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
        const enabled = [closeButton, file, corner, width, margin, skipFirst, reviewButton, applyButton, cancel]
          .filter(control => !control.disabled);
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
      fileRevision++;
      reviewed = null;
      document.removeEventListener('keydown', key, true);
      back.remove();
      for (const [sibling, prior] of inert) {
        if (prior === null) sibling.removeAttribute('inert');
        else sibling.setAttribute('inert', prior);
      }
      active = false;
      if (previousFocus?.isConnected) previousFocus.focus();
    }

    document.addEventListener('keydown', key, true);
    document.body.append(back);
    file.focus();
  }

  window.AIStudioLogoStampDialog = { open };
})();
