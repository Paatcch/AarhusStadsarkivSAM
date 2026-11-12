// Filer til "Filvisning": billeder vises direkte, tekstdokumenter laves om til
// en rigtig PDF (så de åbnes i browserens PDF-visning).

import { h } from './util.js';

/** Kanal mellem hovedvinduet og filvisnings-vinduet. */
export const FILE_CHANNEL = 'sam-filvisning';

// ---------------------------------------------------------------- Lille PDF-generator

// Tegn uden for Latin-1 som findes i WinAnsiEncoding.
const WIN_ANSI = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

function pdfString(s) {
    let out = '(';
    for (const ch of s) {
        let c = ch.codePointAt(0);
        if (WIN_ANSI[ch]) c = WIN_ANSI[ch];
        else if (c > 255 || (c >= 0x80 && c < 0xa0)) c = 63; // '?'
        if (c === 40 || c === 41 || c === 92) out += '\\' + ch;
        else if (c < 32 || c > 126) out += '\\' + c.toString(8).padStart(3, '0');
        else out += ch;
    }
    return out + ')';
}

function wrap(text, max) {
    const lines = [];
    for (const para of text.split('\n')) {
        if (!para) {
            lines.push('');
            continue;
        }
        let line = '';
        for (const word of para.split(' ')) {
            if (line && (line + ' ' + word).length > max) {
                lines.push(line);
                line = word;
            } else line = line ? `${line} ${word}` : word;
        }
        lines.push(line);
    }
    return lines;
}

/** Laver en A4-PDF af teksten. Første linje bliver overskrift. */
export function makePdf(text) {
    const [title, ...rest] = text.split('\n');
    const body = wrap(rest.join('\n'), 84);
    const pages = [[]];
    let y = 760;
    for (const line of body) {
        if (y < 70) {
            pages.push([]);
            y = 780;
        }
        pages[pages.length - 1].push(`BT /F1 11 Tf 60 ${y} Td ${pdfString(line)} Tj ET`);
        y -= 16;
    }
    pages[0].unshift(`BT /F2 16 Tf 60 790 Td ${pdfString(title)} Tj ET`);

    const objs = [];
    const add = s => objs.push(s) && objs.length;
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add(''); // sidetræ udfyldes nedenfor
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    for (const content of pages) {
        const stream = content.join('\n');
        const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${c} 0 R >>`));
    }
    objs[1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

    let pdf = '%PDF-1.4\n';
    const offsets = [];
    objs.forEach((o, i) => {
        offsets.push(pdf.length);
        pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    pdf += offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    return new Blob([pdf], { type: 'application/pdf' });
}

const urls = new Map();

/** URL til filen (PDF'er laves én gang pr. tekst). */
export function fileUrl(file) {
    if (!file) return null;
    if (file.src) return file.src;
    const key = `${file.type}:${file.text}`;
    if (!urls.has(key)) {
        const blob = file.type === 'pdf' ? makePdf(file.text) : new Blob([file.text], { type: 'text/plain;charset=utf-8' });
        urls.set(key, URL.createObjectURL(blob));
    }
    return urls.get(key);
}

/** Selve filen i stor visning: billede (klik = fuld størrelse) eller PDF/tekst i en ramme. */
export function fileStage(file, name) {
    if (file.type === 'image') {
        const img = h('img', { class: 'viewer-img', src: fileUrl(file), alt: name, title: 'Klik for fuld størrelse' });
        const stage = h('div', { class: 'viewer-stage' }, img);
        img.addEventListener('click', () => {
            stage.classList.toggle('zoomed');
            img.title = stage.classList.contains('zoomed') ? 'Klik for at tilpasse til vinduet' : 'Klik for fuld størrelse';
        });
        return stage;
    }
    return h('div', { class: 'viewer-stage doc' }, h('iframe', { class: 'viewer-doc', src: fileUrl(file), title: file.name || name }));
}
