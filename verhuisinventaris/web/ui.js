'use strict';

const $ = id => document.getElementById(id);
let inventory = { revision: -1, boxes: [], labels: [] };
let labelsById = new Map();
let useCounts = new Map();
let currentBoxId = null;
let editTarget = null;
let linksOpen = false;
let saving = false;
const pendingKeys = new Map();
const groups = [];
const kinds = {
  container: {plural:'Containers',single:'Container',input:'Nieuwe container',all:'Alle containers'},
  indicator: {plural:'Indicatoren',single:'Indicator',input:'Nieuwe indicator',all:'Alle indicatoren'},
  room: { plural: 'Ruimtes', single: 'Ruimte', input: 'Nieuwe ruimte', all: 'Alle ruimtes' },
  category: { plural: 'Categorieën', single: 'Categorie', input: 'Nieuwe categorie', all: 'Alle categorieën' },
};
const collator = new Intl.Collator('nl', { numeric: true, sensitivity: 'base' });
const quantity = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const boxCount = n => quantity(n, 'doos', 'dozen');
const itemCount = n => quantity(n, 'item', 'items');

function el(tag, className = '', text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(text, className, click, label) {
  const node = el('button', className, text);
  node.type = 'button';
  if (label) node.setAttribute('aria-label', label);
  node.addEventListener('click', click);
  return node;
}

function feedback(message, isError = false) {
  const surface = $('edit-dialog').open ? $('edit-dialog') : $('box-dialog').open ? $('box-dialog') : document.querySelector('main');
  const out = surface.querySelector('[data-feedback]');
  out.classList.toggle('error', isError);
  out.setAttribute('role', isError ? 'alert' : 'status');
  out.hidden = false;
  out.textContent = message;
  if (isError) out.scrollIntoView({ block: 'nearest' });
}

function accept(next) {
  if (next.revision <= inventory.revision) return;
  inventory = next;
  inventory.labels.sort((a, b) => collator.compare(a.name, b.name));
  labelsById = new Map(inventory.labels.map(label => [label.id, label]));
  useCounts = new Map();
  for (const box of inventory.boxes) {
    for (const id of box.labelIds) useCounts.set(id, (useCounts.get(id) || 0) + 1);
  }
  $('new-box').disabled = false;
  $('totals').textContent = boxCount(inventory.boxes.length) + ' · ' +
    itemCount(inventory.boxes.reduce((count, box) => count + box.items.length, 0) + inventory.looseItems.length);
  setContainers($('loose-container'),Number($('loose-container').value));
  $('box-goal').replaceChildren();

  $('goal-list').replaceChildren();
  for (const goal of next.purposes) {
    $('box-goal').add(new Option(goal.name,goal.name));

    const row = el('li','name-row');
    const count = next.boxes.filter(box => box.goal === goal.name).length;
    row.append(el('span','row-name',goal.name + ' · ' + boxCount(count)),
      button('Wijzig','text-button',()=>openEdit('goal',goal),goal.name + ' wijzigen'));
    $('goal-list').append(row);
  }

  renderFilters();
  renderCards();
  for (const group of groups.filter(group => !group.inBox)) renderGroup(group);
  if (currentBoxId !== null) renderBox();
}

async function refresh() {
  try {
    const response = await fetch('./api/inventory', { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error();
    accept(await response.json());
    $('load-error').hidden = true;
  } catch {
    $('load-message').textContent = 'De inventaris kon niet worden opgehaald.';
    $('load-error').hidden = false;
  }
}

function requestKey() {
  // getRandomValues is available on local HTTP Home Assistant installations too.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function change(command) {
  if (saving) return null;
  if (inventory.revision < 0) {
    feedback('Laad eerst de inventaris opnieuw.', true);
    return null;
  }
  const key = JSON.stringify(command);
  const requestId = pendingKeys.get(key) || requestKey();
  pendingKeys.set(key, requestId);
  saving = true;
  const controls = [...document.querySelectorAll('button[type="submit"]:enabled, #new-box:enabled, #box-goal:enabled, input[type="checkbox"]:enabled')];
  for (const control of controls) control.disabled = true;
  try {
    const response = await fetch('./api/change', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId, command }), signal: AbortSignal.timeout(15000),
    });
    const body = await response.json();
    if (body.inventory) accept(body.inventory);
    if (!response.ok) {
      if (response.status < 500) pendingKeys.delete(key);
      feedback(body.error || 'De wijziging is mislukt.', true);
      return null;
    }
    pendingKeys.delete(key);
    $('load-error').hidden = true;
    return body.result;
  } catch {
    feedback('De verbinding is onderbroken. Probeer dezelfde handeling opnieuw.', true);
    return null;
  } finally {
    saving = false;
    for (const control of controls) control.disabled = false;
  }
}

