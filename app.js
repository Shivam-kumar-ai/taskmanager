(function(){
  const API = '/api';
  const PRIO_COLOR = {high:'var(--high)', medium:'var(--med)', low:'var(--low)'};
  const PRIO_RANK = {high:0, medium:1, low:2};

  let tasks = [];
  let projects = [];
  let currentView = 'today';
  let currentProjectFilter = null;
  let editingId = null;

  const $ = id => document.getElementById(id);
  const todayStr = () => new Date().toISOString().slice(0,10);

  async function api(path, opts={}){
    const res = await fetch(API + path, {
      headers: {'Content-Type':'application/json'},
      ...opts
    });
    setConn(true);
    if(!res.ok){
      const err = await res.json().catch(()=>({error:'Request failed'}));
      throw new Error(err.error || 'Request failed');
    }
    if(res.status === 204) return null;
    return res.json();
  }

  function setConn(ok){
    $('connDot').classList.toggle('off', !ok);
    $('connText').textContent = ok ? 'API connected' : 'API offline';
  }

  function showToast(msg){
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    setTimeout(()=>t.classList.remove('show'), 2500);
  }

  async function loadState(){
    try{
      [tasks, projects] = await Promise.all([
        api('/tasks'),
        api('/projects')
      ]);
    }catch(e){
      setConn(false);
      showToast('Could not reach the server — is it running?');
      tasks = []; projects = [];
    }
  }

  function projectById(id){ return projects.find(p=>p.id===id); }

  function renderProjectSelects(){
    const opts = projects.map(p=>`<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
    $('quickProject').innerHTML = opts;
    $('editProject').innerHTML = opts;
  }

  function renderProjectNav(){
    const container = $('projectList');
    container.innerHTML = '';
    projects.forEach(p=>{
      const count = tasks.filter(t=>t.projectId===p.id && !t.done).length;
      const btn = document.createElement('button');
      btn.className = 'nav-item' + (currentView==='project' && currentProjectFilter===p.id ? ' active' : '');
      btn.innerHTML = `<span class="project-row"><span class="dot" style="background:${p.color}"></span>${escapeHtml(p.name)}</span><span class="count">${count}</span>`;
      btn.onclick = ()=>{ currentView='project'; currentProjectFilter=p.id; setActiveNav(); render(); };
      container.appendChild(btn);
    });
  }

  function setActiveNav(){
    document.querySelectorAll('.nav-section .nav-item').forEach(el=>el.classList.remove('active'));
    if(currentView!=='project'){
      const el = document.querySelector(`.nav-item[data-view="${currentView}"]`);
      if(el) el.classList.add('active');
    }
    renderProjectNav();
  }

  function escapeHtml(s){
    const d = document.createElement('div');
    d.textContent = s;
    return d.innerHTML;
  }

  function dateBadge(dueStr){
    if(!dueStr) return null;
    const today = todayStr();
    const cls = dueStr < today ? 'due-over' : (dueStr === today ? 'due-today' : '');
    const label = dueStr < today ? 'Overdue · ' + fmtDate(dueStr) : (dueStr === today ? 'Today' : fmtDate(dueStr));
    return `<span class="badge ${cls}">📅 ${label}</span>`;
  }

  function fmtDate(s){
    const d = new Date(s + 'T00:00:00');
    return d.toLocaleDateString(undefined, {month:'short', day:'numeric'});
  }

  function matchesSearch(t, q){
    if(!q) return true;
    q = q.toLowerCase();
    return t.title.toLowerCase().includes(q) || (t.desc||'').toLowerCase().includes(q);
  }

  function getFilteredTasks(){
    const q = $('searchInput').value.trim();
    const today = todayStr();
    let list = tasks.filter(t=>matchesSearch(t,q));

    if(currentView==='today'){
      list = list.filter(t=> !t.done && (t.due===today || (t.due && t.due<today)));
    } else if(currentView==='upcoming'){
      list = list.filter(t=> !t.done && t.due && t.due>today);
    } else if(currentView==='all'){
      list = list.filter(t=> !t.done);
    } else if(currentView==='done'){
      list = list.filter(t=> t.done);
    } else if(currentView==='project'){
      list = list.filter(t=> t.projectId===currentProjectFilter && !t.done);
    }

    const sortMode = $('sortSelect').value;
    list.sort((a,b)=>{
      if(sortMode==='priority') return PRIO_RANK[a.priority]-PRIO_RANK[b.priority];
      if(sortMode==='created') return b.createdAt - a.createdAt;
      const ad = a.due || '9999-99-99', bd = b.due || '9999-99-99';
      return ad.localeCompare(bd);
    });
    return list;
  }

  function updateCounts(){
    const today = todayStr();
    $('cnt-today').textContent = tasks.filter(t=>!t.done && (t.due===today || (t.due && t.due<today))).length;
    $('cnt-upcoming').textContent = tasks.filter(t=>!t.done && t.due && t.due>today).length;
    $('cnt-all').textContent = tasks.filter(t=>!t.done).length;
    $('cnt-done').textContent = tasks.filter(t=>t.done).length;

    const doneToday = tasks.filter(t=>t.done && t.completedAt===today).length;
    const digitsStr = String(doneToday).padStart(2,'0');
    $('counterDigits').innerHTML = digitsStr.split('').map(d=>`<div class="digit">${d}</div>`).join('');
    $('counterCaption').textContent = doneToday + ' task' + (doneToday===1?'':'s') + ' stamped done';
  }

  function render(){
    setActiveNav();
    updateCounts();
    const container = $('taskContainer');
    container.innerHTML = '';
    const list = getFilteredTasks();

    if(list.length===0){
      container.innerHTML = `<div class="empty">
        <div class="glyph">🗒️</div>
        <div class="line1">Nothing here</div>
        <div>Add a task above to get started.</div>
      </div>`;
      return;
    }

    if(currentView==='today'){
      const today = todayStr();
      const overdue = list.filter(t=>t.due<today);
      const dueToday = list.filter(t=>t.due===today);
      if(overdue.length) renderSection('Overdue', overdue, container, true);
      if(dueToday.length) renderSection('Today', dueToday, container, false);
    } else {
      list.forEach(t=>container.appendChild(taskEl(t)));
    }
  }

  function renderSection(title, items, container, overdueStyle){
    const h = document.createElement('div');
    h.className = 'section-title' + (overdueStyle ? ' overdue' : '');
    h.textContent = title;
    container.appendChild(h);
    items.forEach(t=>container.appendChild(taskEl(t)));
  }

  function taskEl(t){
    const proj = projectById(t.projectId);
    const el = document.createElement('div');
    el.className = 'task' + (t.done ? ' done' : '');
    el.innerHTML = `
      <button class="stamp ${t.done?'checked':''}" aria-label="Toggle complete">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
      </button>
      <div class="task-body">
        <div class="task-title">${escapeHtml(t.title)}</div>
        ${t.desc ? `<div class="task-desc">${escapeHtml(t.desc)}</div>` : ''}
        <div class="task-meta">
          <span class="badge"><span class="prio-dot" style="background:${PRIO_COLOR[t.priority]}"></span>${t.priority}</span>
          ${proj ? `<span class="badge"><span class="dot" style="background:${proj.color}"></span>${escapeHtml(proj.name)}</span>` : ''}
          ${dateBadge(t.due) || ''}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn edit" aria-label="Edit">✏️</button>
        <button class="icon-btn del" aria-label="Delete">🗑️</button>
      </div>
    `;
    el.querySelector('.stamp').onclick = ()=>toggleDone(t);
    el.querySelector('.edit').onclick = ()=>openEdit(t.id);
    el.querySelector('.del').onclick = ()=>deleteTask(t.id);
    return el;
  }

  async function toggleDone(t){
    const done = !t.done;
    try{
      const updated = await api(`/tasks/${t.id}`, {
        method:'PUT',
        body: JSON.stringify({...t, done, completedAt: done ? todayStr() : null})
      });
      tasks = tasks.map(x=>x.id===t.id ? updated : x);
      render();
    }catch(e){ showToast(e.message); }
  }

  async function deleteTask(id){
    try{
      await api(`/tasks/${id}`, {method:'DELETE'});
      tasks = tasks.filter(t=>t.id!==id);
      render();
    }catch(e){ showToast(e.message); }
  }

  function openEdit(id){
    const t = tasks.find(x=>x.id===id);
    if(!t) return;
    editingId = id;
    $('editTitle').value = t.title;
    $('editDesc').value = t.desc || '';
    $('editProject').value = t.projectId;
    $('editPriority').value = t.priority;
    $('editDue').value = t.due || '';
    $('editOverlay').classList.add('open');
    $('editTitle').focus();
  }

  function closeEdit(){
    $('editOverlay').classList.remove('open');
    editingId = null;
  }

  async function saveEditedTask(){
    const t = tasks.find(x=>x.id===editingId);
    if(!t) return;
    const title = $('editTitle').value.trim();
    if(!title) return;
    const payload = {
      ...t,
      title,
      desc: $('editDesc').value.trim(),
      projectId: $('editProject').value,
      priority: $('editPriority').value,
      due: $('editDue').value || null
    };
    try{
      const updated = await api(`/tasks/${t.id}`, {method:'PUT', body: JSON.stringify(payload)});
      tasks = tasks.map(x=>x.id===t.id ? updated : x);
      closeEdit();
      render();
    }catch(e){ showToast(e.message); }
  }

  async function quickAdd(){
    const title = $('quickTitle').value.trim();
    if(!title) return;
    const payload = {
      title,
      projectId: $('quickProject').value,
      priority: $('quickPriority').value,
      due: $('quickDue').value || null
    };
    try{
      const created = await api('/tasks', {method:'POST', body: JSON.stringify(payload)});
      tasks.unshift(created);
      $('quickTitle').value = '';
      $('quickDue').value = '';
      render();
    }catch(e){ showToast(e.message); }
  }

  async function addProject(){
    const input = $('newProjectInput');
    const name = input.value.trim();
    if(!name) return;
    try{
      const created = await api('/projects', {method:'POST', body: JSON.stringify({name})});
      projects.push(created);
      input.value = '';
      renderProjectSelects();
      renderProjectNav();
    }catch(e){ showToast(e.message); }
  }

  function toggleTheme(){
    const body = document.body;
    const isDark = body.getAttribute('data-theme') === 'dark';
    body.setAttribute('data-theme', isDark ? 'light' : 'dark');
    $('themeToggle').textContent = isDark ? '☀️ Light' : '🌙 Dark';
  }

  document.querySelectorAll('.nav-item[data-view]').forEach(btn=>{
    btn.onclick = ()=>{ currentView = btn.dataset.view; currentProjectFilter=null; setActiveNav(); render(); };
  });
  $('addProjectBtn').onclick = addProject;
  $('newProjectInput').addEventListener('keydown', e=>{ if(e.key==='Enter') addProject(); });
  $('quickAddBtn').onclick = quickAdd;
  $('quickTitle').addEventListener('keydown', e=>{ if(e.key==='Enter') quickAdd(); });
  $('searchInput').addEventListener('input', render);
  $('sortSelect').addEventListener('change', render);
  $('cancelEdit').onclick = closeEdit;
  $('saveEdit').onclick = saveEditedTask;
  $('editOverlay').addEventListener('click', e=>{ if(e.target.id==='editOverlay') closeEdit(); });
  $('themeToggle').onclick = toggleTheme;

  async function init(){
    await loadState();
    renderProjectSelects();
    render();
  }
  init();
})();
