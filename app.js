const $ = id => document.getElementById(id);
const result = $('result');
const notice = text => $('status').textContent = text;
function add(tag, text, parent = result) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
const urls = [];
function save(name, data, parent = result) {
  const link = add('a', 'Save ' + name, parent);
  link.download = name;
  link.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], {
    type: 'application/octet-stream'
  }));
  urls.push(link.href);
}
function reset() {
  urls.splice(0).forEach(url => URL.revokeObjectURL(url));
  result.replaceChildren();
  notice('');
}
function files(id) {
  const list = Array.from($(id).files);
  if (!list.length) throw Error('Choose ' + $(id).parentElement.firstChild.textContent.trim().toLowerCase() + ' first.');
  return list;
}
function rows(title, items) {
  if (title) add('h2', title);
  if (!items.length) return;
  const search = add('input', '');
  search.type = 'search';
  search.placeholder = 'Filter results';
  search.setAttribute('aria-label', 'Filter results');
  const list = add('div', '');
  list.id = 'list';
  function draw() {
    const q = search.value.toLowerCase();
    list.replaceChildren();
    const matches = items.filter(([label, info]) => !q || (label + ' ' + info).toLowerCase().includes(q));
    add('p', 'Matches · ' + matches.length.toLocaleString(), list);
    let shown = 0;
    const more = add('button', 'Show more', list);
    function page() {
      for (const [label, info, content] of matches.slice(shown, shown + 80)) {
        const row = add(content != null ? 'details' : 'article', '', list);
        add(content != null ? 'summary' : 'strong', label, row);
        if (info) add('p', info, row);
        if (content != null) row.ontoggle = () => {
          if (row.open && !row.querySelector('pre')) add('pre', typeof content === 'function' ? content() : content, row);
        };
      }
      shown += 80;
      list.append(more);
      more.hidden = shown >= matches.length;
    }
    more.onclick = page;
    page();
  }
  search.oninput = draw;
  draw();
}
async function post(data) {
  const response = await fetch('run', {
    method: 'POST',
    headers: {
      'X-Local-Tool': '1'
    },
    body: data
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error);
  return value;
}
const form = $('form');
form.oninput = reset;
form.onsubmit = async event => {
  event.preventDefault();
  reset();
  const controls = [...form.elements];
  controls.forEach(el => el.disabled = true);
  notice('Working…');
  try {
    await run();
    notice('Done');
  } catch (e) {
    notice(e.message || 'Could not read that file. Try opening it again.');
  } finally {
    controls.forEach(el => el.disabled = false);
  }
};
async function run() {
  const file = files('place')[0];
  const data = await post(file);
  const scripts = data.objects.filter(o => o.scriptHash);
  add('h2', data.objects.length.toLocaleString() + ' objects · ' + scripts.length + ' scripts');
  add('p', 'Expand a row to see properties and script text.' + (data.columns.length ? ' Property columns stored as hashes in the JSON: ' + data.columns.length : ''));
  const bar = add('div', '');
  bar.className = 'actions';
  save('place.json', data, bar);
  save('scripts.json', scripts.map(({
    path,
    source
  }) => ({
    path,
    source
  })), bar);
  const filter = add('button', 'Scripts only', bar);
  const block = add('div', '');
  function show(list) {
    while (block.nextSibling) block.nextSibling.remove();
    rows('', list.map(o => [o.path, o.class, () => JSON.stringify(o.properties, null, 2) + (o.source != null ? '\n\n' + o.source : '')]));
  }
  let only = false;
  filter.onclick = () => {
    only = !only;
    filter.textContent = only ? 'All objects' : 'Scripts only';
    show(only ? scripts : data.objects);
  };
  show(data.objects);
}

$('quit').onclick = async () => {
  if ($('run').disabled) return notice('Wait for the current job to finish.');
  try {
    const response = await fetch('quit',{method:'POST',headers:{'X-Local-Tool':'1'}});
    if (!response.ok) return notice('Please try again in a moment.');
    reset();
    document.querySelector('main').textContent = 'Closed. You can close this tab now.';
  } catch {
    notice('Check the app window. If it is still open, press Ctrl+C there.');
  }
};
