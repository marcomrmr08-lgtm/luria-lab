// Texto con formato, ligero y seguro.
// Se guarda como texto sencillo con marcas (**negrita**, *cursiva*, __subrayado__, «- » viñetas, «1. » numeración),
// así los datos siguen siendo texto, nunca HTML. Al mostrarlo se escapa todo antes de dar formato.
// El editor mejora un <textarea data-rico>: lo oculta y pone encima una caja editable con barra de formato.
import { esc } from './ui.js';

const enLinea = (l) => esc(l)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/__(.+?)__/g, '<u>$1</u>')
  .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');

// Texto con marcas → HTML seguro (para leer). conVacias: conserva las líneas en blanco (para el editor).
export function mdAHtml(txt, { conVacias = false, bloque = 'p' } = {}) {
  const out = []; let lista = null;
  const cerrar = () => { if (lista) { out.push(`</${lista}>`); lista = null; } };
  for (const l of String(txt || '').split('\n')) {
    let m;
    if (!conVacias && (m = l.match(/^(#{1,4})\s+(.+)/))) { cerrar(); const n = Math.min(m[1].length + 1, 4); out.push(`<h${n}>${enLinea(m[2])}</h${n}>`); }
    else if ((m = l.match(/^\s*[-*•]\s+(.*)/))) { if (lista !== 'ul') { cerrar(); out.push('<ul>'); lista = 'ul'; } out.push(`<li>${enLinea(m[1]) || '<br>'}</li>`); }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (lista !== 'ol') { cerrar(); out.push('<ol>'); lista = 'ol'; } out.push(`<li>${enLinea(m[1]) || '<br>'}</li>`); }
    else if (!l.trim()) { cerrar(); if (conVacias) out.push(`<${bloque}><br></${bloque}>`); }
    else { cerrar(); out.push(`<${bloque}>${enLinea(l)}</${bloque}>`); }
  }
  cerrar();
  if (conVacias) while (out.length && out[out.length - 1] === `<${bloque}><br></${bloque}>`) out.pop();
  return out.join('');
}

// Caja editable → texto con marcas
const BLOQUES = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'PRE']);
function enLineaMd(nodo) {
  let s = '';
  for (const n of nodo.childNodes) {
    if (n.nodeType === 3) { s += n.nodeValue.replace(/ /g, ' '); continue; }
    if (n.nodeType !== 1) continue;
    const t = n.tagName;
    if (t === 'BR') { s += '\n'; continue; }
    if (t === 'UL' || t === 'OL') { s += (s && !s.endsWith('\n') ? '\n' : '') + listaMd(n).join('\n') + '\n'; continue; }
    let dentro = enLineaMd(n);
    if (BLOQUES.has(t)) { s += (s && !s.endsWith('\n') ? '\n' : '') + dentro + '\n'; continue; }
    const st = n.style || {};
    const negrita = t === 'B' || t === 'STRONG' || Number(st.fontWeight) >= 600 || st.fontWeight === 'bold';
    const cursiva = t === 'I' || t === 'EM' || st.fontStyle === 'italic';
    const subr = t === 'U' || /underline/.test(st.textDecoration || st.textDecorationLine || '');
    const envolver = (m) => { const a = dentro.match(/^\s*/)[0]; const z = dentro.match(/\s*$/)[0]; const c = dentro.trim(); dentro = c ? a + m + c + m + z : dentro; };
    if (!dentro.includes('\n')) { if (subr) envolver('__'); if (cursiva) envolver('*'); if (negrita) envolver('**'); }
    s += dentro;
  }
  return s;
}
function listaMd(lista, nivel = 0) {
  const lineas = []; let n = Number(lista.getAttribute('start')) || 1;
  for (const li of lista.children) {
    if (li.tagName !== 'LI') continue;
    const sub = [...li.children].filter((c) => c.tagName === 'UL' || c.tagName === 'OL');
    const copia = li.cloneNode(true); copia.querySelectorAll(':scope > ul, :scope > ol').forEach((x) => x.remove());
    const txt = enLineaMd(copia).replace(/\n+/g, ' ').trim();
    lineas.push(`${'  '.repeat(nivel)}${lista.tagName === 'OL' ? `${n++}.` : '-'} ${txt}`);
    sub.forEach((x) => lineas.push(...listaMd(x, nivel + 1)));
  }
  return lineas;
}
export function htmlAMd(caja) {
  const lineas = [];
  let actual = '';
  const volcar = () => { if (actual !== '') { lineas.push(...actual.split('\n')); actual = ''; } };
  for (const n of caja.childNodes) {
    if (n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL')) { volcar(); lineas.push(...listaMd(n)); continue; }
    if (n.nodeType === 1 && BLOQUES.has(n.tagName)) { volcar(); const t = enLineaMd(n); lineas.push(...(t === '' ? [''] : t.replace(/\n$/, '').split('\n'))); continue; }
    if (n.nodeType === 1 && n.tagName === 'BR') { actual += '\n'; continue; }
    actual += n.nodeType === 3 ? n.nodeValue.replace(/ /g, ' ') : enLineaMd({ childNodes: [n] });
  }
  volcar();
  return lineas.map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
}

// ---------- Editor ----------
const ORDENES = [
  ['bold', '<b>N</b>', 'Negrita'],
  ['italic', '<i style="font-family:Georgia,serif">K</i>', 'Cursiva'],
  ['underline', '<u>S</u>', 'Subrayado'],
  ['insertUnorderedList', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="7" r="1.3" fill="currentColor"/><circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="5" cy="17" r="1.3" fill="currentColor"/><path d="M10 7h10M10 12h10M10 17h10"/></svg>', 'Viñetas'],
  ['insertOrderedList', '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><text x="2.5" y="9" font-size="7" fill="currentColor" stroke="none" font-weight="700">1</text><text x="2.5" y="19" font-size="7" fill="currentColor" stroke="none" font-weight="700">2</text><path d="M10 7h10M10 17h10"/></svg>', 'Numeración'],
];

function bloqueDe(caja, nodo) {
  while (nodo && nodo !== caja && !(nodo.nodeType === 1 && (BLOQUES.has(nodo.tagName) || nodo.tagName === 'LI'))) nodo = nodo.parentNode;
  return nodo;
}

function mejorar(ta) {
  if (ta.dataset.ricoListo) return;
  ta.dataset.ricoListo = '1';
  const envoltura = document.createElement('div'); envoltura.className = 'rico';
  const barra = document.createElement('div'); barra.className = 'rico-barra'; barra.setAttribute('role', 'toolbar'); barra.setAttribute('aria-label', 'Formato del texto');
  barra.innerHTML = ORDENES.map(([c, ic, t]) => `<button type="button" data-cmd="${c}" title="${t}" aria-label="${t}" aria-pressed="false">${ic}</button>`).join('');
  const caja = document.createElement('div');
  caja.className = `${ta.className} rico-caja`.trim(); caja.contentEditable = 'true';
  caja.setAttribute('role', 'textbox'); caja.setAttribute('aria-multiline', 'true');
  if (ta.id) document.querySelector(`label[for="${ta.id}"]`)?.addEventListener('click', (e) => { e.preventDefault(); caja.focus(); });
  const etq = ta.id && document.querySelector(`label[for="${ta.id}"]`); if (etq) caja.setAttribute('aria-label', etq.textContent.trim()); else if (ta.getAttribute('aria-label')) caja.setAttribute('aria-label', ta.getAttribute('aria-label'));
  caja.dataset.placeholder = ta.placeholder || '';
  caja.style.cssText = ta.style.cssText;
  caja.style.minHeight = `${Math.max(2, Number(ta.getAttribute('rows')) || 3) * 1.5 + 0.8}em`;
  caja.innerHTML = mdAHtml(ta.value, { conVacias: true, bloque: 'div' });
  envoltura.append(barra, caja);
  ta.before(envoltura); ta.hidden = true; ta.required = false;

  let alEntrar = ta.value;
  const vacia = () => caja.classList.toggle('vacia', !caja.textContent.trim() && !caja.querySelector('li'));
  // Además de al salir, se avisa del cambio tras una pausa al escribir: nada se pierde si se cambia de pantalla
  let pausa = null;
  const avisarCambio = () => { clearTimeout(pausa); if (ta.value !== alEntrar) { alEntrar = ta.value; ta.dispatchEvent(new Event('change', { bubbles: true })); } };
  const sincronizar = () => { const v = htmlAMd(caja); if (v !== ta.value) { ta.value = v; ta.dispatchEvent(new Event('input', { bubbles: true })); clearTimeout(pausa); pausa = setTimeout(avisarCambio, 900); } vacia(); };
  const estados = () => barra.querySelectorAll('[data-cmd]').forEach((b) => { let on = false; try { on = document.queryCommandState(b.dataset.cmd); } catch {} b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  vacia();

  barra.addEventListener('mousedown', (e) => e.preventDefault()); // no perder la selección
  barra.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmd]'); if (!b) return;
    if (document.activeElement !== caja) caja.focus();
    document.execCommand(b.dataset.cmd, false);
    sincronizar(); estados();
  });
  caja.addEventListener('focus', () => {
    alEntrar = ta.value; envoltura.classList.add('activa');
    try { document.execCommand('defaultParagraphSeparator', false, 'div'); } catch {}
    // Caja vacía: una línea propia, para que viñetas y saltos de línea se comporten bien desde el principio
    if (!caja.firstChild) { caja.innerHTML = '<div><br></div>'; const r = document.createRange(); r.setStart(caja.firstChild, 0); r.collapse(true); const sl = getSelection(); sl.removeAllRanges(); sl.addRange(r); }
    estados();
  });
  caja.addEventListener('blur', () => {
    envoltura.classList.remove('activa'); sincronizar(); avisarCambio();
  });
  caja.addEventListener('keyup', estados); caja.addEventListener('mouseup', estados);
  caja.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && ['b', 'i', 'u'].includes(k)) { e.preventDefault(); document.execCommand({ b: 'bold', i: 'italic', u: 'underline' }[k], false); sincronizar(); estados(); }
  });
  // Pegar siempre como texto: sin estilos raros de otras webs
  caja.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData)?.getData('text/plain') || '';
    document.execCommand('insertText', false, t);
  });
  caja.addEventListener('drop', (e) => e.preventDefault());
  // «- » o «* » al principio de una línea → viñetas; «1. » → numeración
  caja.addEventListener('input', (e) => {
    if (e.inputType === 'insertText' && (e.data === ' ' || e.data === ' ')) {
      const sel = getSelection(); const nodo = sel.anchorNode;
      if (nodo?.nodeType === 3 && sel.isCollapsed) {
        const bloque = bloqueDe(caja, nodo);
        if (bloque && bloque.tagName !== 'LI') {
          const antes = nodo.nodeValue.slice(0, sel.anchorOffset);
          const delante = bloque === caja ? '' : (() => { const r = document.createRange(); r.setStart(bloque, 0); r.setEnd(nodo, 0); return r.toString(); })();
          const m = !delante && antes.match(/^([-*•]|\d+[.)])[\s ]$/);
          if (m) {
            // Se borran las marcas con el propio editor (así el cursor se queda en su línea) y se convierte en lista
            const r = document.createRange(); r.setStart(nodo, sel.anchorOffset - antes.length); r.setEnd(nodo, sel.anchorOffset);
            sel.removeAllRanges(); sel.addRange(r);
            document.execCommand('delete', false);
            document.execCommand(/\d/.test(m[1]) ? 'insertOrderedList' : 'insertUnorderedList', false);
          }
        }
      }
    }
    sincronizar(); estados();
  });
}

export function mejorarRicos(raiz = document) {
  raiz.querySelectorAll?.('textarea[data-rico]').forEach(mejorar);
}

// Texto con marcas → texto sencillo (para vistas previas de una línea)
export const mdATexto = (t) => String(t || '')
  .replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2')
  .replace(/^\s*[-*•]\s+/gm, '• ').replace(/\n+/g, ' ').trim();
