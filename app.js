'use strict';
const LAB_URL='https://xysdawcesiymhduifcse.supabase.co';
const $=id=>document.getElementById(id), el=(tag,txt,cls)=>{let x=document.createElement(tag);if(txt!==undefined)x.textContent=txt;if(cls)x.className=cls;return x};
const msg=t=>$('status').textContent=t;let db,s=null,busy=false,locked=false;
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('MindGarden-Server-Lab-021-dev',1);r.onupgradeneeded=()=>r.result.createObjectStore('lab');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
function load(){return new Promise((ok,no)=>{const r=db.transaction('lab').objectStore('lab').get('state');r.onsuccess=()=>ok(r.result||null);r.onerror=()=>no(r.error)})}
function store(v){return new Promise((ok,no)=>{const t=db.transaction('lab','readwrite');if(v)t.objectStore('lab').put(v,'state');else t.objectStore('lab').delete('state');t.oncomplete=ok;t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})}
async function commit(v){await store(v);s=v}
function clock(){return Date.now()+s.offset}
// BUG-001: classify RPC failures without changing synchronization.
class RpcError extends Error {
  constructor(kind, message, status = null) {
    super(message);
    this.name = 'RpcError';
    this.kind = kind;
    this.status = status;
  }
}
function rpcTransportError(e) {
  if (e?.name === 'TimeoutError') {
    return new RpcError('timeout', 'Сервер не ответил вовремя. Результат запроса не подтверждён');
  }
  if (e?.name === 'AbortError') {
    return new RpcError('aborted', 'Запрос прерван. Результат запроса не подтверждён');
  }
  if (navigator.onLine === false) {
    return new RpcError('offline', 'По данным браузера сеть недоступна. Проверьте подключение к интернету');
  }
  return new RpcError('network', 'Не удалось получить ответ от сервера. Проверьте соединение. Результат запроса не подтверждён');
}
function rpcHttpError(status, body) {
  const known = {
    INVALID_CODE: 'Код приглашения не принят',
    INVALID_CODE_OR_CONSENT: 'Проверьте код приглашения и согласие на технический тест',
    INVALID_CODE_OR_WITHDRAWN: 'Код не принят или участие отозвано',
    WITHDRAWN: 'Участие отозвано',
    COHORT_FULL: 'Нет свободных экспериментальных мест',
    INVALID_PAYLOAD: 'Сервер отклонил данные события',
    INVALID_EVENT: 'Сервер отклонил событие',
    EVENT_CONFLICT: 'Конфликт идентификатора события',
    SEQ_CONFLICT: 'Конфликт последовательности событий',
    INVALID_DAY_OR_TIME: 'Сервер отклонил дату или время события',
    TIME_ORDER: 'Нарушена последовательность времени событий',
    HABIT_LIMIT_OR_DUPLICATE: 'Достигнут предел привычек или привычка уже существует',
    HABIT_OR_DAY_INVALID: 'Привычка или день не подходят для этого действия',
    MARK_CONFLICT: 'Конфликт отметки привычки'
  };
  const code = body?.message;
  let message = 'Сервер отклонил запрос';
  let suffix = '';
  if (status === 401) message = 'Ошибка авторизации запроса. Проверьте публичный ключ подключения';
  else if (status === 403) message = 'Сервер запретил доступ';
  else if (status === 429) message = 'Слишком много запросов. Повторите позже';
  else if (status >= 500) message = 'Ошибка сервера. Результат запроса не подтверждён';
  else if (typeof code === 'string' && Object.hasOwn(known, code)) {
    message = known[code];
    suffix = ' / ' + code;
  }
  return new RpcError('http', 'HTTP ' + status + suffix + ' — ' + message, status);
}
async function rpc(cfg,name,args) {
  if (cfg.url !== LAB_URL) throw Error('Разрешён только тестовый сервер 0.2.1');
  const options = {method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify(args),cache:'no-store',signal:AbortSignal.timeout(15000)};
  let r;
  try { r = await fetch(cfg.url+'/rest/v1/rpc/'+name, options); }
  catch (e) { throw rpcTransportError(e); }
  let j;
  try { j = await r.json(); }
  catch (e) {
    if (['TimeoutError','AbortError','TypeError'].includes(e?.name)) throw rpcTransportError(e);
    if (!r.ok) throw rpcHttpError(r.status, null);
    throw new RpcError('response', 'HTTP '+r.status+' — Сервер вернул некорректный ответ. Результат запроса не подтверждён',r.status);
  }
  if (!r.ok) throw rpcHttpError(r.status,j);
  return j;
}
function config(){const url=$('url').value.trim().replace(/\/$/,'');const key=$('apiKey').value.trim(),code=$('code').value.trim();if(url!==LAB_URL||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||!/^[0-9a-f-]{36}:[0-9a-f-]{36}$/i.test(code))throw Error('Проверьте URL, публичный ключ и закрытый код.');return {url,key,code}}
function refreshSnapshot(v,snap){if(!snap||snap.test!==1||!['A','B'].includes(snap.arm)||!Array.isArray(snap.events))throw Error('Некорректный ответ сервера');if(v.snapshot&&(v.snapshot.participant_id!==snap.participant_id||v.snapshot.arm!==snap.arm))throw Error('Конфликт профиля');v.snapshot=snap;v.offset=Date.parse(snap.server_utc)-Date.now();if(!Number.isFinite(v.offset))throw Error('Ошибка времени сервера');return v}
function render(){const ready=!!s;$('setup').hidden=ready;$('app').hidden=!ready;if(!ready)return;const p=project(s,clock());$('profile').textContent=p.id+' · '+p.arm;$('dayLabel').textContent='D'+p.day+' · UTC';visual(p);$('total').textContent='Всего выполнено: '+total(p);$('queue').textContent='Ожидает отправки: '+s.queue.length+' · подтверждено сервером: '+s.snapshot.events.length;$('daily').textContent=countDay(p,p.day)+' / '+planned(p,p.day);$('habits').replaceChildren();for(const h of p.habits){const k=p.day+'|'+h.id;const r=el('div',undefined,'habit'),b=el('button',p.marks[k]?'Отменить':'Отметить','secondary');b.disabled=busy||p.day<1||p.day>30||h.from>p.day;b.onclick=()=>add(p.marks[k]?'habit_undone':'habit_done',h.id,undefined,p.day);r.append(el('span',h.name),b);$('habits').append(r)}$('addButton').disabled=busy||p.habits.length>=3||p.day<0||p.day>30;$('habitInput').disabled=$('addButton').disabled;$('history').replaceChildren();for(let d=1;d<=30;d++)$('history').append(el('div','D'+d+' · '+countDay(p,d)+'/'+planned(p,d),'day'+(countDay(p,d)?' active':'')+(p.day===d?' current':'')));for(const k of ['sync','logout','withdraw'])$(k).disabled=busy}
async function run(fn){if(busy||!locked)return;busy=true;render();try{await fn()}catch(e){msg('Операция не завершена: '+e.message+'; проверьте состояние.')}finally{busy=false;render()}}
async function synchronize(){while(s.queue.length){const q=s.queue[0];const r=await rpc(s.cfg,'mg_event',{p_code:s.cfg.code,p_event:q});if(r.ack!==q.event_id)throw Error('Нет подтверждения ID');const next=refreshSnapshot(structuredClone(s),r.state);if(!next.snapshot.events.some(e=>e.event_id===q.event_id))throw Error('Событие отсутствует в состоянии');next.queue.shift();await commit(next)}const snap=await rpc(s.cfg,'mg_state',{p_code:s.cfg.code});await commit(refreshSnapshot(structuredClone(s),snap));msg('Синхронизация завершена. Все события подтверждены.')}
async function add(type,id,name,expectedDay){await run(async()=>{const p=project(s,clock());if(p.day!==expectedDay)throw Error('День изменился: повторите после обновления');const v=structuredClone(s),max=Math.max(0,...v.snapshot.events.map(e=>e.seq),...v.queue.map(e=>e.seq));if(max>=500)throw Error('Достигнут предел учебных событий');const stamp=new Date(Math.max(clock(),Date.parse(v.snapshot.t0),...v.queue.map(e=>Date.parse(e.client_utc)),...v.snapshot.events.map(e=>Date.parse(e.client_utc)))).toISOString();if(utcDay(v.snapshot.t0,Date.parse(stamp))!==p.day)throw Error('Конфликт времени');if(name)v.names[id]=name;v.queue.push({event_id:crypto.randomUUID(),habit_id:id,seq:max+1,event_type:type,client_utc:stamp,test:1});await commit(v);$('habitInput').value='';msg('Сохранено локально. Ожидается синхронизация.');if(navigator.onLine)await synchronize()})}
$('connect').onsubmit=e=>{e.preventDefault();run(async()=>{const cfg=config();const snap=await rpc(cfg,'mg_enroll',{p_code:cfg.code,p_consent:$('consent').checked});await commit(refreshSnapshot({cfg,snapshot:null,queue:[],names:{},offset:0},snap));$('code').value='';msg('Тестовый профиль подключён. Группа назначена сервером.')})};
$('addHabit').onsubmit=e=>{e.preventDefault();const n=$('habitInput').value.trim();if(n&&s)add('habit_created',crypto.randomUUID(),n,project(s,clock()).day)};
$('sync').onclick=()=>run(synchronize);window.addEventListener('online',()=>{if(s)run(synchronize)});
$('logout').onclick=()=>run(async()=>{if(s.queue.length)throw Error('Сначала отправьте очередь.');if(!confirm('Сменить профиль? Локальные названия привычек исчезнут. Серверные события сохранятся.'))return;await commit(null);msg('Профиль закрыт. Для восстановления нужен прежний код.')});
$('withdraw').onclick=()=>run(async()=>{if(!confirm('Отозвать код и удалить серверные события данного тестового профиля?'))return;const r=await rpc(s.cfg,'mg_withdraw',{p_code:s.cfg.code});if(r.withdrawn!==true)throw Error('Нет подтверждения удаления');await commit(null);msg('Сервер подтвердил отзыв и удаление событий. Локальный профиль очищен.')});
function download(name,data,type){const u=URL.createObjectURL(new Blob([data],{type})),a=el('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('exportCsv').onclick=()=>download('MG_021_DEV_TEST_events.csv',toCsv(s.snapshot.events),'text/csv;charset=utf-8');$('exportJson').onclick=()=>download('MG_021_DEV_TEST_events.json',JSON.stringify({test_only:true,version:VERSION,events:s.snapshot.events},null,2),'application/json');
async function start(){try{db=await openDB();s=await load();locked=true;render();msg('Готово. Только тестовые данные.');if('serviceWorker'in navigator){try{await navigator.serviceWorker.register('./sw.js');$('footer').textContent+=' · Service Worker зарегистрирован'}catch{$('footer').textContent+=' · офлайн-кэш не подтверждён'}}if(s&&navigator.onLine)run(synchronize);setInterval(()=>{if(!busy&&s)render()},30000)}catch(e){msg('Ошибка запуска: '+e.message)}}
if(navigator.locks){navigator.locks.request('mg-server-lab-021-dev',{ifAvailable:true},async lock=>{if(!lock){msg('Откройте только одну вкладку MindGarden 0.2.1-dev.');$('connect').querySelector('button').disabled=true;return}await start();await new Promise(()=>{})})}else{msg('Web Locks недоступен. Используйте актуальный Chrome.');$('connect').querySelector('button').disabled=true}
