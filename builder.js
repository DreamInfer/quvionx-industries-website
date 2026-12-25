const motorFamilies=[
{id:"johnson12",name:"QXI-TorqueDrive 12V motor series",label:"Low-cost torque motor family",voltage:12,use:"Available for both 4WD RoboRace and RoboSumo",recommended:"RS",speeds:[{rpm:5,price:669,torque:"very high"},{rpm:11,price:639,torque:"very high"},{rpm:22,price:629,torque:"high"},{rpm:30,price:579,torque:"high"},{rpm:67,price:599,torque:"medium-high"},{rpm:100,price:589,torque:"medium"},{rpm:200,price:531,torque:"balanced"},{rpm:300,price:583,torque:"balanced"},{rpm:600,price:611,torque:"speed-focused"}]},
{id:"og55512",name:"QXI-ArenaDrive 12V motor series",label:"High-output competition motor family",voltage:12,use:"Available for both 4WD RoboRace and RoboSumo",recommended:"RR",speeds:[{rpm:10,price:889,torque:"extreme"},{rpm:17,price:819,torque:"extreme"},{rpm:33,price:819,torque:"very high"},{rpm:50,price:869,torque:"very high"},{rpm:75,price:819,torque:"high"},{rpm:100,price:799,torque:"high"},{rpm:150,price:819,torque:"medium-high"},{rpm:300,price:819,torque:"balanced"},{rpm:500,price:799,torque:"performance"},{rpm:1000,price:779,torque:"speed-focused"}]},
{id:"og55524",name:"QXI-VectorDrive 24V motor series",label:"24 V high-speed competition family",voltage:24,use:"Advanced 6S RoboRace and RoboSumo builds",recommended:"RR",speeds:[{rpm:100,price:819,torque:"high"},{rpm:300,price:819,torque:"balanced"},{rpm:450,price:819,torque:"performance"},{rpm:900,price:819,torque:"speed-focused"}]},
{id:"planetary24",name:"QXI-PowerTorque 24V motor series",label:"High-torque competition family",voltage:24,use:"Advanced heavy-duty RoboSumo builds",recommended:"RS",speeds:[{rpm:468,price:1929,torque:"high"}]}
];
const batteries={
12:[
{name:"QXI-Power 3S 3000 mAh Li-Ion",label:"11.1 V · lowest-cost entry pack",detail:"₹520 reference pack · suitable for budget builds",price:520},
{name:"QXI-Power 3S 2200 mAh LiPo",label:"11.1 V · compact and light",detail:"Shorter runtime with low weight",price:850},
{name:"QXI-Power 3S 4200 mAh Li-Ion",label:"11.1 V · practical runtime",detail:"Cost-effective Li-Ion option",price:1100},
{name:"QXI-Power 3S 4400 mAh Li-Ion",label:"11.1 V · extended runtime",detail:"Good value for training and repeat runs",price:1250},
{name:"QXI-Power 3S 5000 mAh Li-Ion",label:"11.1 V · extended runtime",detail:"Longer runtime without LiPo pricing",price:1450},
{name:"QXI-Power 3S 7500 mAh Li-Ion",label:"11.1 V · long runtime",detail:"For longer sessions and heavier builds",price:1900},
{name:"QXI-Power 3S 4200 mAh LiPo",label:"11.1 V · 35C high-current",detail:"Competition-focused current delivery",price:2400},
{name:"QXI-Power 3S 8000 mAh LiPo",label:"11.1 V · high-capacity competition pack",detail:"Long runtime for demanding builds",price:3600}
],
24:[
{name:"QXI-Power 6S 5000 mAh Li-Ion",label:"22.2 V · compact 24 V-class pack",detail:"Lowest-cost 24 V-class option",price:2600},
{name:"QXI-Power 6S 8400 mAh Li-Ion",label:"22.2 V · extended runtime",detail:"For longer 24 V sessions",price:3900},
{name:"QXI-Power 6S 8000 mAh LiPo",label:"22.2 V · 25C high-current",detail:"High-current 24 V-class performance",price:5200}
]};
const radios=[
{name:"FlySky FS-i6S + FS-iA10B receiver",label:"10-channel · i-BUS capable",detail:"Best all-round radio for competition builds",price:6200},
{name:"FlySky FS-i6X + FS-iA10B receiver",label:"6-channel · AFHDS 2A",detail:"Practical radio for standard 4WD builds",price:4700},
{name:"FlySky FS-i6 + FS-iA6B receiver",label:"6-channel · i-BUS capable",detail:"Lower-cost FlySky option",price:3600},
{name:"FlySky CT6B + FS-R6B receiver",label:"6-channel · conventional PWM control",detail:"Low-cost traditional radio option",price:2500},
{name:"QuvionX Wi-Fi Drive Control",label:"ESP32/ESP8266 · web-based control",detail:"Phone or browser control; requires a Wi-Fi motor controller",price:900}
];
const $=id=>document.getElementById(id);
const platform=()=>document.querySelector('input[name="platform"]:checked')?.value||"RR";
const tier=()=>document.querySelector('input[name="tier"]:checked')?.value||"performance";
const money=n=>"₹"+Math.round(n).toLocaleString("en-IN");
function options(el,items,fn){if(el)el.innerHTML=items.map((x,i)=>'<option value="'+i+'">'+fn(x)+'</option>').join("");}
function currentFamily(){
 const select=$("motor-family"), order=JSON.parse(select?.dataset.order||"[]"), index=Number(select?.value)||0;
 return (order.length?order.map(i=>motorFamilies[i])[index]:motorFamilies[index])||motorFamilies[0];
}
function currentMotor(){const family=currentFamily(),speed=family.speeds[Number($("motor-speed")?.value)||0]||family.speeds[0];return {...speed,family,name:family.name+" · "+speed.rpm+" RPM",label:family.voltage+" V · "+speed.rpm+" RPM · "+speed.torque+" torque"};}
function populateBatteries(voltage){
 const select=$("battery"),list=batteries[voltage]||batteries[12];
 if(!select)return;
 const previous=select.value;
 options(select,list,b=>b.name+" — "+b.label);
 select.dataset.voltage=String(voltage);
 if(list[Number(previous)])select.value=previous;
}
function refreshSpeeds(){
 const family=currentFamily(),select=$("motor-speed");
 options(select,family.speeds,s=>s.rpm+" RPM · "+s.torque+" torque"+(s.rpm===(platform()==="RR"?1000:300)?" · recommended":""));
 populateBatteries(family.voltage);
 sync();
}
function refreshFamilies(){
 const preferred=platform()==="RR"?["og55512","johnson12","og55524","planetary24"]:["johnson12","og55512","planetary24","og55524"];
 const ordered=[...preferred.map(id=>motorFamilies.find(f=>f.id===id)).filter(Boolean),...motorFamilies.filter(f=>!preferred.includes(f.id))];
 const select=$("motor-family");
 options(select,ordered,f=>f.name+" — "+f.label);
 if(select)select.dataset.order=JSON.stringify(ordered.map(f=>motorFamilies.indexOf(f)));
 refreshSpeeds();
}
function calculatedRange(m,b,r,q){
 const p=platform(),t=tier(),quantity=Math.max(1,Number(q)||1);
 const chassis=p==="RR"?2200:3000;
 const driver=m.voltage===12?1800:3200;
 const fabrication=t==="budget"?1200:t==="balanced"?2200:t==="premium"?6500:3200;
 const subtotal=(chassis+(m.price*4)+b.price+r.price+driver+fabrication)*quantity;
 return {low:Math.floor(subtotal*.92/500)*500,high:Math.ceil(subtotal*1.18/500)*500};
}
function sync(){
 const p=platform(),m=currentMotor(),list=batteries[m.voltage]||batteries[12];
 populateBatteries(m.voltage);
 const b=list[Number($("battery")?.value)||0]||list[0],r=radios[Number($("radio")?.value)||0]||radios[0];
 const range=calculatedRange(m,b,r,$("quantity")?.value);
 const performance=tier()==="performance"||tier()==="premium";
 $("family-note").textContent=m.family.use+" · "+m.family.voltage+" V system.";
 $("motor-note").textContent=(m.rpm===(p==="RR"?1000:300)?"Recommended competition speed. ":"")+m.family.name+" · "+m.rpm+" RPM · "+m.torque+" torque · four motors required.";
 $("battery-note").textContent=b.detail+" · "+b.label+" · voltage matched.";
 $("radio-note").textContent=r.detail+" · "+r.label+".";
 $("summary-title").textContent=p==="RR"?"4WD RoboRace":"4WD RoboSumo";
 $("summary-copy").textContent=(tier()==="premium"?"Premium configuration with extended hardware allowance. ":performance?"Competition-proven performance build. ":"")+"Calculated range includes chassis, four motors, battery, radio/control, driver and fabrication allowance.";
 $("summary-price").textContent=money(range.low)+"–"+money(range.high);
 $("summary-motor").textContent="4 × "+m.name;
 $("summary-battery").textContent=b.name;
 $("summary-radio").textContent=r.name;
 $("summary-badge").textContent=(p==="RR"?"ROBORACE":"ROBOSUMO")+" · 4WD";
 const image=$("builder-image");
 if(image){image.src=p==="RR"?"assets/photoshoot-37gm-roborace.png":"assets/photoshoot-37gm-robosumo.png";image.alt=p==="RR"?"QuvionX RoboRace photoshoot":"QuvionX RoboSumo photoshoot";}
 $("compatibility-text").textContent=m.voltage===12?"12 V motor system matched to a 3S battery.":"24 V motor system matched to a 6S battery.";
 document.querySelectorAll(".tier-card em").forEach(e=>e.style.opacity=e.parentElement.querySelector("input")?.checked?"1":".55");
}
document.addEventListener("DOMContentLoaded",()=>{
 options($("radio"),radios,x=>x.name+" — "+x.label);
 document.querySelectorAll('input[name="platform"],input[name="tier"]').forEach(x=>x.addEventListener("change",refreshFamilies));
 $("motor-family")?.addEventListener("change",refreshSpeeds);
 ["motor-speed","battery","radio","quantity"].forEach(id=>$(id)?.addEventListener("change",sync));
 refreshFamilies();
 $("robot-builder")?.addEventListener("submit",e=>{
  e.preventDefault();
  const p=platform(),m=currentMotor(),list=batteries[m.voltage]||batteries[12],b=list[Number($("battery")?.value)||0]||list[0],r=radios[Number($("radio")?.value)||0]||radios[0],q=$("quantity")?.value||1;
  const params=new URLSearchParams({product:p==="RR"?"RoboRace":"RoboSumo",quantity:q,requirements:["Builder configuration","Platform: 4WD "+(p==="RR"?"RoboRace":"RoboSumo"),"Build level: "+tier(),"Motor family: "+m.family.name,"Speed: "+m.rpm+" RPM","Voltage: "+m.voltage+" V","Battery: "+b.name,"Radio/control: "+r.name,"Calculated range: "+$("summary-price")?.textContent].join("\n")});
  window.location.href="contact.html?"+params.toString()+"#quote";
 });
});