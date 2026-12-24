/* ==========================================================================
   A Christmas Wish — behaviour
   Sections: setup · audio · open/replay sequence · particle sprites ·
             canvas sizing · snow & ambient glow · magic sparkles ·
             render loop · input & lifecycle
   ========================================================================== */
(() => {
'use strict';

// ---- Setup: element refs, canvas contexts, shared state ----
const $=id=>document.getElementById(id);
const open=$('open'), letter=$('letter'), replay=$('replay'), sound=$('sound'), audio=$('wish'), voice=$('voice');
const scene=document.querySelector('main'), snow=$('snow').getContext('2d'), magic=$('magic').getContext('2d');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const tau=2*Math.PI, r=Math.random, clamp=x=>Math.max(0,Math.min(1,x));
let phase=0, start=0, frame, prev=0, next=0, W,H,env,card, flakes=[], dust=[], motes=[], aspect;
let quiet=false, round=0, readyTimer, replayTimer;
const colors=['#ffb62d','#ffe182','#fff4c3','#fff9e2'];

// ---- Audio: background music + spoken wish, with mute toggle ----
// "audio" is the background music (starts when the seal opens, kept low).
// "voice" is the wish being read; it starts as the letter text begins to appear.
// If the browser blocks playback we do NOT flip to "muted"; we keep the sound
// switched on and retry on the user's next tap/key press.
audio.volume=.35;voice.volume=1;
let voiceTimer, voiceDue=false;
function playTrack(el){
 const current=round;
 el.play().then(()=>{el.failed=false}).catch(err=>{
  if(current!==round || (err&&err.name==='AbortError'))return; // superseded by a newer play/replay
  console.warn('Audio could not start yet, will retry on next interaction:',err);
  el.failed=true;
  if(el.retrying)return;
  el.retrying=true;
  const retry=()=>{el.retrying=false;removeEventListener('pointerdown',retry,true);removeEventListener('keydown',retry,true);
   if(current===round && !quiet && el.failed && el.paused)playTrack(el)};
  addEventListener('pointerdown',retry,true);addEventListener('keydown',retry,true);
 });
}
function play(){playTrack(audio)}
function startVoice(){voiceDue=true;voice.currentTime=0;playTrack(voice)}
function stopVoice(){clearTimeout(voiceTimer);voiceDue=false;voice.pause();voice.currentTime=0}
function setSound(){
 sound.setAttribute('aria-pressed', String(!quiet));audio.muted=quiet;voice.muted=quiet;
 sound.title=quiet?'Play sound':'Mute sound';
}
sound.addEventListener('click',()=>{
 quiet=!quiet;setSound();
 if(phase && !quiet){
  if(audio.paused&&!audio.ended||audio.failed)playTrack(audio);
  if(voiceDue&&(voice.paused&&!voice.ended||voice.failed))playTrack(voice);
 }
});

// ---- Synthesised sound effects (Web Audio): magical opening + jingle bell ----
let actx, bus, lastJingle=0;
function audioCtx(){
 const AC=window.AudioContext||window.webkitAudioContext;
 if(!AC)return null;
 if(!actx){
  actx=new AC();
  bus=actx.createDynamicsCompressor();
  const out=actx.createGain();out.gain.value=.5;
  bus.connect(out);out.connect(actx.destination);
 }
 if(actx.state==='suspended')actx.resume();
 return actx;
}
// Rising shimmer + soft whoosh + a sparkle at the flash, timed to the seal opening.
function magicOpen(){
 if(quiet||!audioCtx())return;
 const t0=actx.currentTime+.02;
 // Whoosh: band-passed noise sweeping upward
 const len=Math.ceil(actx.sampleRate*1.4), buf=actx.createBuffer(1,len,actx.sampleRate), d=buf.getChannelData(0);
 for(let i=0;i<len;i++)d[i]=r()*2-1;
 const src=actx.createBufferSource();src.buffer=buf;
 const bp=actx.createBiquadFilter();bp.type='bandpass';bp.Q.value=2.2;
 bp.frequency.setValueAtTime(400,t0);bp.frequency.exponentialRampToValueAtTime(6000,t0+1.1);
 const wg=actx.createGain();
 wg.gain.setValueAtTime(0,t0);wg.gain.linearRampToValueAtTime(.16,t0+.5);wg.gain.exponentialRampToValueAtTime(.0001,t0+1.35);
 src.connect(bp);bp.connect(wg);wg.connect(bus);src.start(t0);src.stop(t0+1.4);
 // Shimmer: ascending pentatonic chimes (C major pentatonic, from C6)
 const notes=[1046.5,1174.7,1318.5,1568,1760,2093,2349.3,2637,3136,3520,4186];
 notes.forEach((f,i)=>{
  const t=t0+.05+i*.085+r()*.02, decay=1.1+i*.05;
  for(const [ratio,vol] of [[1,.22],[2,.1],[3.01,.05]]){
   const o=actx.createOscillator(), g=actx.createGain();
   o.type='sine';o.frequency.value=f*ratio;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.01);
   g.gain.exponentialRampToValueAtTime(.0001,t+decay/(.7+ratio*.3));
   o.connect(g);g.connect(bus);o.start(t);o.stop(t+decay+.05);
  }
 });
 // Final sparkle with the flash as the letter rises
 for(const [dt,f] of [[1.0,4186],[1.07,5274],[1.16,6272],[1.28,7040]]){
  const t=t0+dt, o=actx.createOscillator(), g=actx.createGain();
  o.type='sine';o.frequency.value=f;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.08,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+.9);
  o.connect(g);g.connect(bus);o.start(t);o.stop(t+1);
 }
}

