// FinTrack — Main Application JS
'use strict';

// ── STATE ─────────────────────────────────────────────────────────────────────
let currentMonth = new Date().toISOString().slice(0,7); // YYYY-MM
let categories   = [];
let editingTxId  = null;
let txType       = 'expense';
let trendChart   = null;
let pieChart     = null;
let debounceTimer = null;

// ── INIT ──────────────────────────────────────────────────────────────────────
(async function init() {
  await loadUser();
  await loadCategories();
  updateMonthLabel();
  await refreshDashboard();
  // set today as default date
  document.getElementById('txDate').value = new Date().toISOString().slice(0,10);
})();

// ── USER ──────────────────────────────────────────────────────────────────────
async function loadUser() {
  try {
    const r = await api('/api/me');
    document.getElementById('userName').textContent = r.username;
    document.getElementById('userAvatar').textContent = r.username[0].toUpperCase();
  } catch(e) { window.location.href = '/login'; }
}

async function doLogout() {
  await fetch('/api/logout', { method:'POST' });
  window.location.href = '/login';
}

// ── NAVIGATION ────────────────────────────────────────────────────────────────
function showPage(page) {
  document.getElementById('dashboardPage').style.display    = 'none';
  document.getElementById('transactionsPage').style.display = 'none';
  document.getElementById('budgetPage').style.display       = 'none';
  ['navDashboard','navTransactions','navBudgets'].forEach(id => document.getElementById(id).classList.remove('active'));

  const titles = { dashboard:'Dashboard', transactions:'Transactions', budgets:'Budgets' };
  document.getElementById('pageTitle').textContent = titles[page] || '';

  if (page === 'dashboard') {
    document.getElementById('dashboardPage').style.display = 'block';
    document.getElementById('navDashboard').classList.add('active');
    refreshDashboard();
  } else if (page === 'transactions') {
    document.getElementById('transactionsPage').style.display = 'block';
    document.getElementById('navTransactions').classList.add('active');
    loadTransactions();
  } else if (page === 'budgets') {
    document.getElementById('budgetPage').style.display = 'block';
    document.getElementById('navBudgets').classList.add('active');
    loadBudgets();
  }
}

// ── MONTH NAV ─────────────────────────────────────────────────────────────────
function changeMonth(dir) {
  const [y,m] = currentMonth.split('-').map(Number);
  const d = new Date(y, m - 1 + dir, 1);
  currentMonth = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  updateMonthLabel();
  const activePage = document.getElementById('transactionsPage').style.display !== 'none' ? 'transactions'
    : document.getElementById('budgetPage').style.display !== 'none' ? 'budgets' : 'dashboard';
  if (activePage === 'dashboard')    refreshDashboard();
  else if (activePage === 'transactions') loadTransactions();
  else                               loadBudgets();
}

function updateMonthLabel() {
  const [y,m] = currentMonth.split('-').map(Number);
  const names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  document.getElementById('monthLabel').textContent = `${names[m-1]} ${y}`;
}

// ── CATEGORIES ────────────────────────────────────────────────────────────────
async function loadCategories() {
  categories = await api('/api/categories');
  const txCat = document.getElementById('txCategory');
  const budCat = document.getElementById('budgetCat');
  const filterCat = document.getElementById('filterCat');
  txCat.innerHTML  = '<option value="">— Select category —</option>';
  budCat.innerHTML = '<option value="">— Select category —</option>';
  filterCat.innerHTML = '<option value="">All Categories</option>';
  categories.forEach(c => {
    const o = `<option value="${c.id}">${c.name} (${c.type})</option>`;
    txCat.innerHTML += o;
    if (c.type === 'expense') budCat.innerHTML += `<option value="${c.id}">${c.name}</option>`;
    filterCat.innerHTML += `<option value="${c.id}">${c.name}</option>`;
  });
}

// ── DASHBOARD ─────────────────────────────────────────────────────────────────
async function refreshDashboard() {
  const [sum, txs] = await Promise.all([
    api(`/api/summary?month=${currentMonth}`),
    api(`/api/transactions?month=${currentMonth}&limit=10`)
  ]);

  // Stats
  document.getElementById('statIncome').textContent  = fmt(sum.income);
  document.getElementById('statExpense').textContent = fmt(sum.expenses);
  const netEl = document.getElementById('statNet');
  netEl.textContent = fmt(sum.net);
  netEl.className = 'stat-value ' + (sum.net >= 0 ? 'net-pos' : 'net-neg');

  // Charts
  renderTrendChart(sum.monthly_trend);
  renderPieChart(sum.by_category);

  // Recent txs
  renderTxList(txs, document.getElementById('recentTxList'), false);
}

