'use strict';
const VERSION='9.1.2-lab.0.2.1-dev';
const cols=['event_id','participant_id','arm','event_type','client_utc','received_utc','timezone','study_day','habit_id','seq','version','protocol_version','test','valid','source','effective_day'];
function utcDay(t0,ms){return Math.floor(ms/86400000)-Math.floor(Date.parse(t0)/86400000)}
function project(s,ms){const p={id:s.snapshot.participant_id,arm:s.snapshot.arm,day:utcDay(s.snapshot.t0,ms),habits:[],marks:{}};
 const all=[...s.snapshot.events,...s.queue.filter(q=>!s.snapshot.events.some(e=>e.event_id===q.event_id))].sort((a,b)=>a.seq-b.seq);
 for(const e of all){const day=e.study_day??utcDay(s.snapshot.t0,Date.parse(e.client_utc));if(e.event_type==='habit_created'){p.habits.push({id:e.habit_id,name:s.names[e.habit_id]||'Учебная привычка '+(p.habits.length+1),from:e.effective_day??Math.max(1,day)})}else if(e.event_type==='habit_done'||e.event_type==='habit_undone'){p.marks[day+'|'+e.habit_id]=e.event_type==='habit_done'}}return p}
function countDay(p,d){return p.habits.filter(h=>h.from<=d&&p.marks[d+'|'+h.id]).length}
function planned(p,d){return p.habits.filter(h=>h.from<=d).length}
function total(p){return Object.values(p.marks).filter(Boolean).length}
const csvVal=v=>'"'+String(v??'').replaceAll('"','""')+'"';
function toCsv(events){return '\ufeff'+[cols.join(','),...events.map(e=>cols.map(k=>csvVal(e[k])).join(','))].join('\r\n')}
if(typeof module!=='undefined')module.exports={utcDay,project,countDay,planned,total,toCsv,cols};