// ---- Jingle bell: played on random taps ----
function jingle(){
 if(quiet)return;
 const now=performance.now();
 if(now-lastJingle<70)return;
 lastJingle=now;
 if(!audioCtx())return;
 const t0=actx.currentTime, hits=2+Math.floor(r()*3);
 for(let i=0;i<hits;i++){
  const t=t0+i*(.04+r()*.05), base=2100+r()*1700, decay=.45+r()*.5;
  // Inharmonic partials give the bright, metallic ring of a small bell.
  for(const [ratio,vol] of [[1,.5],[2.76,.32],[5.4,.18],[8.93,.09]]){
   const o=actx.createOscillator(), g=actx.createGain();
   o.type='sine';o.frequency.value=base*ratio*(1+(r()-.5)*.01);
   g.gain.setValueAtTime(0,t);
   g.gain.linearRampToValueAtTime(vol*(.55+.45*r()),t+.004);
   g.gain.exponentialRampToValueAtTime(.0001,t+decay/(.6+ratio*.25));
   o.connect(g);g.connect(bus);
   o.start(t);o.stop(t+decay+.05);
  }
 }
}

// ---- Open / replay sequence ----
function measure(){
 env=open.getBoundingClientRect();
 card={w:letter.offsetWidth,h:letter.offsetHeight,x:letter.offsetLeft,y:letter.offsetTop};
}
function begin(again){
 if(phase===1 || (phase===2&&!again))return;
 clearTimeout(replayTimer);clearTimeout(readyTimer);
 round++;stopVoice();audio.currentTime=0;play();magicOpen();
 voiceTimer=setTimeout(startVoice,reduce.matches?40:2000);
 phase=1;
 $('announce').textContent='';
 replay.tabIndex=-1;replay.disabled=true;
 open.setAttribute('aria-disabled','true');open.setAttribute('aria-expanded','true');open.tabIndex=-1;
 if(again){scene.classList.remove('running');letter.setAttribute('aria-hidden','true');void scene.offsetWidth;}
 const ignite=()=>{
  measure();start=performance.now();phase=1;next=0;dust.length=0;
  scene.classList.add('running');
  const onReady=()=>{
   phase=2;letter.setAttribute('aria-hidden','false');
   $('announce').textContent=letter.innerText.replace(/\s+/g,' ');
   replay.tabIndex=0;replay.disabled=false;
   if(document.activeElement!==sound && document.hasFocus())replay.focus({preventScroll:true});
  };
  readyTimer=setTimeout(onReady,reduce.matches?40:3650);
 };
 if(again&&!reduce.matches)replayTimer=setTimeout(ignite,215);else ignite();
}
open.addEventListener('click',()=>begin(false));replay.addEventListener('click',()=>begin(true));

// ---- Particle sprites & drawing helpers ----
// A glowing speck uses a single prepainted sprite so falling light stays inexpensive.
function sprite(rgb){
 const c=document.createElement('canvas');c.width=c.height=96;
 const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
 for(const [t,a] of [[0,1],[.08,.96],[.17,.5],[.34,.18],[.64,.06],[1,0]])
  g.addColorStop(t,'rgba('+rgb+','+a+')');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);return c;
}
const amber=sprite('255,164,42'),milk=sprite('255,250,193'),ice=sprite('218,237,255');
function glow(ctx,s,x,y,size){ctx.drawImage(s,x-size/2,y-size/2,size,size)}
function star(c,x,y,size,angle){
 c.save();c.translate(x,y);c.rotate(angle);
 c.beginPath();c.moveTo(0,-size);
 for(let j=0;j<4;j++){c.quadraticCurveTo(size*.065,-size*.065,size,0);c.rotate(Math.PI/2)}
 c.fill();c.restore()
}