function renderTrendChart(trend) {
  // Build last 6 months
  const months = [];
  for (let i=5; i>=0; i--) {
    const d = new Date(); d.setMonth(d.getMonth()-i);
    months.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`);
  }
  const getVal = (m,type) => {
    const row = trend.find(r=>r.month===m && r.type===type);
    return row ? row.total : 0;
  };
  const labels    = months.map(m=>{ const [y,mo]=m.split('-'); const n=['J','F','M','A','M','J','J','A','S','O','N','D']; return n[+mo-1]+' '+y.slice(2); });
  const incData   = months.map(m=>getVal(m,'income'));
  const expData   = months.map(m=>getVal(m,'expense'));
  const ctx = document.getElementById('trendChart').getContext('2d');
  if (trendChart) trendChart.destroy();
  trendChart = new Chart(ctx, {
    type:'bar',
    data:{
      labels,
      datasets:[
        {label:'Income', data:incData, backgroundColor:'rgba(34,197,94,.6)', borderColor:'#22c55e', borderWidth:1, borderRadius:4},
        {label:'Expenses', data:expData, backgroundColor:'rgba(239,68,68,.6)', borderColor:'#ef4444', borderWidth:1, borderRadius:4},
      ]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{legend:{labels:{color:'#6b6880',font:{size:11}}}},
      scales:{
        x:{ticks:{color:'#6b6880',font:{size:10}},grid:{color:'rgba(28,28,46,.8)'}},
        y:{ticks:{color:'#6b6880',font:{size:10},callback:v=>fmtShort(v)},grid:{color:'rgba(28,28,46,.8)'}}
      }
    }
  });
}

function renderPieChart(byCat) {
  const expenses = byCat.filter(c=>c.type==='expense').slice(0,7);
  const ctx = document.getElementById('pieChart').getContext('2d');
  if (pieChart) pieChart.destroy();
  if (!expenses.length) return;
  pieChart = new Chart(ctx, {
    type:'doughnut',
    data:{
      labels: expenses.map(c=>c.name),
      datasets:[{
        data: expenses.map(c=>c.total),
        backgroundColor: expenses.map(c=>c.color+'cc'),
        borderColor: expenses.map(c=>c.color),
        borderWidth:1
      }]
    },
    options:{
      responsive:true, maintainAspectRatio:false,
      plugins:{
        legend:{position:'right',labels:{color:'#6b6880',font:{size:11},boxWidth:12,padding:10}},
        tooltip:{callbacks:{label:ctx=>`₦${ctx.raw.toLocaleString()}`}}
      },
      cutout:'65%'
    }
  });
}

// ── TRANSACTIONS ──────────────────────────────────────────────────────────────
async function loadTransactions() {
  const q   = document.getElementById('searchInput')?.value || '';
  const tf  = document.getElementById('filterType')?.value || '';
  const cf  = document.getElementById('filterCat')?.value || '';
  const url = `/api/transactions?month=${currentMonth}&q=${encodeURIComponent(q)}&type=${tf}&category=${cf}&limit=200`;
  const txs = await api(url);
  renderTxList(txs, document.getElementById('allTxList'), true);
}

function debounceLoad() {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(loadTransactions, 300);
}

function renderTxList(txs, container, showActions) {
  if (!txs.length) {
    container.innerHTML = `<div class="empty-state"><div class="empty-icon">🗒️</div><div>No transactions found</div></div>`;
    return;
  }
  container.innerHTML = `
    <table class="tx-table">
      <thead><tr>
        <th>Date</th><th>Title</th><th>Category</th><th>Type</th><th>Amount</th>
        ${showActions?'<th></th>':''}
      </tr></thead>
      <tbody>
        ${txs.map(tx=>`
          <tr>
            <td style="color:var(--muted);font-size:13px;">${tx.date}</td>
            <td><div style="font-weight:500;">${esc(tx.title)}</div>${tx.notes?`<div style="font-size:12px;color:var(--muted);">${esc(tx.notes)}</div>`:''}</td>
            <td>
              ${tx.category_name?`<span class="cat-badge" style="background:${tx.category_color}22;">
                <span class="cat-dot" style="background:${tx.category_color};"></span>${esc(tx.category_name)}
              </span>`:'<span style="color:var(--muted);font-size:12px;">Uncategorized</span>'}
            </td>
            <td><span style="font-size:12px;color:${tx.type==='income'?'var(--green)':'var(--red)'};">${tx.type==='income'?'↑ Income':'↓ Expense'}</span></td>
            <td class="${tx.type==='income'?'amount-inc':'amount-exp'}">${tx.type==='income'?'+':'-'}${fmt(tx.amount)}</td>
            ${showActions?`<td><div class="tx-actions">
              <button class="icon-btn" onclick="editTx(${tx.id})" title="Edit">✏️</button>
              <button class="icon-btn" onclick="deleteTx(${tx.id})" title="Delete">🗑️</button>
            </div></td>`:''}
          </tr>`).join('')}
      </tbody>
    </table>`;
}

// ── TRANSACTION CRUD ──────────────────────────────────────────────────────────
function openModal(tx=null) {
  editingTxId = tx ? tx.id : null;
  document.getElementById('modalTitle').textContent = tx ? 'Edit Transaction' : 'Add Transaction';
  setType(tx ? tx.type : 'expense');
  document.getElementById('txTitle').value    = tx ? tx.title : '';
  document.getElementById('txAmount').value   = tx ? tx.amount : '';
  document.getElementById('txDate').value     = tx ? tx.date : new Date().toISOString().slice(0,10);
  document.getElementById('txNotes').value    = tx ? (tx.notes||'') : '';
  document.getElementById('txCategory').value = tx ? (tx.category_id||'') : '';
  document.getElementById('txModal').classList.add('open');
}

function closeModal() { document.getElementById('txModal').classList.remove('open'); }

function setType(t) {
  txType = t;
  document.getElementById('typeExp').classList.toggle('active', t==='expense');
  document.getElementById('typeInc').classList.toggle('active', t==='income');
  // Filter categories
  const sel = document.getElementById('txCategory');
  Array.from(sel.options).forEach(o=>{
    if (!o.value) return;
    const cat = categories.find(c=>c.id==o.value);
    o.style.display = cat && cat.type===t ? '' : 'none';
  });
  // Reset if wrong type selected
  const cur = categories.find(c=>c.id==sel.value);
  if (cur && cur.type!==t) sel.value='';
}

async function saveTransaction() {
  const title  = document.getElementById('txTitle').value.trim();
  const amount = parseFloat(document.getElementById('txAmount').value);
  const date   = document.getElementById('txDate').value;
  const cat    = document.getElementById('txCategory').value;
  const notes  = document.getElementById('txNotes').value.trim();
  if (!title || !amount || !date) { toast('Please fill in required fields','err'); return; }
  const body = { title, amount, type:txType, date, notes, category_id: cat||null };
  try {
    if (editingTxId) {
      await api(`/api/transactions/${editingTxId}`, 'PUT', body);
      toast('Transaction updated ✓');
    } else {
      await api('/api/transactions', 'POST', body);
      toast('Transaction added ✓');
    }
    closeModal();
    refreshDashboard();
    if (document.getElementById('transactionsPage').style.display !== 'none') loadTransactions();
  } catch(e) { toast('Failed to save','err'); }
}

async function editTx(id) {
  const txs = await api(`/api/transactions?limit=1&offset=0`);
  // Fetch the specific transaction by filtering
  const all = await api(`/api/transactions?limit=200`);
  const tx  = all.find(t=>t.id===id);
  if (tx) openModal(tx);
}

async function deleteTx(id) {
  if (!confirm('Delete this transaction?')) return;
  await api(`/api/transactions/${id}`, 'DELETE');
  toast('Deleted');
  loadTransactions();
  refreshDashboard();
}

// ── BUDGETS ───────────────────────────────────────────────────────────────────
async function loadBudgets() {
  const budgets = await api(`/api/budgets?month=${currentMonth}`);
  const grid = document.getElementById('budgetGrid');
  if (!budgets.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-icon">🎯</div><div>No budgets set for this month.<br>Click "Set Budget" to get started.</div></div>`;
    return;
  }
  grid.innerHTML = budgets.map(b=>{
    const pct = b.amount > 0 ? Math.min(100, (b.spent/b.amount)*100) : 0;
    const color = pct>=90?'#ef4444':pct>=70?'#f59e0b':b.color||'#22c55e';
    return `<div class="budget-card">
      <div class="budget-head">
        <div class="budget-name">${esc(b.category_name)}</div>
        <div class="budget-pct">${pct.toFixed(0)}%</div>
      </div>
      <div class="budget-bar-bg">
        <div class="budget-bar" style="width:${pct}%;background:${color};"></div>
      </div>
      <div class="budget-amounts">
        <span class="budget-spent">${fmt(b.spent)} spent</span>
        <span>of ${fmt(b.amount)}</span>
      </div>
    </div>`;
  }).join('');
}

