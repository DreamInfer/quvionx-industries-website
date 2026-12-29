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
