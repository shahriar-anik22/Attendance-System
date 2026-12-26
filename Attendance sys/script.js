const KEY = 'attendance-v1';
const STATUS = ['Present', 'Absent', 'Late', 'Excused'];
// Demo accounts only. A real system must check hashed passwords on a server.
const USERS = {
  admin: { pass: 'admin123', role: 'admin' },
  teacher: { pass: 'teacher123', role: 'teacher' },
  student: { pass: 'student123', role: 'student', roll: '101' }
};
const seed = {
  groups: ['CSE Batch A', 'CSE Batch B'],
  sessions: ['Database', 'Web Development'],
  members: [
    { id: 1, roll: '101', name: 'Rahim Uddin', group: 'CSE Batch A', contact: '' },
    { id: 2, roll: '102', name: 'Karima Akter', group: 'CSE Batch A', contact: '' },
    { id: 3, roll: '201', name: 'Sakib Hasan', group: 'CSE Batch B', contact: '' }
  ],
  records: [], log: [], threshold: 75, lateWeight: 1
};
let db = seed, user = null;
try { db = JSON.parse(localStorage.getItem(KEY)) || seed; } catch (e) {}

const $ = s => document.querySelector(s);
const esc = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const today = () => new Date().toLocaleDateString('en-CA'); // local date, not UTC
const options = (list, selected) => list.map(x => `<option ${x === selected ? 'selected' : ''}>${esc(x)}</option>`).join('');
const table = (heads, rows) => `<div class="scroll"><table><tr>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('') || `<tr><td colspan="${heads.length}">No records yet.</td></tr>`}</table></div>`;
function toast(msg) { $('#toast').textContent = msg; setTimeout(() => $('#toast').textContent = '', 2500); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('Could not save in this browser'); } }
const visibleMembers = () => user.role === 'student' ? db.members.filter(m => m.roll === user.roll) : db.members;

// (Present + Excused + Late × weight) ÷ total
function rate(records) {
  if (!records.length) return null;
  const score = records.reduce((n, r) => n + (r.status === 'Late' ? db.lateWeight : r.status === 'Absent' ? 0 : 1), 0);
  return Math.round(score / records.length * 1000) / 10;
}
const percent = p => p === null ? '—' : p + '%';

