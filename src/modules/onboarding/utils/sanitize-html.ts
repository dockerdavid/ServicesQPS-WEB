/**
 * Sanitizador mínimo (sin dependencias) para el HTML del documento legal.
 * Lista blanca de etiquetas; los atributos se eliminan salvo `class`.
 * Etiquetas desconocidas pero inocuas (header, main, footer, a, section…) se
 * "desenvuelven" (se conserva su texto); las peligrosas se eliminan enteras.
 * Es el ÚNICO HTML de la API que se pinta con v-html.
 */
const ALLOWED = new Set([
  'h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i',
  'table', 'tr', 'td', 'th', 'thead', 'tbody', 'br', 'span', 'div',
]);

const DROP_WITH_CONTENT = new Set([
  'script', 'style', 'title', 'head', 'meta', 'link', 'iframe', 'object', 'embed',
  'noscript', 'template', 'svg', 'math', 'form', 'input', 'button', 'select',
  'textarea', 'video', 'audio', 'img', 'picture', 'source', 'canvas', 'frame', 'frameset', 'base',
]);

const cleanNode = (node: Node, doc: Document): Node[] => {
  if (node.nodeType === Node.TEXT_NODE) return [doc.createTextNode(node.textContent ?? '')];
  if (node.nodeType !== Node.ELEMENT_NODE) return []; // comentarios, PI, etc.

  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  if (DROP_WITH_CONTENT.has(tag)) return [];

  const children = Array.from(el.childNodes).flatMap((c) => cleanNode(c, doc));
  if (!ALLOWED.has(tag)) {
    // bloques no permitidos: conservar separación visual
    if (['header', 'main', 'footer', 'section', 'article', 'blockquote'].includes(tag)) {
      const div = doc.createElement('div');
      children.forEach((c) => div.appendChild(c));
      return [div];
    }
    return children;
  }

  const out = doc.createElement(tag);
  const cls = el.getAttribute('class');
  if (cls) out.setAttribute('class', cls.replace(/[^\w\s-]/g, '').slice(0, 200));
  children.forEach((c) => out.appendChild(c));
  return [out];
};

export const sanitizeLegalHtml = (html: string): string => {
  if (!html) return '';
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const out = document.implementation.createHTMLDocument('');
  const container = out.createElement('div');
  Array.from(parsed.body.childNodes)
    .flatMap((n) => cleanNode(n, out))
    .forEach((n) => container.appendChild(n));
  return container.innerHTML;
};
