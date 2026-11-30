const ALLOWED_DESC_TAGS = new Set([
  'P',
  'BR',
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'STRIKE',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'CODE',
  'DIV',
  'SPAN',
  'H1',
  'H2',
  'H3',
  'H4',
]);

const BLOCKED_DESC_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'SVG',
]);

const BLOCK_OR_BREAK_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'LI',
  'UL',
  'OL',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'TR',
  'BLOCKQUOTE',
]);

/**
 * Chuyển chuỗi HTML mô tả sản phẩm (kể cả HTML lệch thẻ) thành văn bản thuần sạch đẹp.
 */
export function stripHtmlToPlainText(raw) {
  if (!raw || typeof raw !== 'string') return '';

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return raw
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'text/html');
  const parts = [];

  const collectText = (node) => {
    if (!node) return;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent || '';
      if (text) parts.push(text);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const tag = node.tagName.toUpperCase();
    if (BLOCKED_DESC_TAGS.has(tag)) return;

    const isBlock = BLOCK_OR_BREAK_TAGS.has(tag);
    if (isBlock) parts.push(' ');
    node.childNodes.forEach(collectText);
    if (isBlock) parts.push(' ');
  };

  doc.body.childNodes.forEach(collectText);

  return parts.join('').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Làm sạch HTML mô tả theo danh sách thẻ an toàn (chống XSS, loại bỏ thẻ rỗng lặp).
 */
export function sanitizeDescriptionHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return stripHtmlToPlainText(rawHtml);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const isEmptyOrOnlyBr = (el) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    const text = (el.textContent || '').replace(/\u00a0/g, '').trim();
    if (text.length > 0) return false;
    return Array.from(el.children).every(
      (child) => child.tagName.toUpperCase() === 'BR' || isEmptyOrOnlyBr(child),
    );
  };

  const sanitizeNode = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const tag = node.tagName.toUpperCase();
    if (BLOCKED_DESC_TAGS.has(tag)) {
      return null;
    }
    if (!ALLOWED_DESC_TAGS.has(tag)) {
      const fragment = document.createDocumentFragment();
      node.childNodes.forEach((child) => {
        const cleanChild = sanitizeNode(child);
        if (cleanChild) fragment.appendChild(cleanChild);
      });
      return fragment;
    }

    const cleanEl = document.createElement(tag.toLowerCase());
    node.childNodes.forEach((child) => {
      const cleanChild = sanitizeNode(child);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    });

    if ((tag === 'DIV' || tag === 'P') && isEmptyOrOnlyBr(cleanEl)) {
      return null;
    }

    return cleanEl;
  };

  const container = document.createElement('div');
  let prevWasBr = false;

  doc.body.childNodes.forEach((child) => {
    const cleanChild = sanitizeNode(child);
    if (!cleanChild) return;
    const isBr =
      cleanChild.nodeType === Node.ELEMENT_NODE &&
      cleanChild.tagName.toUpperCase() === 'BR';
    if (isBr && prevWasBr) return;
    prevWasBr = isBr;
    container.appendChild(cleanChild);
  });

  return container.innerHTML;
}
