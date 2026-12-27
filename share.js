'use strict';
const PUBLIC_DESK='https://bumfeng.github.io/mine-automation-workbench/';
const shareImages=['qr.png','qr-lite.png'];
let leanChoice=false;
function showLink(light=false){
 leanChoice=!!light;
 const url=PUBLIC_DESK+(leanChoice?'#lite':'');
 const options=['工作台','轻量入口'].map((v,i)=>btn('linkView:'+i,v,'','small'+(i===Number(leanChoice)?' active':''))).join('');
 modal('分享工作台','<div class="shareBody"><div class="tabs2">'+options+'</div>'+
 '<img class="shareQR" alt="工作台公开链接二维码" src="'+shareImages[Number(leanChoice)]+'">'+
 '<b>扫码打开'+(leanChoice?'轻量入口':'通用工程版')+'</b>'+
 '<p class="hint">'+(leanChoice?'切换到排水专用时先用二维显示。':'默认进入通用工程，可切换到排水专用。')+'</p>'+
 '<input id="shareURL" aria-label="公开链接" value="'+url+'" readonly>'+
 '<div class="shareButtons">'+btn('copyLink','复制链接','link','teal')+(typeof navigator.share==='function'?btn('sendLink','系统分享'):'')+btn('saveCode','保存二维码','download')+'</div>'+
 '<p class="shareNotice" role="status" id="shareNotice">如对方无法联网，可直接传送离线 HTML 文件。链接只打开工作台。接收人不会看到你输入的指令、导入的点表或工程。请勿在公共设备存放现场数据。</p></div>');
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