const selections = Object.fromEntries(['room','category','goal','container','indicator'].map(kind => [kind,new Set()]));

function setContainers(select, current) {
  select.replaceChildren(new Option('Geen container',''));
  for (const label of inventory.labels.filter(label => label.kind === 'container')) select.add(new Option(label.name,label.id));
  select.value = labelsById.has(current) ? String(current) : '';
}

function renderFilters() {
  const panel = $('multi-filters');
  const opened = new Set([...panel.querySelectorAll('details[open]')].map(node => node.dataset.kind));
  panel.replaceChildren();
  for (const [kind,selected] of Object.entries(selections)) {
    const choices = kind === 'goal' ? inventory.purposes : inventory.labels.filter(label => label.kind === kind);
    for (const id of selected) if (!choices.some(label => label.id === id)) selected.delete(id);
    const group = el('details','filter-group');
    group.dataset.kind = kind;
    group.open = opened.has(kind);
    const title = kind === 'goal' ? 'Doelen' : kinds[kind].plural;
    const caption = el('summary','',title + (selected.size ? ' (' + selected.size + ')' : ''));
    group.append(caption);
    for (const label of choices) {
      const row = el('label','choice');
      const check = el('input');
      check.type = 'checkbox';
      check.checked = selected.has(label.id);
      check.addEventListener('change',() => {
        if (check.checked) selected.add(label.id); else selected.delete(label.id);
        caption.textContent = title + (selected.size ? ' (' + selected.size + ')' : '');
        renderCards();
      });
      row.append(check,el('span','',label.name));
      group.append(row);
    }
    if (!choices.length) group.append(el('p','hint','Nog geen keuzes'));
    panel.append(group);
  }
}

function matches(kind, ids) {
  const selected = selections[kind];
  return !selected.size || ids.some(id => selected.has(id));
}

function fold(value) {
  return value.trim().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‐‑‒–—−]/gu, '-')
    .replace(/\s+/gu, ' ').toLocaleLowerCase('nl');
}

function tag(label) {
  const node = el('span', 'tag ' + label.kind, label.name);
  node.title = kinds[label.kind].single + ' · ' + label.name;
  return node;
}

function tags(box) {
  return inventory.labels.filter(label => box.labelIds.includes(label.id))
    .sort((a, b) => Number(a.kind !== 'room') - Number(b.kind !== 'room')).map(tag);
}

function highlight(name, query) {
  const line = el('span');
  const start = name.toLocaleLowerCase('nl').indexOf(query.toLocaleLowerCase('nl'));
  if (start < 0) line.append(el('mark', '', name));
  else line.append(name.slice(0, start), el('mark', '', name.slice(start, start + query.length)), name.slice(start + query.length));
  return line;
}

