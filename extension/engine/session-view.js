import {el,button} from './dom.js';
import {icon} from './icons.js';
import {sessionStage} from './session.js';

/** Both entry and pause are projections of the same worker-owned local session.
 * The account row deliberately has no credential inputs or provider action. */
export function createSessionView(store,surface){
  let previous=null;
  const entryStatus=el('p',{role:'status',class:'entry-status'});
  const pauseStatus=el('p',{role:'status',class:'entry-status'});
  async function operate(control,status,fn){
    control.disabled=true;status.textContent='';
    try{const result=await fn();if(!result.ok)status.textContent=result.message;}
    finally{control.disabled=false;}
  }
  const enter=button('Continue locally',()=>operate(enter,entryStatus,store.enterLocal),{className:'entry-primary primary',text:'Continue locally'});
  const resume=button('Resume workspace',()=>operate(resume,pauseStatus,store.resume),{className:'btn primary',text:'Resume'});
  const exit=button('Return to welcome screen',()=>operate(exit,pauseStatus,store.exitLocal),{className:'btn',text:'Return to welcome'});
  if(store.workspaceMode()==='account')exit.hidden=true;
  const expand=surface==='popup'?el('a',{class:'entry-expand',href:'desktop.html',target:'_blank',rel:'noopener','aria-label':'Open full desktop from welcome'},'Open full desktop ↗'):null;
  const entry=el('section',{class:'entry-screen',hidden:true,'aria-label':'Welcome to Superior MI'},
    el('div',{class:'entry-backdrop','aria-hidden':'true'}),
    el('div',{class:'entry-card'},
      el('header',{class:'entry-brand'},icon('harbor'),el('div',{},el('strong',{text:'Superior MI'}),el('small',{text:'Desktop Engine'}))),
      el('div',{class:'entry-body'},
        el('h1',{text:'Welcome to your workspace'}),
        el('p',{text:'Choose how to enter the desktop.'}),
        el('div',{class:'entry-choice'},el('div',{class:'entry-choice-icon'},icon('account')),
          el('div',{class:'entry-choice-copy'},el('strong',{text:'Superior MI account'}),el('p',{text:'Sign-in is not available in this development build.'})),
          el('span',{class:'entry-unavailable',text:'Unavailable'})),
        el('div',{class:'entry-choice entry-local'},el('div',{class:'entry-choice-icon'},icon('layout')),
          el('div',{class:'entry-choice-copy'},el('strong',{text:'Local workspace'}),el('p',{text:'Use your desktop offline. Preferences and layouts stay in this browser.'}))),
        enter,entryStatus,el('p',{class:'entry-note',text:'Local access does not authenticate an account or protect data from the browser profile owner.'})),
      el('footer',{class:'entry-footer'},el('span',{text:'Local-first · Development'}),expand)));
  const curtain=el('section',{class:'privacy-curtain',hidden:true,'aria-label':'Paused workspace'},
    icon('harbor'),el('h2',{text:'Workspace paused'}),el('p',{text:'Local privacy screen · not an account lock'}),
    el('div',{class:'toolbar wrap'},resume,exit),pauseStatus);
  return {entry,curtain,render(session){
    const stage=sessionStage(session),changed=previous!==stage;
    entry.hidden=stage!=='entry';curtain.hidden=stage!=='paused';
    if(changed){entryStatus.textContent='';pauseStatus.textContent='';previous=stage;
      if(stage==='entry')enter.focus({preventScroll:true});
      if(stage==='paused')resume.focus({preventScroll:true});
    }
    return {stage,changed};
  }};
}
