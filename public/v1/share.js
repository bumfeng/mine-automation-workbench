'use strict';
const PUBLIC_DESK='https://mine-auto-share-yf.soaringmuffin4.chatgpt.site/';
const shareImages=['qr.png','qr-lite.png'];
let leanChoice=false;
function showLink(light=false){
 leanChoice=!!light;
 const url=PUBLIC_DESK+(leanChoice?'#lite':'');
 const options=['标准三维版','轻量二维版'].map((v,i)=>btn('linkView:'+i,v,'','small'+(i===Number(leanChoice)?' active':''))).join('');
 modal('分享工作台','<div class="shareBody"><div class="tabs2">'+options+'</div>'+
 '<img class="shareQR" alt="工作台公开链接二维码" src="'+shareImages[Number(leanChoice)]+'">'+
 '<b>扫码打开'+(leanChoice?'轻量二维版':'标准三维版')+'</b>'+
 '<p class="hint">'+(leanChoice?'先加载二维示意，适合旧电脑和手机。':'支持旋转、缩放和点选。加载慢时可选轻量版。')+'</p>'+
 '<input id="shareURL" aria-label="公开链接" value="'+url+'" readonly>'+
 '<div class="shareButtons">'+btn('copyLink','复制链接','link','teal')+(typeof navigator.share==='function'?btn('sendLink','系统分享'):'')+btn('saveCode','保存二维码','download')+'</div>'+
 '<p class="shareNotice" role="status" id="shareNotice">链接只打开工作台。接收人不会看到你输入的指令、导入的点表或工程。请勿在公共设备存放现场数据。</p></div>');
 $('shareURL').addEventListener('click',e=>e.target.select());
}
function publicLink(){return PUBLIC_DESK+(leanChoice?'#lite':'')}
async function copyDesk(){
 const e=$('shareURL'),note=$('shareNotice');
 try{await navigator.clipboard.writeText(publicLink());note.textContent='已复制公开链接，可以粘贴给同事。'}
 catch{e.focus();e.select();e.setSelectionRange(0,e.value.length);let ok=false;try{ok=document.execCommand('copy')}catch{}note.textContent=ok?'已复制公开链接，可以粘贴给同事。':'链接已选中，请长按复制，或按 Ctrl+C。'}
}
async function shareDesk(){
 try{await navigator.share({title:'矿山自动化工作台',url:publicLink()})}
 catch(err){if(err.name!=='AbortError')$('shareNotice').textContent='浏览器未打开系统分享，请点复制链接。'}
}
function saveDeskCode(){
 const a=document.createElement('a');a.download='AutoStudio-'+(leanChoice?'Lite':'3D')+'.png';a.href=shareImages[Number(leanChoice)];document.body.append(a);a.click();a.remove();
 $('shareNotice').textContent='若手机没有自动保存，可长按上方二维码保存图片。';
}
function useLight(){
 return location.hash==='#lite'||new URLSearchParams(location.search).get('lite')==='1';
}
window.addEventListener('hashchange',()=>{if($('plant'))openView(useLight())});
window.addEventListener('resize',()=>{if($('modal').open&&$('shareURL'))$('modal').scrollTop=0});
if(typeof $('modal').showModal!=='function'){
 const dialog=$('modal');
 dialog.showModal=()=>{dialog.setAttribute('open','');dialog.open=true;dialog.classList.add('fallbackDialog')};
 dialog.close=()=>{dialog.removeAttribute('open');dialog.open=false;dialog.classList.remove('fallbackDialog')};
}