function openBudgetModal() { document.getElementById('budgetModal').classList.add('open'); }
function closeBudgetModal() { document.getElementById('budgetModal').classList.remove('open'); }

async function saveBudget() {
  const category_id = document.getElementById('budgetCat').value;
  const amount      = parseFloat(document.getElementById('budgetAmount').value);
  if (!category_id || !amount) { toast('Fill in all fields','err'); return; }
  await api('/api/budgets','POST',{ category_id, amount, month:currentMonth });
  toast('Budget saved ✓');
  closeBudgetModal();
  loadBudgets();
}

// ── HELPERS ───────────────────────────────────────────────────────────────────
async function api(url, method='GET', body=null) {
  const opts = { method, headers:{'Content-Type':'application/json'} };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(url, opts);
  if (!r.ok) { const e=await r.json(); throw new Error(e.error||'API error'); }
  return r.json();
}

function fmt(n) { return '₦' + (n||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function fmtShort(n) { if(n>=1e6) return '₦'+(n/1e6).toFixed(1)+'M'; if(n>=1e3) return '₦'+(n/1e3).toFixed(0)+'K'; return '₦'+n; }
function esc(s) { const d=document.createElement('div'); d.textContent=s||''; return d.innerHTML; }

let toastTimer;
function toast(msg, type='ok') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>t.remove(), 3000);
}

// Close modals on overlay click
document.getElementById('txModal').addEventListener('click', e=>{ if(e.target===e.currentTarget) closeModal(); });
document.getElementById('budgetModal').addEventListener('click', e=>{ if(e.target===e.currentTarget) closeBudgetModal(); });
