(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.AIStudioComments = api;
})(typeof window !== 'undefined' ? window : null, function() {
  'use strict';

  const MAX_COMMENTS = 500;
  const MAX_COMMENT_TEXT = 4000;
  const MAX_REPLIES = 100;
  const MAX_REPLY_TEXT = 4000;
  const MAX_ID_LENGTH = 64;
  const validId = value => typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH && /^[A-Za-z0-9_.:-]+$/.test(value);
  // K179: comment and reply text go through the shared cleaner in richtext.js (loaded before this file).
  const Rich = (typeof module === 'object' && module.exports) ? require('./richtext.js') : (typeof window !== 'undefined' ? window.AIStudioRich : null);
  const cleanText = value => Rich.cleanText(value);
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function validTimestamp(value) {
    if (typeof value !== 'string') return false;
    const time = Date.parse(value);
    return Number.isFinite(time) && new Date(time).toISOString() === value;
  }

  // Anchor references are validated structurally here and resolved against the live deck separately.
  function normalize(raw, slides, {warn, lose} = {}) {
    const report = lose ?? warn ?? (() => {});
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) {
      report('Comments must be an array. The supplied comments were dropped.');
      return [];
    }

    function reportUnknown(value, allowed, path) {
      for (const key of Object.keys(value)) {
        if (!allowed.includes(key)) report(`${path} has unsupported field ${JSON.stringify(key)}, which was dropped.`);
      }
    }

    function cap(value, limit, path, unit) {
      if (value.length <= limit) return value;
      report(`${path} was truncated to ${limit} ${unit}.`);
      return value.slice(0, limit);
    }

    function readAnchor(value, path) {
      if (!isRecord(value)) return undefined;
      const {type, slideId, objectId} = value;
      switch (type) {
        case 'deck':
          reportUnknown(value, ['type'], path);
          return {type};
        case 'slide':
          reportUnknown(value, ['type', 'slideId'], path);
          return validId(slideId) ? {type, slideId} : undefined;
        case 'object':
          reportUnknown(value, ['type', 'slideId', 'objectId'], path);
          return validId(slideId) && validId(objectId) ? {type, slideId, objectId} : undefined;
        default:
          return undefined;
      }
    }

    function readReplies(value, path) {
      if (!Array.isArray(value)) {
        report(`${path} must be an array and was dropped.`);
        return undefined;
      }
      const replies = [];
      for (const [index, reply] of cap(value, MAX_REPLIES, path, 'replies').entries()) {
        const label = `${path}[${index}]`;
        if (!isRecord(reply)) {
          report(`${label} must be an object and was dropped.`);
          continue;
        }
        reportUnknown(reply, ['text', 'createdAt', 'author'], label);
        const {text, createdAt, author} = reply;
        if (typeof text !== 'string' || !validTimestamp(createdAt) || (author !== 'user' && author !== 'ai')) {
          report(`${label} has invalid text, createdAt, or author and was dropped.`);
          continue;
        }
        replies.push({text: cap(cleanText(text), MAX_REPLY_TEXT, `${label}.text`, 'characters'), createdAt, author});
      }
      return replies;
    }

    const comments = [];
    const seen = new Set();
    for (const [index, item] of cap(raw, MAX_COMMENTS, 'Comments', 'comments').entries()) {
      const path = `Comment ${index + 1}`;
      if (!isRecord(item)) {
        report(`${path} must be an object and was dropped.`);
        continue;
      }
      reportUnknown(item, ['id', 'anchor', 'text', 'createdAt', 'resolved', 'replies'], path);
      const {id, text, createdAt, resolved} = item;
      const anchor = readAnchor(item.anchor, `${path}.anchor`);
      const invalidField = !validId(id) ? 'id' : !anchor ? 'anchor' :
        typeof text !== 'string' ? 'text' : !validTimestamp(createdAt) ? 'createdAt' :
        typeof resolved !== 'boolean' ? 'resolved' : undefined;
      if (invalidField) {
        report(`${path} has an invalid ${invalidField} and was dropped.`);
        continue;
      }
      if (seen.has(id)) {
        report(`${path} has a duplicate ID and was dropped.`);
        continue;
      }
      seen.add(id);
      const comment = {id, anchor, text: cap(cleanText(text), MAX_COMMENT_TEXT, `${path}.text`, 'characters'), createdAt, resolved};
      if (Object.prototype.hasOwnProperty.call(item, 'replies')) {
        const replies = readReplies(item.replies, `${path}.replies`);
        if (replies !== undefined) comment.replies = replies;
      }
      comments.push(comment);
    }
    return comments;
  }

  function findUnique(items, id) {
    if (!Array.isArray(items) || !validId(id)) return undefined;
    let match;
    for (const item of items) {
      if (item?.id !== id) continue;
      if (match) return undefined;
      match = item;
    }
    return match;
  }

  function anchorState(comment, slides) {
    const {type, slideId, objectId} = comment?.anchor ?? {};
    if (type === 'deck') return {type, orphaned: false};
    if (type !== 'slide' && type !== 'object') return {type, orphaned: true};
    const slide = findUnique(slides, slideId);
    if (type === 'slide') return {type, slide, orphaned: !slide};
    const object = findUnique(slide?.objects, objectId);
    return {type, slide, object, orphaned: !object};
  }

  function needsV4(doc) {
    return Array.isArray(doc?.comments) && doc.comments.length > 0;
  }

  return {normalize, anchorState, needsV4};
});