// ---- Canvas sizing & particle setup ----
function fit(){
 const dpr=Math.min(1.5,window.devicePixelRatio||1);W=scene.clientWidth;H=scene.clientHeight;aspect=W/H;
 for(const c of [snow,magic]){c.canvas.width=Math.ceil(W*dpr);c.canvas.height=Math.ceil(H*dpr);c.setTransform(dpr,0,0,dpr,0,0)}
 measure();
 flakes=Array.from({length:Math.min(150,Math.round(36+W*H/8500))},()=>{
  const k=r()**2;
  return {x:r()*(W+80)-40,y:r()*(H+20)-10,z:k,s:.45+1.8*k,v:9+36*k,a:tau*r(),sway:5+r()*16};
 });
 motes=Array.from({length:64},()=>({a:r()*tau,b:.95+r()*.66,size:.5+r()*1.45,d:r()*tau,speed:r()*.65+.35}));
 if(reduce.matches)render(performance.now(),true)
}

// ---- Snow & ambient glow (background canvas) ----
function snowfield(t,dt){
 snow.clearRect(0,0,W,H);
 snow.fillStyle='#f2f7ff';
 for(let f of flakes){
  f.y+=f.v*dt;f.x+=dt*(f.v*.13+Math.sin(t*.7)*3);if(f.y>H+7){f.y=-8;f.x=r()*W}
  let x=f.x+Math.sin(f.a+t*.66)*f.sway;if(x>W+28)f.x=-20;
  snow.globalAlpha=(.4+f.z*.32)*(.74+.26*Math.sin(f.a+t*1.64));
  if(f.z>.86)glow(snow,ice,x,f.y,f.s*6);
  snow.beginPath();snow.arc(x,f.y,f.s,0,tau);snow.fill();
 }
 snow.globalCompositeOperation='lighter';
 const opened=phase!==0 && (t-start/1000>1.4||reduce.matches);
 const cx=opened?card.x:env.x+env.width*.5,cy=opened?card.y:env.y+env.height*.5;
 const fw=opened?card.w:env.width,fh=opened?card.h:env.height;
 for(let p of motes){
  const a=p.a+.041*t,b=p.b+.08*Math.sin(p.d+t*.68);
  const x=cx+fw*.525*Math.cos(a)*b,y=cy+fh*.552*Math.sin(a)*b;
  const flash=Math.max(0,Math.cos(t*1.6*p.speed+p.d));
  snow.globalAlpha=.28+.71*flash;
  glow(snow,amber,x,y,p.size*(6+12*flash));
  snow.fillStyle='#ffdd7b';
  if(p.size>1.52 && flash>.73)star(snow,x,y,p.size*3.3*flash,t*.24);
  else snow.fillRect(x-.6,y-.6,p.size,p.size)
 }
 snow.globalAlpha=1;snow.globalCompositeOperation='source-over';
}

