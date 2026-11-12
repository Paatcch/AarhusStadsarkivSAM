// Filvisning i et separat vindue. Vinduet følger automatisk det
// registreringsjob man står på i hovedvinduet (via BroadcastChannel).

import { h } from './util.js';
import { fileStage, FILE_CHANNEL } from './filedoc.js';

const root = document.getElementById('file-root');
const channel = new BroadcastChannel(FILE_CHANNEL);
let shownKey = null;

function render(job) {
    const key = job ? `${job.regKey}/${job.id}/${job.file ? job.file.src || job.file.text.length : ''}` : '';
    if (key === shownKey) return;
    shownKey = key;
    document.title = job ? `SAM – Filvisning – ${job.name}` : 'SAM – Filvisning';
    const bar = h(
        'div',
        { class: 'viewer-bar' },
        h('div', { class: 'viewer-title' }, job ? [h('strong', {}, job.name), h('span', {}, ` · ${job.id}`)] : h('strong', {}, 'Filvisning')),
    );
    let content;
    if (!job) content = h('div', { class: 'viewer-stage empty' }, h('p', { class: 'viewer-msg' }, 'Intet registreringsjob er valgt.'));
    else if (!job.file) content = h('div', { class: 'viewer-stage empty' }, h('p', { class: 'viewer-msg' }, 'Dette registreringsjob har ingen fil.'));
    else content = fileStage(job.file, job.name);
    root.replaceChildren(bar, content);
}

channel.addEventListener('message', e => {
    if (e.data?.type === 'job') render(e.data.job);
});
render(null);
channel.postMessage({ type: 'hello' });
