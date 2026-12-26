const planPasteBtn=()=>btn('pastePlan','导入 AI 方案','list','small');
function pastePlan(){
 const text=$('prompt').value.trim();
 const demo={count:8,stations:8,mode:'level',signals:['current','pressure','flow','valve'],notes:[]};
 const brief=apiProtocol.system+'\n设计说明如下。\n'+text;
 modal('导入 AI 方案','<div class="aiPanel"><p>把下方要求复制给你选用的模型，确认内容已脱敏。把返回的 JSON 粘到输入框。本页不会发送文字。</p><div class="aiText" style="user-select:text">'+esc(brief)+'</div><p>格式示例（八泵分站）</p><div class="aiText">'+esc(JSON.stringify(demo))+'</div><p>模型返回的 JSON</p><textarea aria-label="模型结果" maxlength="12000" id="planJSON" placeholder="粘贴与当前控制指令对应的 JSON"></textarea></div>',()=>{
  let value;try{value=JSON.parse($('planJSON').value.trim().replace(/^\x60{3}(json)?/i,'').replace(/\x60{3}$/,''))}catch{throw Error('请只粘贴一个有效的 JSON 对象')}
  generate(buildAIProject(value,text,p.title));
 },'核对方案');
}
