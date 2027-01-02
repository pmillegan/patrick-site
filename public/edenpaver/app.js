'use strict';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const header = $('.header');
const menu = $('#menu');
const links = $$('nav a');
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
const landing = $('#landing');
const articlePages = $$('.detail');
const homeTitle = document.title;
let activeArticle = null;
const selectedPage = () => articlePages.find(p=>p.id===location.hash.slice(1));
function route(){
  const previous = activeArticle;
  if (landing && articlePages.length) {
    const article = selectedPage();
    if (article || !['#contact','#detail'].includes(location.hash)) {
      activeArticle = article || null;
      landing.hidden = !!article;
      for(const p of articlePages) p.hidden = p !== article;
      document.title = article?.dataset.title || homeTitle;
      $('.skip').href = article ? '#'+article.id : '#services';
      $('.skip').textContent = article ? 'Skip to content' : 'Skip to services';
      if (article) {
        article.tabIndex=-1;
        article.focus({preventScroll:true});
        window.scrollTo({top:0,behavior:'instant'});
      } else if(previous) {
        const dest = document.getElementById(location.hash.slice(1)) || $('#home');
        dest.scrollIntoView({behavior:'instant'});
        checkScroll();
      }
    }
  } else activeArticle = articlePages[0] || null;
  if (activeArticle && previous!==activeArticle) {
    const fields = $('#estimate').elements;
    if (activeArticle.dataset.city && !fields.city.dataset.edited) fields.city.value=activeArticle.dataset.city;
    if (activeArticle.dataset.choice && !fields.service.dataset.edited) fields.service.value=activeArticle.dataset.choice;
  }
  trackSection();
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function setMenu(open) {
  header.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
$$('.phone-cta').forEach(container=>{
  const button=$('.call',container);
  const options=$('.phone-options',container);
  function setOpen(open) {
    button.setAttribute('aria-expanded',String(open));
    options.hidden=!open;
  }
  button.onclick=()=>setOpen(options.hidden);
  document.addEventListener('click',event=>{
    if(!button.contains(event.target)) setOpen(false);
  });
  container.addEventListener('focusout',event=>{
    if(event.relatedTarget && !container.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !options.hidden){
      setOpen(false);
      button.focus();
    }
  });
});
menu.onclick = () => setMenu(!header.classList.contains('open'));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) setMenu(false);
});
header.addEventListener('focusout', event => {
  if (event.relatedTarget && !header.contains(event.relatedTarget)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});
function trackSection() {
  header.classList.toggle('solid', scrollY > 42);
  let active = sections.findLastIndex(section => section && section.getBoundingClientRect().top < innerHeight * .4);
  if(activeArticle && active !== sections.length-1) active = links.findIndex(link=>link.hash==='#'+activeArticle.dataset.section);
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 5) active = sections.length - 1;
  links.forEach((link,i) => {
    if (active === i) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll',trackSection,{passive:true});
trackSection();

const scenes = $$('.scene');
const descriptions = ['Stone patio in a leafy garden','Blue tiled pool overlooking the hills','Curved gray paver driveway in progress'];
let sceneIndex = 0;
function changeScene(step) {
  sceneIndex = (sceneIndex + step + scenes.length) % scenes.length;
  const img = $('img',scenes[sceneIndex]);
  if (!img.getAttribute('src')) img.src = img.dataset.src;
  const requested = sceneIndex;
  function reveal() {
    if (requested !== sceneIndex) return;
    scenes.forEach((scene,i) => scene.classList.toggle('on', i === sceneIndex));
    $('#current').textContent = '0' + (sceneIndex + 1);
    $('.count').style.setProperty('--progress', (sceneIndex + 1) * 100 / scenes.length + '%');
    $('#scene-name').textContent = descriptions[sceneIndex];
  }
  if (img.complete) reveal();
  else img.onload = reveal;
}
$$('[data-step]').forEach(button => button.onclick = () => changeScene(Number(button.dataset.step)));
function enableSwipe(element, callback) {
  let start;
  element.addEventListener('touchstart',event => { start = event.touches.length === 1 ? event.touches[0] : null; }, {passive:true});
  element.addEventListener('touchend',event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)*1.5) callback(dx<0 ? 1 : -1);
    start = null;
  }, {passive:true});
}
if ($('.hero')) enableSwipe($('.hero'), changeScene);

