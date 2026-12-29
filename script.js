/* QuvionX Industries – static navigation and enquiry behaviour (no animation). */
(function(){
  'use strict';
  const $ = sel => document.querySelector(sel);
  const toggle=$('.menu-toggle'),nav=$('.site-nav');
  function closeNav(){if(!toggle||!nav)return;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open menu');nav.classList.remove('is-open');}
  if(toggle&&nav){
    toggle.addEventListener('click',()=>{let open=toggle.getAttribute('aria-expanded')!=='true';toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close menu':'Open menu');nav.classList.toggle('is-open',open)});
    nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeNav));
    document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNav()});
    document.addEventListener('click',e=>{if(!nav.contains(e.target)&&!toggle.contains(e.target))closeNav()});
  }
  const year=$('#year');if(year)year.textContent=String(new Date().getFullYear());
  const form=$('#quote-form'),product=$('#product'),status=$('#form-status');
  if(form&&product){
    const params=new URLSearchParams(window.location.search);
    const chosen=params.get('product');
    if(chosen&&[...product.options].some(o=>o.value===chosen))product.value=chosen;
    const requirements=params.get('requirements');
    if(requirements&&$('#requirements'))$('#requirements').value=requirements;
    const quantity=params.get('quantity');
    if(quantity&&$('#quantity'))$('#quantity').value=quantity;
    const assemble=()=>{
      if(!form.reportValidity())return null;
      const qty=$('#quantity').value,prod=product.value;
      const title='QuvionX product enquiry - '+prod+' ('+qty+' unit'+(qty==='1'?'':'s')+')';
      const body=['Hello QuvionX Industries,','','I would like to request a quotation.','',
        'Product: '+prod,'Build format: '+$('#format').value,'Quantity: '+qty,
        'Event / category: '+($('#event').value.trim()||'Not specified'),
        'Requirements: '+($('#requirements').value.trim()||'Please contact me to discuss.'),'','Please advise on specifications, price, lead time and delivery.','','Name:','Phone:','Location:'].join('\n');
      return{title,body};
    };
    form.addEventListener('submit',e=>{e.preventDefault();const data=assemble();if(!data)return;if(status)status.textContent='Your email application will open with the prepared enquiry. Please review and press Send.';location.href='mailto:mahaananth.nivas@quvionxindia.com?subject='+encodeURIComponent(data.title)+'&body='+encodeURIComponent(data.body);});
    const wa=$('#whatsapp-quote');
    if(wa)wa.addEventListener('click',()=>{const data=assemble();if(!data)return;if(status)status.textContent='Opening WhatsApp. Please review the drafted enquiry and press Send.';location.href='https://wa.me/919843430172?text='+encodeURIComponent(data.body);});
  }
})();
(function(){
  const get=id=>document.getElementById(id);
  const form=get('qxi-planner-form');
  if(!form)return;
  const standardBores=[32,40,50,63,80,90,100,110,125,140,160,180,200,220,250,280,320];
  const num=id=>Math.max(0,Number(get(id)?.value)||0);
  const fmt=(x,d=1)=>Number(x).toFixed(d).replace(/\\.0$/,'');
  const pipeId=(q,v)=>Math.max(6,Math.ceil(Math.sqrt(4*(q/60000)/(Math.PI*v))*1000));
  function calculate(){
    const pressure=Math.max(20,num('qp-pressure')),push=num('qp-push'),pull=num('qp-pull'),stroke=Math.max(10,num('qp-stroke')),speed=Math.max(1,num('qp-speed')),eff=Math.max(.6,Math.min(1,num('qp-eff')/100));
    const pressureNmm=pressure*.1,pushArea=push*1000/(pressureNmm*eff),bore=standardBores.find(x=>Math.PI*x*x/4>=pushArea)||Math.ceil(Math.sqrt(pushArea*4/Math.PI)/10)*10;
    const pullArea=pull*1000/(pressureNmm*eff),rod=Math.max(Math.ceil(bore*.45/5)*5,Math.ceil(Math.sqrt(Math.max(0,bore*bore-4*pullArea/Math.PI))/5)*5);
    const boreArea=Math.PI*bore*bore/4,flow=boreArea*speed*60/1e6/eff,motor=pressure*flow/(600*.85)*1.25,pump=flow*1000/(1500*.9),closed=stroke+bore*2+180,open=closed+stroke;
    const pressurePipe=pipeId(flow,4),returnPipe=pipeId(flow,2.5),oil=(Math.PI*pressurePipe*pressurePipe/4*(num('qp-pipe-length')*1000)+Math.PI*returnPipe*returnPipe/4*(num('qp-return-length')*1000))/1e6,tank=Math.max(10,flow*3);
    const set=(id,value)=>{const el=get(id);if(el)el.textContent=value;};
    set('qp-bore',bore+' mm');set('qp-rod',rod+' mm');set('qp-closed',closed+' mm');set('qp-open',open+' mm');set('qp-flow',fmt(flow,1)+' L/min');set('qp-power',fmt(motor,1)+' kW');set('qp-pressure-pipe','ID '+pressurePipe+' mm');set('qp-return-pipe','ID '+returnPipe+' mm');set('qp-tank',fmt(tank,1)+' L');set('qp-oil',fmt(oil,2)+' L');
    const bom=get('qp-bom');if(bom)bom.innerHTML='<li>'+bore+' mm bore × '+rod+' mm rod hydraulic cylinder</li><li>'+fmt(flow,1)+' L/min pump at '+pressure+' bar working pressure</li><li>'+fmt(motor,1)+' kW motor with approximately '+fmt(pump,1)+' cc/rev pump</li><li>Pressure line: '+pressurePipe+' mm ID · Return line: '+returnPipe+' mm ID</li><li>Reservoir: '+fmt(tank,1)+' L minimum working volume</li>';
  }
  form.addEventListener('submit',event=>{event.preventDefault();calculate();});
  form.querySelectorAll('input').forEach(input=>input.addEventListener('input',calculate));
  calculate();
})();
/* QXI-PanelLoad proprietary control-panel calculator */
(function(){
  const rows=document.getElementById('panel-load-rows');if(!rows)return;
  const voltage=document.getElementById('panel-voltage'),margin=document.getElementById('panel-margin'),ups=document.getElementById('panel-ups');
  const presets={
    plc:[['PLC CPU','PLC',1,18,100],['7-inch HMI','HMI',1,12,100],['24 V sensor bank','Sensors',1,18,70],['24 VDC relay bank','Relays',1,8,60]],
    motion:[['PLC CPU','PLC',1,18,100],['10-inch HMI','HMI',1,24,100],['Servo drive control','Drives',2,18,80],['Proximity sensors','Sensors',8,1.5,70],['Solenoid valve bank','Actuators',4,5,45],['24 VDC relay bank','Relays',1,8,60]],
    sensors:[['PLC CPU','PLC',1,18,100],['Remote I/O node','I/O',2,8,100],['Proximity sensors','Sensors',12,1.5,70],['Photoelectric sensors','Sensors',4,3,60],['Pressure transmitters','Instrumentation',4,2,70],['24 VDC relay bank','Relays',1,8,60]]
  };
  const esc=v=>String(v).replace(/[&<>\"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[m]));
  function addRow(d=['Custom device','Custom',1,10,100]){
    const tr=document.createElement('tr');
    tr.innerHTML='<td><input class="pl-name" value="'+esc(d[0])+'" aria-label="Device name"></td><td><select class="pl-cat"><option>PLC</option><option>HMI</option><option>I/O</option><option>Sensors</option><option>Instrumentation</option><option>Drives</option><option>Actuators</option><option>Relays</option><option>Cooling</option><option>Custom</option></select></td><td><input class="pl-qty" type="number" min="1" step="1" value="'+d[2]+'" aria-label="Quantity"></td><td><input class="pl-watts" type="number" min="0" step="0.1" value="'+d[3]+'" aria-label="Unit watts"></td><td><input class="pl-duty" type="number" min="0" max="100" step="5" value="'+d[4]+'" aria-label="Duty percent"></td><td class="row-total">—</td><td><button class="panel-remove" type="button" aria-label="Remove device">×</button></td>';
    tr.querySelector('.pl-cat').value=d[1];rows.appendChild(tr);
    tr.querySelectorAll('input,select').forEach(el=>el.addEventListener('input',calculate));
    tr.querySelector('.panel-remove').addEventListener('click',()=>{tr.remove();calculate()});calculate();
  }
  function fmt(v,n=1){return Number(v).toLocaleString('en-IN',{maximumFractionDigits:n,minimumFractionDigits:n})}
  function standard(v){return [2.5,5,10,15,20,30,40,60,75,100,120,150,200,240,320,480].find(x=>x>=v)||Math.ceil(v/50)*50}
  function calculate(){
    let connected=0,diversified=0,count=0;
    rows.querySelectorAll('tr').forEach(tr=>{
      const q=Math.max(0,+tr.querySelector('.pl-qty').value||0),w=Math.max(0,+tr.querySelector('.pl-watts').value||0),d=Math.min(100,Math.max(0,+tr.querySelector('.pl-duty').value||0)),total=q*w;
      connected+=total;diversified+=total*d/100;count++;tr.querySelector('.row-total').textContent=fmt(total,1)+' W';
    });
    const reserve=+margin.value||25,v=+voltage.value||24,supply=diversified*(1+reserve/100),amps=supply/v,smps=standard(supply),upsMin=+ups.value||0,energy=diversified*(upsMin/60)/0.85,branch=(diversified/v)*1.25,headroom=Math.max(0,smps-supply);
    const set=(id,val)=>{const e=document.getElementById(id);if(e)e.textContent=val};
    set('panel-connected',fmt(connected)+' W');set('panel-diversified',fmt(diversified)+' W');set('panel-supply',fmt(supply)+' W');set('panel-current',fmt(amps,2)+' A');set('panel-smps',smps+' W / '+fmt(smps/v,1)+' A');set('panel-ups-result',upsMin?fmt(energy,1)+' Wh':'Not included');set('panel-branch',fmt(branch,2)+' A');set('panel-headroom',fmt(headroom,1)+' W');
    const health=document.getElementById('panel-health');
    if(count===0)health.textContent='Add at least one device to size the supply.';
    else if(amps>20)health.textContent='High-current panel: split the DC distribution into protected branches.';
    else if(headroom/smps<.1)health.textContent='Tight sizing: increase the reserve or select the next SMPS size.';
    else health.textContent='Balanced preliminary schedule with expansion capacity.';
    const list=document.getElementById('panel-recommendations');
    if(list)list.innerHTML='<li>'+smps+' W regulated '+v+' VDC SMPS, approximately '+fmt(smps/v,1)+' A</li><li>Protect the DC distribution at approximately '+fmt(branch,1)+' A; split sensitive loads by branch</li><li>Allow '+reserve+'% design reserve for heat, tolerance and future expansion</li><li>'+(upsMin?upsMin+' minute ride-through: plan for about '+fmt(energy,1)+' Wh usable battery energy':'No UPS battery allowance selected')+'</li><li>Confirm PLC, HMI, valve inrush and sensor peak currents from datasheets</li>';
  }
  function loadPreset(name){rows.innerHTML='';(presets[name]||[]).forEach(addRow);if(name==='clear')addRow();calculate()}
  document.querySelectorAll('[data-panel-preset]').forEach(b=>b.addEventListener('click',()=>loadPreset(b.dataset.panelPreset)));
  document.getElementById('panel-add-row').addEventListener('click',()=>addRow());
  [voltage,margin,ups].forEach(e=>e.addEventListener('change',calculate));
  document.getElementById('panel-print').addEventListener('click',()=>window.print());
  document.getElementById('panel-copy-summary').addEventListener('click',async()=>{
    const text='QuvionX QXI-PanelLoad™ control panel schedule\nConnected load: '+document.getElementById('panel-connected').textContent+'\nDiversified load: '+document.getElementById('panel-diversified').textContent+'\nRecommended supply: '+document.getElementById('panel-supply').textContent+'\nSuggested SMPS: '+document.getElementById('panel-smps').textContent+'\nUPS allowance: '+document.getElementById('panel-ups-result').textContent+'\nBranch current: '+document.getElementById('panel-branch').textContent;
    try{await navigator.clipboard.writeText(text);document.getElementById('panel-health').textContent='Specification copied to clipboard.'}catch(e){document.getElementById('panel-health').textContent='Select and copy the displayed schedule.'}
  });
  loadPreset('plc');
})();