function boxCard(box, matching, query) {
  const card = button('', 'box-card', () => openBox(box.id), 'Doos ' + box.number + ' openen');
  card.dataset.box = String(box.id);
  const contentsId = 'preview-' + box.id;
  card.setAttribute('aria-describedby', contentsId);
  const top = el('span', 'card-top');
  const arrow = el('span', 'card-arrow', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  top.append(el('span', 'card-title', 'Doos ' + box.number), arrow);
  card.append(top);
  if (matching) {
    const list = el('span', 'match-list');
    list.id = contentsId;
    for (const item of matching) list.append(highlight(item.name, query));
    card.append(list);
  } else {
    const preview = box.items.slice(0, 3).map(item => item.name).join(' · ');
    const contents = el('span', 'card-preview', preview ? preview + (box.items.length > 3 ? ' …' : '') : 'Nog geen items');
    contents.id = contentsId;
    card.append(contents);
  }
  {
    const labels = el('span', 'tags');
    labels.append(el('span', 'tag goal', box.goal));
    if (box.containerId) labels.append(tag(labelsById.get(box.containerId)));
    labels.append(...tags(box));
    card.append(labels);
  }
  if (box.items.length) {
    const bottom = el('span', 'card-bottom');
    bottom.append(el('span', 'small-count', itemCount(box.items.length)));
    card.append(bottom);
  }
  return card;
}

function displayedNumber(id) {
  return inventory.boxes.find(box => box.id === id)?.number;
}

function emptyState(filtered) {
  const panel = el('div', 'empty-state');
  const icon = el('img');
  icon.src = './icon.png';
  icon.alt = '';
  icon.width = 44;
  icon.height = 44;
  const emptyTitle = inventory.nextBoxNumber === 1 ? 'Je eerste verhuisdoos' : 'Je hebt geen dozen in je overzicht';
  panel.append(icon, el('strong', '', filtered ? 'Geen dozen gevonden' : emptyTitle),
    el('p', '', filtered ? 'Probeer een andere zoekterm of wis de filters.' :
      'Kies ‘Doos toevoegen’ om doos ' + inventory.nextBoxNumber + ' aan te maken.'));
  return panel;
}

function renderCards() {
  if (inventory.revision < 0) return;
  const raw = $('query').value.trim();
  const query = fold(raw);
  const filtered = Boolean(query || Object.values(selections).some(values => values.size));
  const cards = [];
  for (const box of inventory.boxes) {
    if (!matches('container',[box.containerId]) || !matches('goal',[box.goalId])) continue;
    if (!['room','category','indicator'].every(kind => matches(kind,box.labelIds))) continue;
    const matching = query ? box.items.filter(item => fold(item.name).includes(query)) : null;
    if (matching && !matching.length) continue;
    cards.push(boxCard(box, matching, raw));
  }
  const loose = inventory.looseItems.filter(item => (!query || fold(item.name).includes(query))
    && matches('container',[item.containerId]) && ['room','category','indicator','goal'].every(kind => !selections[kind].size));
  $('loose-list').replaceChildren(...loose.map(item => {
    const row = el('li','item-row');
    const location = labelsById.get(item.containerId)?.name || 'Geen container';
    row.append(el('span','row-name',item.name + ' · ' + location),button('Wijzig','text-button',()=>openEdit('loose',item)));
    return row;
  }));
  $('loose-empty').hidden = loose.length > 0;
  $('loose-empty').textContent = filtered ? 'Geen losse items binnen deze selectie.' : 'Nog geen losse items.';
  $('clear').hidden = !filtered;
  $('results-title').textContent = filtered ? boxCount(cards.length) + ' gevonden' : 'Dozenoverzicht';
  $('cards').replaceChildren(...(cards.length ? cards : [emptyState(filtered)]));
}

function navigate(toLabels) {
  $('boxes-view').hidden = toLabels;
  $('labels-view').hidden = !toLabels;
  $('loose-view').hidden = toLabels;
  $(toLabels ? 'nav-labels' : 'nav-boxes').setAttribute('aria-current', 'page');
  $(toLabels ? 'nav-boxes' : 'nav-labels').removeAttribute('aria-current');
  document.querySelector('main [data-feedback]').hidden = true;
}

function mountGroup(kind, inBox) {
  const words = kinds[kind];
  const panel = el(inBox ? 'fieldset' : 'section', inBox ? 'link-group' : 'catalog-panel');
  panel.dataset.kind = kind;
  const heading = el(inBox ? 'legend' : 'h2', '', words.plural);
  const list = el(inBox ? 'div' : 'ul', inBox ? 'choices' : 'name-list');
  const empty = el('p', 'hint', 'Nog geen ' + words.plural.toLocaleLowerCase('nl') + '.');
  const form = el('form', 'add-form');
  const input = el('input');
  input.placeholder = words.input;
  input.setAttribute('aria-label', words.input);
  input.required = true;
  input.maxLength = 80;
  input.autocomplete = 'off';
  const submit = el('button', inBox ? 'secondary' : 'primary', inBox ? 'Koppelen' : 'Toevoegen');
  submit.type = 'submit';
  form.append(input, submit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) { input.value = ''; input.reportValidity(); return; }
    const boxId = currentBoxId;
    const command = { type: 'addLabel', kind, name };
    if (inBox) command.boxId = boxId;
    const result = await change(command);
    if (!result || (inBox && currentBoxId !== boxId)) return;
    if (input.value.trim() === name) input.value = '';
    const savedName = labelsById.get(result.id)?.name || name;
    feedback(inBox ? savedName + ' gekoppeld aan doos ' + displayedNumber(boxId) + '.' : savedName + ' toegevoegd.');
    input.focus({ preventScroll: true });
  });
  panel.append(heading, ...(inBox ? [list, empty, form] : [form, list, empty]));
  $(inBox ? 'link-editor' : 'catalog').append(panel);
  groups.push({ kind, inBox, list, empty, input });
}