const imagePath = key => typeof embedded !== 'undefined' ? embedded[key] : '/edenpaver/assets/photos/' + key + '.webp';
const altText = {
  terrace:'Stone patio with an outdoor seating area beside the pool',
  garden:'Stone paving framed by mature planting',
  decking:'Tools and decking during construction',
  waterline:'Detail of the tiled overflow edge',
  boards:'Deck boards taking shape around the empty pool',
  driveway:'Curved driveway paving in progress'
};
const services = $$('.service-list details');
services.forEach(item => item.addEventListener('toggle', () => {
  if (!item.open) return;
  services.forEach(other => { if (other !== item) other.open = false; });
  const key = item.dataset.image;
  $('#service-image').src = imagePath(key);
  $('#service-image').alt = altText[key];
}));

const projects = $('.projects');
const cards = $$('.project');
function checkScroll() {
  if(!projects) return;
  $('#earlier').disabled = projects.scrollLeft < 2;
  $('#later').disabled = projects.scrollLeft + projects.clientWidth >= projects.scrollWidth - 2;
}
function shiftProject(step) {
  const size = cards[1].offsetLeft - cards[0].offsetLeft;
  projects.scrollBy({left:step * size,behavior:reduceMotion.matches ? 'instant' : 'smooth'});
}
if(projects){
$('#earlier').onclick = () => shiftProject(-1);
$('#later').onclick = () => shiftProject(1);
projects.addEventListener('scroll',checkScroll,{passive:true});
}
window.addEventListener('resize', () => {
  if (innerWidth > 930) setMenu(false);
  checkScroll();
  trackSection();
});
checkScroll();

const lightbox = $('#lightbox');
let group = [];
let photoIndex = 0;
function showPhoto(step) {
  photoIndex = (photoIndex + step + group.length) % group.length;
  const shot=group[photoIndex], image=$('img',shot);
  $('#enlarged').src=image.src;
  $('#enlarged').alt=image.alt;
  $('#caption').textContent=shot.dataset.caption;
  $('#description').textContent=image.alt+(group.length>1?' · '+(photoIndex+1)+' / '+group.length:'');
  $('.pagination',lightbox).hidden=group.length===1;
}
$$('.shot').forEach(shot=>shot.onclick=()=>{
  group=$$('.shot').filter(el=>el.dataset.group===shot.dataset.group);
  photoIndex=group.indexOf(shot);
  showPhoto(0);
  lightbox.showModal();
});
$$('[data-photo]').forEach(button => button.onclick = () => showPhoto(Number(button.dataset.photo)));
lightbox.onkeydown = event => {
  if (event.key === 'ArrowRight') showPhoto(1);
  if (event.key === 'ArrowLeft') showPhoto(-1);
};
enableSwipe($('#enlarged'), showPhoto);
$$('dialog').forEach(dialog => {
  $('.close',dialog).onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog || (dialog.id === "draft" && sending)) return;
    const {left,right,top,bottom} = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dialog.close();
  };
});

$$('[data-compare]').forEach(panel=>{
  const slider=$('input',panel);
  const buttons=$$('button',panel);
  function position(){
    const value=Number(slider.value);
    panel.style.setProperty('--split',value+'%');
    slider.setAttribute('aria-valuetext',value+'% December 15, '+(100-value)+'% December 30');
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.position)===value)));
  }
  slider.oninput=position;
  buttons.forEach(b=>b.onclick=()=>{slider.value=b.dataset.position;position()});
  position();
});
window.addEventListener('hashchange',route);
route();
$('#year').textContent = Math.max(2027,new Date().getFullYear());

