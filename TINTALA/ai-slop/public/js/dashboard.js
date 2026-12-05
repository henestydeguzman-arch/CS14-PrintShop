const root = document.querySelector('#app');
let currentUser;
const money = (n) => new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(n || 0);
const esc = (s='') => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(url, options={}) {
  const res = await fetch(url,{headers:{'Content-Type':'application/json',...(options.headers||{})},...options});
  if (res.status===204) return null;
  const data=await res.json();
  if(!res.ok) throw new Error(data.error||'Request failed');
  return data;
}
async function logout(){await api('/api/auth/logout',{method:'POST'});location.href='/';}
async function init(){
 try {
  const auth=await api('/api/auth/me'); currentUser=auth.user;
  if(!currentUser){location.href='/';return;}
  const nav=document.querySelector('#navLinks');
  nav.innerHTML=`<span class="user-pill">${esc(currentUser.name)} · ${esc(currentUser.role)}</span><a href="/architecture">Architecture</a><button class="logout-btn" id="logout">Log out</button>`;
  document.querySelector('#logout').onclick=logout;
  await render();
 } catch(e){root.innerHTML=`<div class="notice error">${esc(e.message)}</div>`;}
}
async function render(){
 const {data:orders}=await api('/api/orders');
 const isCustomer=currentUser.role==='customer';
 const isOwner=currentUser.role==='owner';
 let report=null;
 if(!isCustomer){report=(await api('/api/reports/daily-sales')).data;}
 root.innerHTML=`
 <div class="page-heading"><div><p class="eyebrow">YOUR WORKSPACE</p><h1>${isCustomer?'My print jobs':isOwner?'Shop overview':'Job order desk'}</h1><p>Keep every request organized from intake to release.</p></div>${isCustomer?'<button class="btn" id="newOrder">＋ New job order</button>':''}</div>
 ${!isCustomer?`<section class="stats"><div class="stat"><small>All visible jobs</small><strong>${orders.length}</strong></div><div class="stat"><small>Today's orders</small><strong>${report.orders}</strong></div><div class="stat"><small>Today's sales</small><strong>${money(report.sales)}</strong></div><div class="stat"><small>Pending jobs</small><strong>${orders.filter(o=>o.status==='Pending').length}</strong></div></section>`:''}
 ${isCustomer?'<section class="panel" id="formPanel" hidden></section>':''}
 <section class="panel"><div class="page-heading"><div><h2 style="font-size:18px;margin:0">Job order queue</h2><p>Current records and their latest status.</p></div>${!isCustomer?'<span class="status">Live records</span>':''}</div>
 <div class="table-wrap"><table><thead><tr><th>Job code</th><th>Customer</th><th>Job details</th><th>Copies</th><th>Total</th><th>Status</th>${!isCustomer?'<th>Action</th>':''}</tr></thead><tbody>${orders.map(o=>`<tr><td><b>${esc(o.job_code)}</b></td><td>${esc(o.customer_name||currentUser.name)}</td><td>${esc(o.title)}<br><small>${esc(o.paper_size)} · ${esc(o.color_type==='colored'?'Color':'Black & white')} · ${o.pages} pages</small></td><td>${o.copies}</td><td>${money(o.total_price)}</td><td><span class="status ${esc(o.status)}">${esc(o.status)}</span></td>${!isCustomer?`<td><select aria-label="Change status" data-status="${o.id}" style="padding:7px;border:1px solid #dce4de;border-radius:7px">${['Pending','Processing','Ready','Released','Cancelled'].map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select> <button class="btn secondary" data-qr="${o.id}" type="button">QR</button> ${isOwner?`<button class="btn danger" data-delete="${o.id}" type="button">Delete</button>`:''}</td>`:''}</tr>`).join('')||'<tr><td colspan="7">No job orders yet.</td></tr>'}</tbody></table></div></section>
 ${isOwner?'<p class="muted">Owner access includes status management, daily sales and job deletion through the API.</p>':''}`;
 document.querySelector('#newOrder')?.addEventListener('click',showForm);
 document.querySelectorAll('[data-status]').forEach(el=>el.addEventListener('change',async()=>{try{await api(`/api/orders/${el.dataset.status}/status`,{method:'PUT',body:JSON.stringify({status:el.value})});await render();}catch(e){alert(e.message);}}));
 document.querySelectorAll('[data-qr]').forEach(button=>button.addEventListener('click',()=>{
   button.disabled=true; button.textContent='Loading…';
   fetch(`/api/orders/${button.dataset.qr}/qr`).then(response=>{
     if(!response.ok) return response.json().then(data=>{throw new Error(data.error||'QR service unavailable')});
     return response.blob();
   }).then(blob=>{
     const imageUrl=URL.createObjectURL(blob);
     const image=document.createElement('img'); image.src=imageUrl; image.alt='Job claim QR code';
     image.style.cssText='width:150px;display:block;margin:10px 0;border:1px solid #ddd;padding:6px;border-radius:8px';
     button.parentElement.appendChild(image);
   }).catch(error=>alert(error.message)).finally(()=>{button.disabled=false;button.textContent='QR';});
 }));
 document.querySelectorAll('[data-delete]').forEach(button=>button.addEventListener('click',async()=>{
   if(!confirm('Delete this job order? This cannot be undone.')) return;
   try{await api(`/api/orders/${button.dataset.delete}`,{method:'DELETE'});await render();}
   catch(error){alert(error.message);}
 }));
}
async function showForm(){
 const panel=document.querySelector('#formPanel');panel.hidden=false;
 panel.innerHTML=`<h2 style="font-size:18px;margin:0 0 5px">Create a print job</h2><p class="muted">Enter your document details. The system will calculate the estimated price.</p>
 <form id="jobForm" class="form-grid">
 <label class="field full">Job title<input name="title" required maxlength="100" placeholder="e.g. Research paper printing"></label>
 <label class="field full">File name / document details<input name="fileName" required maxlength="160" placeholder="e.g. research-final.pdf"></label>
 <label class="field">Paper size<select name="paperSize"><option>A4</option><option>A3</option><option>Letter</option><option>Legal</option></select></label>
 <label class="field">Print type<select name="colorType"><option value="black_white">Black & white</option><option value="colored">Colored</option></select></label>
 <label class="field">Pages<input name="pages" type="number" min="1" max="1000" value="1" required></label>
 <label class="field">Copies<input name="copies" type="number" min="1" max="500" value="1" required></label>
 <label class="field full">Binding<select name="binding"><option value="none">No binding</option><option value="softbind">Soft bind</option><option value="hardbind">Hard bind</option><option value="spiral">Spiral</option></select></label>
 <label class="field full">Notes (optional)<textarea name="notes" rows="2"></textarea></label>
 <div class="price-preview full" id="pricePreview">Estimated price will be calculated when submitted.</div>
 <div class="full" style="display:flex;gap:10px"><button class="btn" type="submit">Submit job order</button><button class="btn secondary" type="button" id="cancelForm">Cancel</button></div><div class="full" id="formError"></div></form>`;
 const form=document.querySelector('#jobForm');
 document.querySelector('#cancelForm').onclick=()=>panel.hidden=true;
 form.addEventListener('submit',async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(form));body.pages=Number(body.pages);body.copies=Number(body.copies);try{const result=await api('/api/orders',{method:'POST',body:JSON.stringify(body)});document.querySelector('#formError').innerHTML=`<div class="notice">Job created: ${esc(result.data.job_code)} · Total ${money(result.pricing.total)}</div>`;await render();}catch(err){document.querySelector('#formError').innerHTML=`<div class="notice error">${esc(err.message)}</div>`;}});
}
init();