const pages = {
  Dashboard() {
    const members = visibleMembers(), ids = members.map(m => m.id);
    const mine = db.records.filter(r => ids.includes(r.memberId));
    const now = mine.filter(r => r.date === today());
    const low = members.map(m => [m, rate(mine.filter(r => r.memberId === m.id))]).filter(([, p]) => p !== null && p < db.threshold);
    $('#view').innerHTML = `<h2>Dashboard</h2><div class="stats">
      <div>Members<b>${members.length}</b></div><div>Today's rate<b>${percent(rate(now))}</b></div>
      <div>Absent today<b>${now.filter(r => r.status === 'Absent').length}</b></div></div>
      <h3>Below ${db.threshold}%</h3>
      ${table(['ID', 'Name', 'Rate'], low.map(([m, p]) => `<tr><td>${esc(m.roll)}</td><td>${esc(m.name)}</td><td class="low">${p}%</td></tr>`))}
      ${user.role === 'student' ? '' : `<h3>Latest updates</h3><ul>${db.log.slice(-5).reverse().map(l => `<li>${esc(l)}</li>`).join('') || '<li>No updates yet.</li>'}</ul>`}`;
  },

  Attendance() {
    $('#view').innerHTML = `<h2>Take attendance</h2><div class="row">
      <label>Date <input type="date" id="date" value="${today()}" max="${today()}"></label>
      <label>Batch <select id="group">${options(db.groups)}</select></label>
      <label>Session <select id="session">${options(db.sessions)}</select></label></div><form id="sheet"></form>`;
    const draw = () => {
      const date = $('#date').value, session = $('#session').value;
      const list = db.members.filter(m => m.group === $('#group').value);
      $('#sheet').innerHTML = table(['ID', 'Name', 'Status'], list.map(m => {
        const old = db.records.find(r => r.memberId === m.id && r.date === date && r.session === session);
        return `<tr><td>${esc(m.roll)}</td><td>${esc(m.name)}</td><td class="marks">${STATUS.map(s => `<label class="${s}"><input type="radio" name="m${m.id}" value="${s}" ${(old?.status || 'Present') === s ? 'checked' : ''}> ${s}</label>`).join('')}</td></tr>`;
      })) + (list.length ? '<p><button>Save attendance</button></p>' : '');
      $('#sheet').onsubmit = e => {
        e.preventDefault();
        if (!date || date > today()) return toast('Choose today or an earlier date');
        list.forEach(m => {
          const status = e.target.elements['m' + m.id].value;
          const old = db.records.find(r => r.memberId === m.id && r.date === date && r.session === session);
          if (old && old.status !== status) db.log.push(`${user.name} changed ${m.name} (${date}, ${session}): ${old.status} to ${status}, ${new Date().toLocaleString()}`);
          if (old) old.status = status; // one record per member + session + date
          else db.records.push({ memberId: m.id, session, date, status });
        });
        db.log.push(`${user.name} saved ${session} attendance for ${date}`);
        save(); toast('Attendance saved');
      };
    };
    ['#date', '#group', '#session'].forEach(s => $(s).onchange = draw);
    draw();
  },

  Members() {
    $('#view').innerHTML = `<h2>Members</h2><form class="row" id="add">
      <label>ID <input name="roll" required></label><label>Name <input name="name" required></label>
      <label>Batch <select name="group">${options(db.groups)}</select></label>
      <label>Contact <input name="contact"></label><button>Save member</button></form>
      <p>To edit a member, enter the same ID again.</p>
      ${table(['ID', 'Name', 'Batch', 'Contact', ''], db.members.map(m => `<tr><td>${esc(m.roll)}</td><td>${esc(m.name)}</td><td>${esc(m.group)}</td><td>${esc(m.contact)}</td><td><button data-del="${m.id}">Delete</button></td></tr>`))}`;
    $('#add').onsubmit = e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(e.target));
      data.roll = data.roll.trim();
      const old = db.members.find(m => m.roll === data.roll);
      if (old) Object.assign(old, data); else db.members.push({ id: Date.now(), ...data });
      save(); show('Members'); toast('Member saved');
    };
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      if (!confirm('Delete this member and their attendance records?')) return;
      const id = Number(b.dataset.del);
      db.members = db.members.filter(m => m.id !== id);
      db.records = db.records.filter(r => r.memberId !== id);
      save(); show('Members');
    });
  },

  Reports() {
    $('#view').innerHTML = `<h2>Reports</h2><div class="row">
      <label>From <input type="date" id="from"></label><label>To <input type="date" id="to"></label>
      <label>Batch <select id="fg"><option value="">All</option>${options(db.groups)}</select></label>
      <label>Status <select id="fs"><option value="">All</option>${options(STATUS)}</select></label>
      <label>ID or name <input id="fq"></label>
      <button id="csv">Download CSV</button><button id="print">Print / PDF</button></div><div id="out"></div>`;
    let rows = [];
    const draw = () => {
      const from = $('#from').value, to = $('#to').value, q = $('#fq').value.toLowerCase(), st = $('#fs').value;
      const members = visibleMembers().filter(m => (!$('#fg').value || m.group === $('#fg').value) && (m.roll + ' ' + m.name).toLowerCase().includes(q));
      rows = []; const summary = [];
      members.forEach(m => {
        const all = db.records.filter(r => r.memberId === m.id && (!from || r.date >= from) && (!to || r.date <= to));
        const p = rate(all);
        summary.push(`<tr><td>${esc(m.roll)}</td><td>${esc(m.name)}</td><td>${all.length}</td><td class="${p !== null && p < db.threshold ? 'low' : ''}">${percent(p)}</td></tr>`);
        all.filter(r => !st || r.status === st).forEach(r => rows.push([r.date, m.roll, m.name, m.group, r.session, r.status]));
      });
      rows.sort((a, b) => b[0].localeCompare(a[0]));
      $('#out').innerHTML = '<h3>Summary</h3>' + table(['ID', 'Name', 'Classes', 'Rate'], summary) +
        '<h3>Records</h3>' + table(['Date', 'ID', 'Name', 'Batch', 'Session', 'Status'], rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`));
    };
    ['#from', '#to', '#fg', '#fs', '#fq'].forEach(s => $(s).oninput = draw);
    $('#print').onclick = () => print();
    $('#csv').onclick = () => {
      const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
      const csv = [['Date', 'ID', 'Name', 'Batch', 'Session', 'Status'], ...rows].map(r => r.map(cell).join(',')).join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
      a.download = 'attendance.csv'; a.click();
    };
    draw();
  },

  Settings() {
    $('#view').innerHTML = `<h2>Settings</h2><form class="row" id="set">
      <label>Minimum attendance % <input type="number" name="threshold" min="0" max="100" value="${db.threshold}" required></label>
      <label>Late counts as <select name="late">${[['1', 'Full'], ['0.5', 'Half'], ['0', 'None']].map(([v, t]) => `<option value="${v}" ${Number(v) === db.lateWeight ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label>New batch <input name="group"></label><label>New session <input name="session"></label>
      <button>Save settings</button></form>`;
    $('#set').onsubmit = e => {
      e.preventDefault();
      const f = e.target.elements;
      db.threshold = Number(f.threshold.value); db.lateWeight = Number(f.late.value);
      for (const [key, list] of [['group', db.groups], ['session', db.sessions]]) {
        const v = f[key].value.trim();
        if (v && !list.includes(v)) list.push(v);
      }
      save(); show('Settings'); toast('Settings saved');
    };
  }
};

const ACCESS = { admin: Object.keys(pages), teacher: ['Dashboard', 'Attendance', 'Reports'], student: ['Dashboard', 'Reports'] };
function show(name) {
  $('#nav').innerHTML = ACCESS[user.role].map(p => `<button class="${p === name ? 'active' : ''}">${p}</button>`).join('');
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => show(b.textContent));
  pages[name]();
}
$('#login').onsubmit = e => {
  e.preventDefault();
  const name = $('#user').value.trim(), account = USERS[name];
  if (!account || account.pass !== $('#pass').value) return $('#loginError').textContent = 'Wrong username or password.';
  user = { name, ...account };
  e.target.reset(); $('#loginError').textContent = '';
  $('#login').hidden = true; $('#app').hidden = false;
  show('Dashboard');
};
$('#logout').onclick = () => location.reload();
