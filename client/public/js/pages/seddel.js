// Registreringssedler (topmenuen): "Opret registreringsseddel" (side) og
// "Genåbn registreringsseddel" (pop-up). Felterne følger SAM-manualen,
// afsnittet om registreringssedlen (s. 6–7).

import { h, today } from '../util.js';
import { createRegistration, nextRegistrationId, reopenRegistration } from '../store.js';
import { parseDisplayDate, formatDisplayDate, validateDate } from '../date.js';

// [nøgle, label, obligatorisk, flere linjer]
const GROUPS = [
    ['Identifikation', [['registreringsdato', 'Registreringsdato', true], ['arkivskaber', 'Arkivskaber', true], ['enhedsID', 'EnhedsID (arkivID)', true]]],
    ['Giver', [['giverNavn', 'Navn', true], ['kontaktperson', 'Kontaktperson', false], ['adresse', 'Adresse', true], ['telefon', 'Telefon', true], ['email', 'E-mail', true]]],
    ['Historik', [['afleveringshistorik', 'Afleveringshistorik', false, true], ['indholdVedModtagelse', 'Indhold ved modtagelse', false, true]]],
    ['Noter', [['procesnoter', 'Procesnoter', false, true], ['registreringsnoter', 'Registreringsnoter', false, true], ['rettighedsnoter', 'Rettighedsnoter', false, true], ['andreNoter', 'Andre noter', false, true]]],
];

export function renderOpretPage(root, { user, navigate }) {
    document.title = 'SAM – Opret registreringsseddel';
    const values = { registreringsdato: today() };
    let dirty = false;
    const inputs = new Map();

    const createJob = h('input', { type: 'checkbox', id: 'seddel-createjob', checked: true });
    const jobName = h('input', { type: 'text', id: 'seddel-jobname', class: 'settings-input', placeholder: 'Oftest det samme som arkivskaberen' });
    const jobType = h('select', { id: 'seddel-jobtype', class: 'settings-input' }, h('option', { value: 'Normal' }, 'Normal'), h('option', { value: 'Frivillig' }, 'Frivillig'));
    createJob.addEventListener('change', () => {
        jobName.disabled = !createJob.checked;
        jobType.disabled = !createJob.checked;
        jobRow.classList.toggle('disabled', !createJob.checked);
    });
    const jobRow = h(
        'div',
        { class: 'seddel-job' },
        h('div', { class: 'seddel-field required' }, h('label', { for: 'seddel-jobname' }, 'Jobnavn'), jobName),
        h('div', { class: 'seddel-field' }, h('label', { for: 'seddel-jobtype' }, 'Jobtype'), jobType),
    );

    const errorBox = h('div', { class: 'seddel-errors', role: 'alert', hidden: true });

    function field([key, label, required, multiline]) {
        const id = `seddel-${key}`;
        const input = multiline
            ? h('textarea', { id, class: 'settings-input', rows: 3 })
            : h('input', { id, class: 'settings-input', type: key === 'email' ? 'email' : key === 'telefon' ? 'tel' : 'text' });
        if (key === 'registreringsdato') {
            input.value = formatDisplayDate(values.registreringsdato);
            input.placeholder = 'dd-mm-åååå';
        }
        if (required) input.setAttribute('aria-required', 'true');
        input.addEventListener('input', () => {
            dirty = true;
            wrap.classList.toggle('filled', !!input.value.trim());
        });
        const wrap = h('div', { class: 'seddel-field' + (required ? ' required' : '') + (multiline ? ' wide' : '') + (input.value ? ' filled' : '') }, h('label', { for: id }, label, required ? ' *' : ''), input);
        inputs.set(key, { input, label, required, wrap });
        return wrap;
    }

    const form = h(
        'form',
        { class: 'seddel-form', novalidate: true, onsubmit: e => (e.preventDefault(), submit()) },
        h('h1', { class: 'settings-title' }, 'Opret registreringsseddel'),
        h('p', { class: 'settings-help' }, 'Registreringssedlen er indkomstens journal med de overordnede oplysninger om indkomsten. Felter med * skal udfyldes. Når sedlen er oprettet, vises den under “Alle Registreringsjobs”.'),
        h(
            'section',
            { class: 'settings-card' },
            h('h2', {}, 'Registreringsjob'),
            h('label', { class: 'seddel-check', for: 'seddel-createjob' }, createJob, ' Opret registreringsjob'),
            jobRow,
        ),
        ...GROUPS.map(([title, fields]) =>
            h(
                'section',
                { class: 'settings-card' },
                h('h2', {}, title),
                title === 'Identifikation'
                    ? h('div', { class: 'seddel-field' }, h('span', { class: 'settings-label' }, 'RegistreringsID'), h('span', { class: 'settings-value' }, `${nextRegistrationId()} (tildeles automatisk)`))
                    : null,
                h('div', { class: 'seddel-grid' }, fields.map(field)),
            ),
        ),
        errorBox,
        h(
            'div',
            { class: 'tpl-actions' },
            h('button', { type: 'submit', class: 'btn btn-primary' }, 'Opret'),
            h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => navigate('#/') }, 'Annuller'),
        ),
    );
    root.append(h('div', { class: 'settings' }, form));
    jobName.focus();

    function submit(go = true) {
        const errors = [];
        const data = {};
        for (const [key, { input, label, required }] of inputs) {
            const v = input.value.trim();
            if (required && !v) errors.push(`${label} skal udfyldes.`);
            data[key] = v;
        }
        if (createJob.checked && !jobName.value.trim()) errors.push('Jobnavn skal udfyldes, når der oprettes et registreringsjob.');
        const iso = parseDisplayDate(data.registreringsdato);
        if (data.registreringsdato) {
            const err = iso == null ? 'Skriv datoen som dag-måned-år.' : validateDate(iso);
            if (err) errors.push(`Registreringsdato: ${err}`);
            else data.registreringsdato = iso;
        }
        if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) errors.push('E-mail er ikke en gyldig e-mailadresse.');
        errorBox.hidden = !errors.length;
        errorBox.replaceChildren(...(errors.length ? [h('strong', {}, 'Registreringssedlen kan ikke oprettes endnu:'), h('ul', {}, errors.map(e => h('li', {}, e)))] : []));
        if (errors.length) {
            errorBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            return;
        }
        const reg = createRegistration({ seddel: data, createJob: createJob.checked, jobName: jobName.value.trim(), jobType: jobType.value }, user);
        dirty = false;
        if (go) navigate(`#/?ny=${encodeURIComponent(reg.key)}`);
    }

    return {
        isDirty: () => dirty,
        save: () => submit(false),
        dialog: { title: 'Vil du oprette registreringssedlen?', text: 'Du har udfyldt en registreringsseddel, som ikke er oprettet. Hvis du lukker uden at gemme, går oplysningerne tabt.' },
    };
}

