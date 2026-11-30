/**
 * Sanitizador por lista blanca (sin dependencias) para la vista previa de los
 * documentos legales. El API debe sanitizar también al guardar; esto solo evita
 * ejecutar nada en el navegador del admin mientras escribe.
 */
const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'strong', 'b', 'em', 'i', 'u', 's', 'small', 'sup', 'sub',
  'ul', 'ol', 'li', 'blockquote', 'span', 'div', 'section', 'article', 'header', 'footer',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'a', 'dl', 'dt', 'dd',
]);

const ALLOWED_ATTRS = new Set(['href', 'title', 'colspan', 'rowspan', 'class', 'id', 'lang', 'dir']);

/** Etiquetas que se eliminan con todo su contenido. */
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'svg', 'math', 'form', 'textarea', 'select', 'button', 'input', 'link', 'meta', 'base', 'frame', 'frameset', 'img', 'video', 'audio', 'source', 'picture', 'canvas']);

const SAFE_HREF = /^(https?:|mailto:|tel:|#)/i;

export const sanitizeHtml = (html: string): string => {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<div id="__root">${html}</div>`, 'text/html');
  const root = doc.getElementById('__root');
  if (!root) return '';

  const walk = (node: Element) => {
    for (const child of Array.from(node.children)) {
      const tag = child.tagName.toLowerCase();
      if (DROP_WITH_CONTENT.has(tag)) {
        child.remove();
        continue;
      }
      if (!ALLOWED_TAGS.has(tag)) {
        // Desenvuelve: conserva el texto, quita la etiqueta.
        walk(child);
        child.replaceWith(...Array.from(child.childNodes));
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        if (!ALLOWED_ATTRS.has(name)) {
          child.removeAttribute(attr.name);
          continue;
        }
        if (name === 'href') {
          const value = attr.value.trim().replace(/[\u0000-\u001F\s]+/g, '');
          if (!SAFE_HREF.test(value)) child.removeAttribute(attr.name);
          else {
            child.setAttribute('rel', 'noopener noreferrer nofollow');
            child.setAttribute('target', '_blank');
          }
        }
      }
      walk(child);
    }
    // Comentarios fuera.
    for (const c of Array.from(node.childNodes)) if (c.nodeType === Node.COMMENT_NODE) c.remove();
  };

  walk(root);
  return root.innerHTML;
};