function renderGroup(group, box) {
  const rows = inventory.labels.filter(label => label.kind === group.kind).map(label => {
    if (group.inBox) {
      const wrapper = el('label', 'choice ' + group.kind);
      const check = el('input');
      check.type = 'checkbox';
      check.checked = box.labelIds.includes(label.id);
      check.addEventListener('change', async () => {
        const selected = check.checked;
        const result = await change({ type: 'setLink', boxId: box.id, labelId: label.id, selected });
        if (!result) check.checked = !selected;
        if ($('box-dialog').open && currentBoxId === box.id) {
          const current = group.list.querySelector('[data-label="' + label.id + '"]');
          current?.focus({ preventScroll: true });
        }
      });
      check.dataset.label = String(label.id);
      wrapper.append(check, el('span', '', label.name));
      return wrapper;
    }
    const count = useCounts.get(label.id) || 0;
    const row = el('li', 'name-row');
    const parts = el('span', 'row-parts');
    const usage = group.kind === 'container' ? boxCount(inventory.boxes.filter(box => box.containerId === label.id).length) +
      ' · ' + itemCount(inventory.looseItems.filter(item => item.containerId === label.id).length) : boxCount(count);
    parts.append(tag(label), el('small', '', usage));
    row.append(parts, button('Wijzig', 'text-button', () => openEdit(group.kind, label), label.name + ' wijzigen'));
    return row;
  });
  group.list.replaceChildren(...rows);
  group.empty.hidden = rows.length > 0;
}

function openBox(id, packing = false) {
  currentBoxId = id;
  linksOpen = false;
  const oldPdf = $('box-dialog').querySelector('.saved-pdf');
  if (oldPdf) { URL.revokeObjectURL(oldPdf.href); oldPdf.remove(); }
  $('item-name').value = '';
  for (const group of groups.filter(group => group.inBox)) group.input.value = '';
  $('box-dialog').querySelector('[data-feedback]').hidden = true;
  renderBox();
  if (currentBoxId === null) return;
  $('box-dialog').showModal();
  $('box-dialog').scrollTop = 0;
  $(packing ? 'item-name' : 'close-box').focus({ preventScroll: true });
}

function renderBox() {
  const box = inventory.boxes.find(entry => entry.id === currentBoxId);
  if (!box) {
    currentBoxId = null;
    if ($('box-dialog').open) $('box-dialog').close();
    return;
  }
  $('box-goal').value = box.goal;
  setContainers($('box-container'),box.containerId);
  $('box-indicators').replaceChildren(...inventory.labels.filter(label=>label.kind==='indicator').map(label=>{
    const row = el('label','choice');
    const check = el('input');
    check.type = 'checkbox'; check.checked = box.labelIds.includes(label.id);
    check.addEventListener('change',async()=>{
      if (!await change({type:'setLink',boxId:box.id,labelId:label.id,selected:check.checked}) && currentBoxId===box.id) renderBox();
    });
    row.append(check,el('span','',label.name));
    return row;
  }));
  $('box-title').textContent = 'Doos ' + box.number;
  $('toggle-links').textContent = linksOpen ? 'Klaar' : 'Indeling wijzigen';
  $('toggle-links').setAttribute('aria-expanded', String(linksOpen));
  $('link-editor').hidden = !linksOpen;
  $('detail-tags').hidden = linksOpen;
  const assigned = tags(box).filter(node => !node.classList.contains('indicator'));
  $('detail-tags').replaceChildren(...(assigned.length ? assigned : [el('span', 'hint', 'Nog geen ruimte of categorie gekoppeld.')]));
  if (linksOpen) for (const group of groups.filter(group => group.inBox)) renderGroup(group, box);
  $('item-total').textContent = itemCount(box.items.length);
  $('no-items').hidden = box.items.length > 0;
  $('empty-box-actions').hidden = box.items.length > 0;
  $('items').replaceChildren(...box.items.map(item => {
    const row = el('li', 'item-row');
    row.append(el('span', 'row-name', item.name), button('Wijzig', 'text-button', () => openEdit('item', item), item.name + ' wijzigen'));
    return row;
  }));
}