/** Pop-up: Genåbn registreringsseddel ud fra registreringsID. */
export function openReopenDialog({ navigate }) {
    const input = h('input', { type: 'text', id: 'reopen-id', class: 'settings-input', placeholder: 'fx 91+00250', autocomplete: 'off' });
    const msg = h('p', { class: 'reopen-msg', role: 'alert' });
    const done = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey, true);
    };
    const onKey = e => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            done();
        }
    };
    function fetchIt() {
        const res = reopenRegistration(input.value);
        if (res.error) {
            msg.textContent = res.error;
            input.focus();
            return;
        }
        done();
        navigate(`#/?ny=${encodeURIComponent(res.reg.key)}`);
    }
    const overlay = h(
        'div',
        { class: 'modal-overlay', onclick: e => e.target === overlay && done() },
        h(
            'form',
            { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'reopen-title', onsubmit: e => (e.preventDefault(), fetchIt()) },
            h('h2', { id: 'reopen-title' }, 'Genåbn registreringsseddel'),
            h('p', {}, 'Skriv registreringsID’et på en registreringsseddel, der er færdiggjort og har passeret korrektur. Den lægges så tilbage under Aktuelle jobs.'),
            h('label', { for: 'reopen-id', class: 'settings-label' }, 'RegistreringsID'),
            input,
            msg,
            h('div', { class: 'modal-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: done }, 'Annuller'), h('button', { type: 'submit', class: 'btn btn-primary' }, 'Hent')),
        ),
    );
    document.body.append(overlay);
    document.addEventListener('keydown', onKey, true);
    input.focus();
}
