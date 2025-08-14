// MoCuti Lite — client-only demo
(function(){
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  const fmtID = n => new Intl.NumberFormat('id-ID').format(n);
  const fmtMoney = n => new Intl.NumberFormat('id-ID', {style:'currency', currency:'IDR', maximumFractionDigits:0}).format(+n||0);
  const toNum = v => Number(String(v || '').replace(/[^0-9.-]/g,'')) || 0;
  const dateISO = d => new Date(d).toISOString().slice(0,10);

  // ---- State ----
  const LS_REQ = 'mocuti_requests_v1';
  const LS_SET = 'mocuti_settings_v1';
  let requests = loadJSON(LS_REQ, []);
  let settings = loadJSON(LS_SET, { holidays:[], types:['Tahunan','Sakit','Melahirkan','Menikah','Lainnya'] });

  // Who am I
  const who = { name: '', role: 'employee' };
  $('#inpName').addEventListener('input', e => who.name = e.target.value.trim());
  $('#selRole').addEventListener('change', e => { who.role = e.target.value; renderTable(); });
  try{
    const whoSaved = JSON.parse(localStorage.getItem('mocuti_who')||'{}');
    Object.assign(who, whoSaved);
  }catch{}
  $('#inpName').value = who.name || '';
  $('#selRole').value = who.role || 'employee';
  window.addEventListener('beforeunload', ()=>localStorage.setItem('mocuti_who', JSON.stringify(who)));

  // ---- Tabs ----
  $$('.tab').forEach(btn => btn.addEventListener('click', () => {
    $$('.tab').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.panel').forEach(p => p.classList.remove('active'));
    $('#tab-'+btn.dataset.tab).classList.add('active');
    if(btn.dataset.tab==='calendar') renderCalendar();
  }));

  // ---- Admin settings bind ----
  const holidaysTA = $('#admHolidays');
  const typesTA = $('#admTypes');
  holidaysTA.value = (settings.holidays||[]).join(',');
  typesTA.value = (settings.types||[]).join('\n');

  $('#btnSaveAdmin').addEventListener('click', () => {
    const hols = (holidaysTA.value || '').split(',').map(s => s.trim()).filter(Boolean);
    const types = (typesTA.value || '').split('\n').map(s => s.trim()).filter(Boolean);
    settings.holidays = hols;
    settings.types = types;
    saveJSON(LS_SET, settings);
    const sel = $('#rqType'); sel.innerHTML = types.map(t=>`<option>${t}</option>`).join('');
    alert('Setelan disimpan.');
  });
  $('#btnWipe').addEventListener('click', () => {
    if(confirm('Hapus semua data lokal (pengajuan & setelan)?')){
      requests = []; settings = { holidays:[], types:['Tahunan','Sakit','Melahirkan','Menikah','Lainnya'] };
      saveJSON(LS_REQ, requests); saveJSON(LS_SET, settings);
      location.reload();
    }
  });

  // ---- Form bind ----
  const form = $('#formRequest');
  const start = $('#rqStart'), end = $('#rqEnd');
  const daysOut = $('#rqDays');
  [start, end].forEach(el => el.addEventListener('change', () => {
    daysOut.textContent = businessDays(start.value, end.value, new Set(settings.holidays||[]));
  }));

  const selType = $('#rqType'); selType.innerHTML = (settings.types||['Tahunan','Sakit','Melahirkan','Menikah','Lainnya']).map(t=>`<option>${t}</option>`).join('');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = {
      id: genId(),
      name: $('#rqName').value.trim(),
      nip: $('#rqNip').value.trim(),
      dept: $('#rqDept').value.trim(),
      type: $('#rqType').value,
      start: $('#rqStart').value,
      end: $('#rqEnd').value,
      contact: $('#rqContact').value.trim(),
      note: $('#rqNote').value.trim(),
      days: businessDays($('#rqStart').value, $('#rqEnd').value, new Set(settings.holidays||[])),
      status: 'Pending',
      createdAt: new Date().toISOString(),
      createdBy: who.name || 'Pengguna'
    };
    if(!r.name || !r.start || !r.end){ alert('Nama dan tanggal wajib diisi.'); return; }
    requests.push(r);
    saveJSON(LS_REQ, requests);
    form.reset(); daysOut.textContent = '0';
    renderTable();
  });

  // ---- Table + filters ----
  const tbody = $('#tbl tbody');
  const fltStatus = $('#fltStatus');
  const fltMonth = $('#fltMonth');
  const fltSearch = $('#fltSearch');

  function rebuildMonthFilter(){
    const months = new Set(requests.map(r => (r.start||'').slice(0,7)).filter(Boolean));
    const opts = ['<option value="">Semua Bulan</option>'];
    Array.from(months).sort().forEach(m => opts.push(`<option value="${m}">${m}</option>`));
    fltMonth.innerHTML = opts.join('');
  }

  [fltStatus, fltMonth, fltSearch].forEach(el => el.addEventListener('input', renderTable));

  function renderTable(){
    rebuildMonthFilter();
    tbody.innerHTML = '';
    const q = (fltSearch.value||'').toLowerCase();
    const rows = requests.filter(r => {
      const okStatus = !fltStatus.value || r.status === fltStatus.value;
      const okMonth = !fltMonth.value || (r.start||'').startsWith(fltMonth.value) || (r.end||'').startsWith(fltMonth.value);
      const blob = [r.name,r.dept,r.type,r.status].join(' ').toLowerCase();
      const okSearch = !q || blob.includes(q);
      const roleOK = (who.role==='employee') ? (r.createdBy===who.name || r.name===who.name) : true;
      return okStatus && okMonth && okSearch && roleOK;
    });

    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${i+1}</td>
        <td>${esc(r.name)}</td>
        <td>${esc(r.dept)}</td>
        <td>${esc(r.type)}</td>
        <td>${esc(r.start)}</td>
        <td>${esc(r.end)}</td>
        <td class="right">${fmtID(r.days)}</td>
        <td><span class="badge">${r.status}</span></td>
        <td class="nowrap">
          ${(who.role!=='employee') ? `
            <button data-act="approve" title="Setujui">✔</button>
            <button data-act="reject" title="Tolak">✖</button>
          `:''}
          <button data-act="ics" title="ICS">📅</button>
          <button data-act="del" title="Hapus">🗑</button>
        </td>`;
      tr.addEventListener('click', (ev) => {
        const btn = ev.target.closest('button'); if(!btn) return;
        if(btn.dataset.act==='approve'){ r.status='Approved'; saveJSON(LS_REQ, requests); renderTable(); }
        if(btn.dataset.act==='reject'){ r.status='Rejected'; saveJSON(LS_REQ, requests); renderTable(); }
        if(btn.dataset.act==='del'){
          const idx = requests.findIndex(x => x.id===r.id);
          if(idx>=0 && confirm('Hapus pengajuan ini?')){ requests.splice(idx,1); saveJSON(LS_REQ, requests); renderTable(); }
        }
        if(btn.dataset.act==='ics'){ downloadICS([r]); }
      });
      tbody.appendChild(tr);
    });
  }

  // ---- Export CSV ----
  $('#btnExportCsv').addEventListener('click', () => {
    const header = ['Nama','NIP/NIK','Departemen','Jenis','Mulai','Selesai','Hari','Status','Kontak','Catatan','Dibuat Oleh','Dibuat Tgl'];
    const lines = [header.join(',')];
    requests.forEach(r => {
      lines.push([r.name,r.nip,r.dept,r.type,r.start,r.end,r.days,r.status,r.contact,r.note,r.createdBy,r.createdAt]
        .map(v => `"${String(v??'').replace(/"/g,'""')}"`).join(','));
    });
    const blob = new Blob([lines.join('\n')], {type:'text/csv;charset=utf-8'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mocuti_${new Date().toISOString().slice(0,10)}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  });

  // ---- Export PDF (table snapshot) ----
  $('#btnExportPdf').addEventListener('click', async () => {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({orientation:'l', unit:'pt', format:'a4'});

    const table = document.querySelector('.scroll');
    const canvas = await html2canvas(table, {scale:2, backgroundColor:'#ffffff'});
    const img = canvas.toDataURL('image/jpeg', 0.98);

    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const ratio = Math.min(pageW/canvas.width, pageH/canvas.height);
    const w = canvas.width * ratio;
    const h = canvas.height * ratio;
    const x = (pageW - w)/2, y = (pageH - h)/2;

    pdf.addImage(img, 'JPEG', x, y, w, h);
    pdf.save(`mocuti_table_${new Date().toISOString().slice(0,10)}.pdf`);
  });

  // ---- Calendar ----
  $('#calMonth').addEventListener('input', renderCalendar);
  $('#btnIcs').addEventListener('click', () => {
    downloadICS(requests.filter(r => r.status==='Approved'));
  });

  function renderCalendar(){
    const cont = $('#calendar'); cont.innerHTML='';
    const monthStr = $('#calMonth').value || new Date().toISOString().slice(0,7);
    $('#calMonth').value = monthStr;
    const [y,m] = monthStr.split('-').map(Number);
    const first = new Date(y, m-1, 1);
    const last = new Date(y, m, 0);
    const startIdx = (first.getDay()+6)%7; // Monday=0
    const days = last.getDate();

    ['Sen','Sel','Rab','Kam','Jum','Sab','Min'].forEach(d => {
      const h = document.createElement('div'); h.className='cal-head'; h.textContent = d; cont.appendChild(h);
    });

    for(let i=0;i<startIdx;i++){ const e=document.createElement('div'); e.className='cal-cell muted'; cont.appendChild(e); }
    for(let d=1; d<=days; d++){
      const iso = dateISO(new Date(y, m-1, d));
      const el = document.createElement('div'); el.className='cal-cell';
      el.innerHTML = `<div class="day">${d}</div>`;
      const items = requests.filter(r => r.status==='Approved' && inRange(iso, r.start, r.end));
      items.forEach(it => {
        const tag = document.createElement('div');
        tag.className = 'badge'; tag.textContent = `${it.name} (${it.type})`;
        el.appendChild(tag);
      });
      cont.appendChild(el);
    }
  }

  // ---- Helpers ----
  function businessDays(isoStart, isoEnd, holidaysSet = new Set()){
    if(!isoStart || !isoEnd) return 0;
    let s = new Date(isoStart+'T00:00:00'), e = new Date(isoEnd+'T00:00:00');
    if(e < s){ [s,e] = [e,s]; }
    let count = 0;
    for(let d = new Date(s); d <= e; d.setDate(d.getDate()+1)){
      const day = d.getDay();
      const iso = dateISO(d);
      if(day===0 || day===6) continue;
      if(holidaysSet.has(iso)) continue;
      count++;
    }
    return count;
  }
  function inRange(iso, a, b){ return iso >= a && iso <= b; }
  function loadJSON(k, def){ try{ return JSON.parse(localStorage.getItem(k) || JSON.stringify(def)); }catch(e){ return def; } }
  function saveJSON(k, v){ localStorage.setItem(k, JSON.stringify(v)); }
  function esc(s){ return String(s??'').replace(/[&<>]/g, m=>({ '&':'&amp;','<':'&lt;','>':'&gt;' }[m])); }
  function genId(){ return 'R'+Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-4); }

  function downloadICS(items){
    if(!items || !items.length){ alert('Tidak ada event untuk diunduh.'); return; }
    const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//MoCuti Lite//ID'];
    items.forEach(r => {
      const dtStart = r.start.replace(/-/g,'');
      const dtEnd = dateISO(new Date(new Date(r.end).getTime() + 24*3600*1000)).replace(/-/g,'');
      const summary = `Cuti ${r.name} (${r.type})`;
      const desc = `Departemen: ${r.dept}\nKontak: ${r.contact}\nCatatan: ${r.note}`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:${r.id}@mocuti`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g,'').split('.')[0]}Z`,
        `DTSTART;VALUE=DATE:${dtStart}`,
        `DTEND;VALUE=DATE:${dtEnd}`,
        `SUMMARY:${summary}`,
        `DESCRIPTION:${desc}`,
        'END:VEVENT'
      );
    });
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], {type:'text/calendar'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'mocuti.ics'; a.click(); URL.revokeObjectURL(a.href);
  }

  // init
  renderTable(); renderCalendar();
})();