function openEdit(kind, record) {
  const word = kind === 'loose' ? 'Los item' : kind === 'item' ? 'Item' : kind === 'box' ? 'Doos' : kind === 'goal' ? 'Doel' : kinds[kind].single;
  editTarget = { kind, id: record.id, name: record.name, containerId:record.containerId, word, removing: false };
  $('loose-edit-field').hidden = kind !== 'loose';
  if (kind === 'loose') setContainers($('loose-edit-container'),record.containerId);
  $('edit-title').textContent = word + ' wijzigen';
  $('edit-name').value = record.name || '';
  $('edit-name').maxLength = ['item','loose'].includes(kind) ? 200 : 80;
  $('edit-name').disabled = false;
  $('edit-fields').hidden = false;
  $('confirmation').hidden = true;
  $('edit-remove').hidden = kind === 'goal' ? inventory.purposes.length < 2 || inventory.boxes.some(box => box.goal === record.name) : kind === 'container' ? [...inventory.boxes,...inventory.looseItems].some(entry=>entry.containerId===record.id) : kind !== 'indicator' && kind in kinds && Boolean(useCounts.get(record.id));
  $('save-edit').textContent = 'Opslaan';
  $('save-edit').className = 'primary';
  $('edit-dialog').querySelector('[data-feedback]').hidden = true;
  if (kind === 'box') confirmRemoval();
  $('edit-dialog').showModal();
  if (kind === 'box') $('cancel-edit').focus();
  else { $('edit-name').focus(); $('edit-name').select(); }
}

function confirmRemoval() {
  editTarget.removing = true;
  const { kind, id, word, name } = editTarget;
  $('edit-title').textContent = word + ' verwijderen?';
  $('confirmation').textContent = kind === 'box'
    ? 'Doos ' + displayedNumber(id) + ' is leeg. Het nummer komt weer vrij.'
    : 'Wil je ‘' + name + '’ verwijderen' + (kind === 'item' ? ' uit doos ' + displayedNumber(currentBoxId) : ' uit de indeling') + '?';
  if (kind === 'indicator') $('confirmation').textContent = 'Verwijder ‘' + name + '’ uit de instellingen en van alle gekoppelde dozen?';
  $('loose-edit-field').hidden = true;
  $('confirmation').hidden = false;
  $('edit-fields').hidden = true;
  $('edit-name').disabled = true;
  $('edit-remove').hidden = true;
  $('save-edit').textContent = 'Verwijderen';
  $('save-edit').className = 'danger-button';
  $('cancel-edit').focus();
}

$('edit-form').addEventListener('submit', async event => {
  event.preventDefault();
  const { kind, id, name, removing } = editTarget;
  let command;
  if (kind === 'box') command = { type: 'removeBox', boxId: id };
  else if (kind === 'loose') command = {type:removing?'removeLoose':'editLoose', itemId:id, expectedName:name,
    expectedContainer:editTarget.containerId, containerId:Number($('loose-edit-container').value)||null, name:$('edit-name').value.trim()};
  else if (kind === 'goal') command = {type: removing ? 'removeGoal' : 'renameGoal', goalId:id, expectedName:name, name:$('edit-name').value.trim()};
  else {
    const item = kind === 'item';
    command = { type: (removing ? 'remove' : 'rename') + (item ? 'Item' : 'Label'), expectedName: name };
    command[item ? 'itemId' : 'labelId'] = id;
    if (!removing) command.name = $('edit-name').value.trim();
  }
  const result = await change(command);
  if (!result) return;
  $('edit-dialog').close();
  feedback(removing ? 'Verwijderd.' : 'Naam opgeslagen.');
});