// ---- Magic sparkles: bursts, comet trails, dust (foreground canvas) ----
function scatter(x,y,count,velocity,span,shiny=0.16){
 if(reduce.matches)return;
 const scale=Math.min(1,Math.max(.48,W/1000));
 for(let i=0;i<count;i++){
  const a=r()*tau,v=velocity*(.12+r()**1.45)*scale;
  dust.push({x,y,vx:v*Math.cos(a),vy:v*Math.sin(a)-velocity*.07,life:0,end:(.32+.68*r())*span,
    size:scale*(.7+r()*2.15),c:colors[Math.floor(r()*4)],tw:r()<shiny,rot:r()*4});
 }
 if(dust.length>680)dust.splice(0,dust.length-680);
}
function comet(x,y,p){
 magic.globalAlpha=p;
 glow(magic,amber,x,y,85);glow(magic,milk,x,y,32);
 magic.fillStyle='#fffbd9';star(magic,x,y,14*p,0);
}
function path(t,n){
 const x=env.x+env.width*.498,y=env.y+env.height*.56,v=clamp(t/2.1);
 const a=v*tau*1.22-.56,rad=Math.sin(v*Math.PI*.83);
 const rx=Math.min(W*.485,Math.max(env.width*.78,card.w*.73));
 const ry=Math.min(H*.443,Math.max(env.height*1.36,card.h*.568));
 return [x+n*rad*rx*Math.cos(a),y+(card.y-y)*v+n*rad*ry*Math.sin(a)];
}
function trail(time,n,dt){
 if(time<0||time>2.56)return;
 const p=clamp((2.56-time)*2.5),total=38;
 for(let j=total;j>=1;j--){
  const u=Math.min(2.1,time)-j*.011;
  if(u<0)continue;
  let [x,y]=path(u,n),[dx,dy]=path(u+.0115,n);
  magic.globalAlpha=(1-j/(total+1))*p*.95;
  magic.beginPath();magic.moveTo(x,y);magic.lineTo(dx,dy);magic.strokeStyle='#fbb548';magic.lineWidth=1.3;magic.stroke();
  magic.globalAlpha*=.37;glow(magic,amber,x,y,23)
 }
 let [x,y]=path(Math.min(2.1,time),n);
 if(time<=2.1){comet(x,y,p);scatter(x,y,Math.max(1,Math.round(dt*185)),106,.98,.11)}
}
function sparkle(t,dt){
 magic.clearRect(0,0,W,H);
 if(reduce.matches)return;
 magic.globalCompositeOperation='lighter';
 let u=t-start/1000;
 if(phase&&u>=0&&u<5.9){
  const x=env.x+env.width*.499,y=env.y+env.height*.56;
  if(next===0&&u>=.21){scatter(x,y,118,Math.min(H,780)*1.11,1.38,.17);next++}
  if(next===1&&u>=1.18){scatter(x,env.y,88,470,1.6,.11);next++}
  if(next===2&&u>=2.28){scatter(card.x,card.y-card.h*.4,85,430,1.65,.23);next++}
  if(u<.8){const intensity=Math.max(0,Math.sin(u/.8*Math.PI));magic.globalAlpha=intensity;glow(magic,milk,x,y,env.width*.86*intensity);magic.fillStyle='#fff7b4';star(magic,x,y,env.width*.29*intensity,.13+u)}
  trail(u-.22,1,dt);trail(u-.27,-1,dt);
  for(const [delay,fx,fy] of [[2.06,.79,-.304],[4.87,.24,.158]]){
   const f=(u-delay)/.88;
   if(f>0&&f<1){
    const a=card.x+card.w*fx*(f-.5),b=card.y+card.h*(fy+.015*Math.sin(f*tau));
    comet(a,b,Math.sin(f*Math.PI)*.62);scatter(a,b,1,60,.45,.05);
   }
  }
 }
 for(let j=dust.length-1;j>=0;j--){
  const s=dust[j];s.life+=dt;if(s.life>=s.end){dust.splice(j,1);continue}
  s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=Math.exp(-2.04*dt);s.vy=(s.vy+46*dt)*Math.exp(-1.74*dt);
  let f=1-s.life/s.end;
  magic.globalAlpha=f*(.76+.24*Math.abs(Math.cos(s.rot+s.life*6)));
  const size=s.size*(.5+f*.5);
  glow(magic,amber,s.x,s.y,size*9);
  magic.fillStyle=s.c;
  if(s.tw)star(magic,s.x,s.y,size*3.4,s.rot+s.life*1.43);
  else{magic.beginPath();magic.arc(s.x,s.y,size*.75,0,tau);magic.fill()}
 }
 magic.globalAlpha=1;magic.globalCompositeOperation='source-over';
}

// ---- Render loop ----
function render(now,stop){
 const dt=prev?Math.min(.06,(now-prev)/1000):0;prev=now;
 snowfield(now/1000,dt);sparkle(now/1000,dt);
 if(!stop&&!reduce.matches&&!document.hidden)frame=requestAnimationFrame(t=>render(t,false))
}
function resume(){cancelAnimationFrame(frame);prev=0;if(!document.hidden)render(performance.now(),reduce.matches)}

// ---- Input & lifecycle ----
let last=0;
scene.addEventListener('pointermove',e=>{
 if(e.timeStamp-last>28 && phase!==1){scatter(e.clientX,e.clientY,2,36,.69,.44);last=e.timeStamp}
},{passive:true});
scene.addEventListener('pointerdown',e=>{
 if(!e.target.closest('button') && phase!==1){scatter(e.clientX,e.clientY,34,182,1.08,.37);jingle()}
},{passive:true});
window.addEventListener('resize',fit);document.addEventListener('visibilitychange',resume);
if(reduce.addEventListener)reduce.addEventListener('change',resume);
fit();resume()
})();