// The same form works as an offline email draft or with the optional Node inbox.
const form=$('#estimate'), draft=$('#draft');
const steps=$$('fieldset',form);
const attachments=[];
const uploader=$('#uploads');
const direct=document.body.hasAttribute('data-inbox');
const business='edenpaver6@gmail.com';
let step=0, sending=false, reviewed;
function goToStep(n) {
  step=n;
  steps.forEach((panel,i)=>panel.hidden=i!==n);
  $('#step-label').textContent='Step '+(n+1)+' of '+steps.length;
  $('progress',form).value=n+1;
  $('#back').hidden=n===0;
  $('#continue').textContent=n===steps.length-1?'Review Request':'Continue';
  $('legend',steps[n]).focus({preventScroll:true});
  form.scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'instant':'smooth'});
}
$('#back').onclick=()=>goToStep(Math.max(0,step-1));
form.oninput=event=>{
  event.target.setCustomValidity('');
  event.target.dataset.edited='true';
};
function listAttachments(){
  const region=$('#attached');
  region.replaceChildren();
  for(const item of attachments){
    const line=document.createElement('div');
    const thumb=new Image();
    thumb.alt='';
    thumb.onerror=()=>thumb.hidden=true;
    thumb.src=item.preview;
    const label=document.createElement('span');
    label.textContent=item.file.name;
    const remove=document.createElement('button');
    remove.textContent='Remove';
    remove.type='button';
    remove.setAttribute('aria-label','Remove '+item.file.name);
    remove.onclick=()=>{
      attachments.splice(attachments.indexOf(item),1);
      URL.revokeObjectURL(item.preview);
      $('#file-error').textContent='';
      listAttachments();
      uploader.focus();
    };
    line.append(thumb,label,remove);
    region.append(line);
  }
}
uploader.onchange=()=>{
  const files=Array.from(uploader.files);
  uploader.value='';
  const error=$('#file-error');
  error.textContent='';
  const all=attachments.map(a=>a.file).concat(files);
  if(all.length>4 || all.reduce((n,f)=>n+f.size,0)>12000000){
    error.textContent='Those photos weren’t added. Choose up to four photos totaling 12 MB or less.';
    return;
  }
  if(files.some(f=>!f.size || !/\.(jpe?g|png|webp|heic|heif)$/i.test(f.name) || (f.type && !/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type)))){
    error.textContent='Choose a JPG, PNG, WebP, HEIC or HEIF photo.';
    return;
  }
  for(const file of files) attachments.push({file,preview:URL.createObjectURL(file)});
  listAttachments();
};
function emailMode(){
  const files=attachments.map(item=>item.file);
  $('#send').hidden=true;
  $('#compose').hidden=!!files.length;
  $('#email-file').hidden=!files.length;
  $('#share').hidden=!(files.length && navigator.canShare?.({files}));
  $('#send-note').textContent=files.length
   ? 'Download a draft with the photos attached. Open the .eml file in a compatible mail app and send it. If your app can’t edit drafts, copy the details and attach the original photos to a new email.'
   : 'Open your email app to send this request, or copy the details into an email to Julia and Rui.';
}
form.onsubmit=event=>{
  event.preventDefault();
  for(let i=0;i<=step;i++){
    for(const field of $$('input:not([type=file]),textarea,select',steps[i])){
      if(field.required && !field.value.trim()) field.setCustomValidity('Please fill out this field.');
      if(!field.checkValidity()){
        if(i!==step) goToStep(i);
        field.reportValidity();
        return;
      }
    }
  }
  if(step<steps.length-1){goToStep(step+1);return;}
  const data=Object.fromEntries(Array.from(new FormData(form),([key,val])=>[key,val.trim()]));
  const {name,email,phone,service,city,budget,timing,details}=data;
  const body=['Hi Julia and Rui,','', 'I’d like an estimate for my project.','',
    'Project: '+service,'City: '+city,'Budget: '+budget,'Start: '+timing,'',details,'',
    name,email,phone].filter(x=>x!==undefined).join('\n').trim();
  const subject='Estimate request for '+service+' in '+city;
  reviewed={data,body,subject};
  $('#compose').href='mailto:'+business+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
  $('pre',draft).textContent=body;
  $('#attachment-summary').textContent=attachments.length?'Photos · '+attachments.map(x=>x.file.name).join(', '):'';
  $('.status',draft).textContent='';
  $('#edit').hidden=$('#copy').hidden=false;
  $('#send').hidden=!direct;
  if(!direct) emailMode();
  else {
    $('#email-file').hidden=$('#share').hidden=$('#compose').hidden=true;
    $('#send-note').textContent='Send your details and any attached photos to Eden Paver’s private estimate inbox.';
  }
  draft.showModal();
};
$('#edit').onclick=()=>draft.close();
$('#copy').onclick=async()=>{
  try{
    await navigator.clipboard.writeText(reviewed.body);
    $('.status',draft).textContent='Details copied.';
  }catch{
    window.getSelection().selectAllChildren($('pre',draft));
    $('.status',draft).textContent='Choose Copy to copy the highlighted details.';
  }
};
$('#share').onclick=async()=>{
  try{
    await navigator.share({title:reviewed.subject,text:'To '+business+'\n'+reviewed.body,files:attachments.map(item=>item.file)});
  }catch(e){
    if(e.name!=='AbortError')$('.status',draft).textContent='Sharing is unavailable. Download the email draft instead.';
  }
};
function encodeBytes(bytes){
  let str='';
  for(let i=0;i<bytes.length;i+=12000)str+=String.fromCharCode(...bytes.subarray(i,i+12000));
  return btoa(str).match(/.{1,76}/g).join('\r\n');
}
$('#email-file').onclick=async()=>{
  const button=$('#email-file');
  button.disabled=true;
  try{
    const boundary='eden_'+Date.now();
    const chunks=['X-Unsent: 1','To: '+business,'Subject: Eden Paver estimate request','MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,
      'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
      encodeBytes(new TextEncoder().encode(reviewed.body))];
    for(const [i,{file}] of attachments.entries()){
      const ext=file.name.split('.').pop().toLowerCase().replace(/^jpg$/,'jpeg');
      const fname='garden-'+(i+1)+'.'+ext;
      chunks.push('--'+boundary,'Content-Type: image/'+ext,'Content-Disposition: attachment; filename="'+fname+'"',
        'Content-Transfer-Encoding: base64','',encodeBytes(new Uint8Array(await file.arrayBuffer())));
    }
    chunks.push('--'+boundary+'--','');
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([chunks.join('\r\n')],{type:'message/rfc822'}));
    a.download='Eden-Paver-Estimate.eml';
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    $('.status',draft).textContent='Open the draft in your email app to send it. No email has been sent yet.';
  }catch{
    $('.status',draft).textContent='Couldn’t prepare the draft. Copy your details and attach the photos in your email app.';
  }finally{button.disabled=false;}
};
$('#send').onclick=async()=>{
  if(!direct||sending)return;
  sending=true;
  const status=$('.status',draft);
  status.textContent='Sending your request…';
  const buttons=$$('button',draft);
  buttons.forEach(b=>b.disabled=true);
  try{
    const payload=new FormData();
    for(const [key,val] of Object.entries(reviewed.data))payload.set(key,val);
    attachments.forEach(({file})=>payload.append('photos',file));
    const response=await fetch('/api/estimate',{method:'POST',body:payload,signal:AbortSignal.timeout(45000)});
    if(!response.ok || !(await response.json()).received)throw Error();
    form.reset();
    attachments.splice(0).forEach(item=>URL.revokeObjectURL(item.preview));
    listAttachments();
    goToStep(0);
    draft.close();
    $('#sent').hidden=false;
    $('#sent').focus();
  }catch{
    status.textContent='We couldn’t confirm delivery. Your details are still here. You can send them by email instead.';
    emailMode();
  }finally{
    buttons.forEach(b=>b.disabled=false);
    sending=false;
  }
};
draft.addEventListener('cancel',e=>{if(sending)e.preventDefault()});