$('item-form').addEventListener('submit', async event => {
  event.preventDefault();
  const input = $('item-name');
  const name = input.value.trim();
  if (!name) { input.value = ''; input.reportValidity(); return; }
  const boxId = currentBoxId;
  const result = await change({ type: 'addItem', boxId, name });
  if (!result || currentBoxId !== boxId) return;
  if (input.value.trim() === name) input.value = '';
  feedback('‘' + name + '’ toegevoegd aan doos ' + displayedNumber(boxId) + '.');
  input.focus({ preventScroll: true });
});

$('new-box').addEventListener('click', async () => {
  const result = await change({ type: 'createBox' });
  if (result) openBox(result.id, true);
});
$('toggle-links').addEventListener('click', () => { linksOpen = !linksOpen; renderBox(); });
$('remove-box').addEventListener('click', () => openEdit('box', { id: currentBoxId }));
$('close-box').addEventListener('click', () => $('box-dialog').close());
$('box-dialog').addEventListener('close', () => {
  const card = document.querySelector('[data-box="' + currentBoxId + '"]');
  currentBoxId = null;
  if (!$('edit-dialog').open) (card || $('new-box')).focus({ preventScroll: true });
});
$('edit-remove').addEventListener('click', confirmRemoval);
$('close-edit').addEventListener('click', () => $('edit-dialog').close());
$('cancel-edit').addEventListener('click', () => $('edit-dialog').close());
$('nav-boxes').addEventListener('click', () => navigate(false));
$('nav-labels').addEventListener('click', () => navigate(true));
$('query').addEventListener('input', renderCards);
$('loose-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const input = $('loose-name');
  const name = input.value.trim();
  if (await change({type:'addLoose',name,containerId:Number($('loose-container').value)||null})) {
    if (input.value.trim()===name) input.value='';
    feedback('Los item toegevoegd.');
  }
});
$('box-container').addEventListener('change',async()=>{
  const id = currentBoxId;
  if (!await change({type:'setContainer',boxId:id,containerId:Number($('box-container').value)||null}) && currentBoxId===id) renderBox();
});
$('box-goal').addEventListener('change',async()=>{
  const id = currentBoxId;
  if (!await change({type:'setBoxProperty',boxId:id,field:'goal',value:$('box-goal').value}) && currentBoxId===id) renderBox();
});
$('clear').addEventListener('click', () => {
  $('query').value='';
  for (const values of Object.values(selections)) values.clear();
  renderFilters();
  renderCards();
  $('query').focus();
});
$('retry').addEventListener('click', refresh);
window.addEventListener('focus', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
for (const kind of Object.keys(kinds)) {
  mountGroup(kind, false);
  if (['room','category'].includes(kind)) mountGroup(kind, true);
}
refresh();

$('goal-form').addEventListener('submit',async event => {
  event.preventDefault();
  if (await change({type:'addGoal',name:$('goal-name').value})) $('goal-name').value='';
});

for (const control of document.querySelectorAll('[data-export]')) {
  control.addEventListener('click',async () => {
    control.disabled = true;
    const exportBox = currentBoxId;
    const previous = control.parentElement.querySelector('.saved-pdf');
    if (previous) { URL.revokeObjectURL(previous.href); previous.remove(); }
    try {
      const mode = control.dataset.export;
      const response = await fetch('./api/export',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({mode,boxId:currentBoxId,containerIds:mode === 'containers' ? [...selections.container] : undefined})});
      if (!response.ok) throw new Error();
      const filename = response.headers.get('Content-Disposition').split('"')[1];
      const link = el('a','secondary saved-pdf','Download PDF');
      link.href = URL.createObjectURL(await response.blob());
      link.download = filename;
      if (mode === 'box' && currentBoxId !== exportBox) { URL.revokeObjectURL(link.href); return; }
      control.after(link);
      feedback('Opgeslagen in /share/verhuisinventaris/' + filename);
    } catch { feedback('PDF opslaan mislukt. Controleer het logboek van de app.',true); }
    finally { control.disabled = false; }
  });
}
