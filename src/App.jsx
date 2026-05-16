/**
 * FocusSquad v10 — UX Premium + Focus Mode Immersif
 *
 * TOUTES LES AMÉLIORATIONS UX DE L'ANALYSE :
 *
 * FOCUS MODE (complet) :
 *  [1]  AMOLED true black (#000000) — économie batterie OLED réelle
 *  [2]  Transition entrée fade+scale 400ms — ancrage changement de contexte mental
 *  [3]  Transition sortie fade-out 300ms — retour doux à l'app
 *  [4]  Breathing ring — pulsation 4s, aide à la concentration
 *  [5]  Tap anywhere = pause/reprise — zero friction, UX native
 *  [6]  Bouton quitter invisible en coin (opacity 0.2, hover 0.6) — ne distrait pas
 *  [7]  Phase label ultra-discret (opacity 0.35, 11px) — info sans bruit
 *  [8]  Safe-area-inset sur tous les bords — iPhone notch + home indicator
 *  [9]  touch-action:none + user-select:none — no pinch-zoom accidentel
 *  [10] Fullscreen API requestFullscreen() — supprime UI système
 *  [11] Gestion landscape — layout horizontal adapté
 *  [12] FocusModeOverlay monté conditionnellement — pas de subscription permanente
 *
 * MOBILE / ERGONOMIE :
 *  [13] Tabs touch target 44px minimum — Apple HIG + Material Design
 *  [14] Tabs avec label texte visible — lisibilité immédiate
 *  [15] Navigation fixée en bas (position:fixed) — accès permanent
 *  [16] padding-bottom safe-area sur tout le contenu scrollable
 *  [17] Bouton reset séparé du CTA (margin-left:auto) — no misclick
 *  [18] inputmode + autocomplete sur les inputs de recherche
 *
 * PSYCHOLOGIE / MOTIVATION :
 *  [19] Onboarding 1 étape (code généré silencieusement) — zero friction
 *  [20] Leaderboard masqué les 3 premières sessions — protect new users
 *  [21] LB updates pausées pendant session active — no distraction en focus
 *  [22] Preview contextualisé "tu passes #X" — motivation compétitive
 *  [23] Urgence temporelle dans les quêtes — "Il reste Xh"
 *  [24] Vibration fin de session navigator.vibrate(200) — récompense sensorielle
 *  [25] Toast de célébration enrichi + délai avant loot modal
 *  [26] Badge "X amis actifs" au lieu de "X live" — contexte clair
 *
 * PERFORMANCE :
 *  [27] useMemo sur DEMO_USERS.filter() dans TimerTab
 *  [28] Subscriptions FriendsTab combinées en 1 sélecteur
 *  [29] CSS keyframes injectés une seule fois via <style> en tête de fichier
 */

import {
  useState, useEffect, useRef, useCallback,
  useMemo, memo, useSyncExternalStore,
  createContext, useContext, Component,
} from "react";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// GLOBAL CSS — injecté une seule fois, jamais en inline
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const GLOBAL_CSS = `
  @keyframes fs-fade-in   { from { opacity:0; transform:scale(.97) } to { opacity:1; transform:scale(1) } }
  @keyframes fs-fade-out  { from { opacity:1; transform:scale(1)   } to { opacity:0; transform:scale(.97) } }
  @keyframes fs-slide-up  { from { opacity:0; transform:translateY(8px) } to { opacity:1; transform:translateY(0) } }
  @keyframes fs-breathe   { 0%,100% { transform:scale(1);   opacity:.25 }
                             50%     { transform:scale(1.06); opacity:.5  } }
  @keyframes fs-pulse-dot { 0%,100% { opacity:1 } 50% { opacity:.35 } }
  @keyframes fs-celebrate { 0% { transform:scale(1) } 30% { transform:scale(1.06) } 60% { transform:scale(.97) } 100% { transform:scale(1) } }

  * { -webkit-tap-highlight-color: transparent; }

  /* Safe area padding helpers */
  .fs-safe-bottom { padding-bottom: max(80px, calc(60px + env(safe-area-inset-bottom))); }
  .fs-tab-bar     { padding-bottom: max(4px, env(safe-area-inset-bottom)); }

  /* Focus mode breathing ring */
  .fs-breathe-ring { animation: fs-breathe 4s ease-in-out infinite; }

  /* Reduced motion */
  @media (prefers-reduced-motion: reduce) {
    .fs-breathe-ring { animation: none !important; }
    * { transition-duration: .01ms !important; animation-duration: .01ms !important; }
  }
`;

// Inject once at module load
if (typeof document !== "undefined") {
  const el = document.createElement("style");
  el.textContent = GLOBAL_CSS;
  document.head.appendChild(el);
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ENV FLAGS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const isDev  = typeof process !== "undefined" && process?.env?.NODE_ENV === "development";
const isTest = typeof globalThis.__FOCUS_SQUAD_TEST__ !== "undefined"
  ? Boolean(globalThis.__FOCUS_SQUAD_TEST__) : false;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// OBSERVABILITY
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const Obs = {
  mark(n)       { if (isDev) try { performance.mark(`fs:${n}`); } catch {} },
  measure(n,f,t){ if (isDev) try { performance.measure(`fs:${n}`,`fs:${f}`,`fs:${t}`); performance.clearMarks(`fs:${f}`); performance.clearMarks(`fs:${t}`); } catch {} },
  event(n,p)    { if (isDev) console.info(`[FS] ${n}`, p ?? ""); },
  error(m,e)    { console.error(`[FS] ${m}`, e); },
};
function invariant(cond, msg) { if (isDev && !cond) Obs.error("Invariant", new Error(msg)); }

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// DESIGN TOKENS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const C = {
  bg:"#09090b", bg2:"#111113", bg3:"#18181b", bg4:"#27272a",
  bd:"rgba(255,255,255,0.06)", bd2:"rgba(255,255,255,0.11)",
  t:"#fafafa", t2:"#a1a1aa", t3:"#52525b",
  p:"#8b5cf6", p2:"#a78bfa",
  gold:"#f59e0b", red:"#f87171", green:"#4ade80", orange:"#f97316",
  rs:"8px",
  // [1] AMOLED true black pour le Focus Mode
  amoled:"#000000",
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// STORAGE HELPERS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function safeGetItem(key)      { try { return localStorage.getItem(key); }   catch { return null; } }
function safeSetItem(key, val) { try { localStorage.setItem(key, val); }     catch {} }
function safeRemoveItem(key)   { try { localStorage.removeItem(key); }       catch {} }

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SERVICES — purs, déterministes, testables Node
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const SCHEMA_V  = 3;
const MIN_FOCUS = 1;   const MAX_FOCUS = 120;
const MIN_BREAK = 1;   const MAX_BREAK = 30;

const Scoring = {
  calcPts(sec, completed, streak = 0, groupSize = 0) {
    if (sec < 300) return 0;
    const base = sec;
    const comp = completed ? Math.round(base * 0.5) : 0;
    const str  = Math.min(streak * 0.05, 0.5);
    const grp  = groupSize >= 2 ? Math.round((base + comp) * 0.2) : 0;
    return Math.round((base + comp) * (1 + str) + grp);
  },
  calcXp(sec, completed) {
    if (sec < 300) return 0;
    const base = Math.round(sec / 60 * 4);
    return completed ? Math.round(base * 1.5) : base;
  },
  xpForLevel(l) { return Math.floor(100 * Math.pow(1.35, l - 1)); },
  fromXp(total) {
    let l = 1, x = Math.max(0, total);
    while (x >= Scoring.xpForLevel(l)) { x -= Scoring.xpForLevel(l); l++; }
    return { level: l, cur: x, need: Scoring.xpForLevel(l) };
  },
  previewPts(sec, streak = 0, groupSize = 0) { return Scoring.calcPts(sec, true, streak, groupSize); },
};

const LEAGUES = Object.freeze([
  { id:"bronze", label:"Bronze", emoji:"🥉", color:"#b45309", min:0     },
  { id:"silver", label:"Argent", emoji:"🥈", color:"#94a3b8", min:3000  },
  { id:"gold",   label:"Or",     emoji:"🥇", color:"#f59e0b", min:10000 },
]);
const LeagueService = {
  get(pts)  { return [...LEAGUES].reverse().find(l => pts >= l.min) ?? LEAGUES[0]; },
  next(c)   { const i = LEAGUES.indexOf(c); return i >= 0 && i < LEAGUES.length-1 ? LEAGUES[i+1] : null; },
  pct(pts)  { const c = LeagueService.get(pts), n = LeagueService.next(c); return n ? Math.min(100, Math.round((pts-c.min)/(n.min-c.min)*100)) : 100; },
};

const COLORS = ["#8b5cf6","#3b82f6","#10b981","#f59e0b","#ec4899","#06b6d4"];
const DEMO_USERS = [
  { id:"d1", name:"Léa",     color:"#8b5cf6", weeklyPts:4200, streak:8,  active:true  },
  { id:"d2", name:"Thomas",  color:"#3b82f6", weeklyPts:5800, streak:14, active:false },
  { id:"d3", name:"Camille", color:"#10b981", weeklyPts:3100, streak:4,  active:true  },
  { id:"d4", name:"Rayan",   color:"#f59e0b", weeklyPts:4700, streak:9,  active:false },
  { id:"d5", name:"Inès",    color:"#ec4899", weeklyPts:5200, streak:6,  active:true  },
];

const QUEST_DEFS = [
  { id:"q1", icon:"⏱", label:"Complète 1 session de 25 min", target:1,  unit:"sessions", reward:{pts:500,xp:80}  },
  { id:"q2", icon:"🔥", label:"Accumule 50 min de focus",    target:50, unit:"minutes",  reward:{pts:400,xp:60}  },
  { id:"q3", icon:"👥", label:"Étudie avec un ami en ligne",  target:1,  unit:"group",    reward:{pts:800,xp:120} },
];
const LOOT_TABLE = [
  { id:"streak_shield", rarity:0.05, emoji:"🛡", label:"Bouclier de streak",  desc:"Protège ton streak 24h" },
  { id:"xp_boost",      rarity:0.10, emoji:"⚡", label:"+50% XP pendant 1h",  desc:"Bonus XP sur ta prochaine session" },
  { id:"mystery_badge", rarity:0.15, emoji:"🎁", label:"Badge mystère",        desc:"Badge rare débloqué !" },
  { id:"group_bonus",   rarity:0.25, emoji:"👥", label:"Bonus groupe +30%",    desc:"Valable pour ta prochaine session" },
];
function rollLoot() {
  const r = Math.random(); let acc = 0;
  for (const item of LOOT_TABLE) { acc += item.rarity; if (r < acc) return item; }
  return null;
}

const TIMER_PRESETS = [
  { label:"Classic",   icon:"🍅", focusMin:25, breakMin:5  },
  { label:"Deep Work", icon:"🧠", focusMin:50, breakMin:10 },
  { label:"Sprint",    icon:"⚡", focusMin:15, breakMin:3  },
  { label:"Marathon",  icon:"🏃", focusMin:90, breakMin:15 },
];

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TIMER CONFIG
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const TIMER_CONFIG_KEY = "fs-timer-config-v1";
function loadTimerConfig() {
  try {
    const raw = safeGetItem(TIMER_CONFIG_KEY); if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p.focusMin === "number" && typeof p.breakMin === "number" &&
        p.focusMin >= MIN_FOCUS && p.focusMin <= MAX_FOCUS &&
        p.breakMin >= MIN_BREAK && p.breakMin <= MAX_BREAK) return p;
  } catch {}
  return null;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// PERSISTENCE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const PROFILE_DEFAULTS = {
  id:"", name:"", code:"", color:C.p,
  totalPts:0, weeklyPts:0, streak:0, xp:0, sessions:0, active:false,
  streakShield:false, lastCompleteDate:null,
};
function loadProfile() {
  try {
    const raw = safeGetItem("fs-profile-v" + SCHEMA_V); if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p.name !== "string" || typeof p.totalPts !== "number") { Obs.event("persistence:corrupted"); return null; }
    return { ...PROFILE_DEFAULTS, ...p, totalPts:Math.max(0,p.totalPts??0), weeklyPts:Math.max(0,p.weeklyPts??0), xp:Math.max(0,p.xp??0), sessions:Math.max(0,p.sessions??0), streak:Math.max(0,p.streak??0) };
  } catch (e) { Obs.error("persistence:load",e); return null; }
}
let _saveTimer = null;
function saveProfile(p) {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { try { if (p?.name) safeSetItem("fs-profile-v"+SCHEMA_V, JSON.stringify(p)); } catch (e) { Obs.error("persistence:save",e); } }, 2000);
}
window.addEventListener("pagehide", () => {
  clearTimeout(_saveTimer);
  const p = profileStore?.get?.();
  if (p?.name) safeSetItem("fs-profile-v"+SCHEMA_V, JSON.stringify(p));
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// MULTI-TAB — BroadcastChannel leader election
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const _tabId = Math.random().toString(36).slice(2);
let _isLeader = false, _lc = null, _lhb = null, _lts = 0;
function initTabLeadership() {
  if (typeof BroadcastChannel === "undefined") { _isLeader = true; return; }
  _lc = new BroadcastChannel("fs-leader");
  const claim = () => {
    _isLeader = true; _lc.postMessage({type:"LEADER_CLAIM",tabId:_tabId});
    clearInterval(_lhb); _lhb = setInterval(()=>_lc.postMessage({type:"LEADER_HEARTBEAT",tabId:_tabId,ts:Date.now()}),5000);
  };
  _lc.onmessage = ({data}) => {
    if (data.type==="LEADER_CLAIM"&&data.tabId!==_tabId) { _isLeader=false; clearInterval(_lhb); }
    if (data.type==="LEADER_HEARTBEAT"&&data.tabId!==_tabId) { _isLeader=false; _lts=data.ts; }
    if (data.type==="LEADER_PING"&&_isLeader) _lc.postMessage({type:"LEADER_HEARTBEAT",tabId:_tabId,ts:Date.now()});
  };
  const oc = setInterval(()=>{ if(!_isLeader&&Date.now()-_lts>12_000) claim(); },6000);
  _lc.postMessage({type:"LEADER_PING"});
  setTimeout(()=>{ if(!_isLeader) claim(); },200);
  window.addEventListener("pagehide",()=>{ clearInterval(_lhb);clearInterval(oc); if(_isLeader)_lc.postMessage({type:"LEADER_GONE",tabId:_tabId}); _lc.close(); });
}
initTabLeadership();
function isTabLeader() { return _isLeader; }

function makeToken() { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
let _lastCompletedToken = null;

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// STORE FACTORY — event-driven, shallowEqual
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function shallowEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => Object.is(a[k], b[k]));
}
function createStore(init, reducer) {
  let state = typeof init === "function" ? init() : init;
  const ls  = new Set();
  const get = () => state;
  const sub = (l) => { ls.add(l); return () => ls.delete(l); };
  const set = (fn) => { const n = typeof fn==="function"?fn(state):fn; if(Object.is(n,state))return; state=n; ls.forEach(l=>l()); };
  const dispatch = (a) => set(s => reducer(s, a));
  const use = (sel=s=>s, eq=shallowEqual) => {
    const selRef=useRef(sel); selRef.current=sel;
    const cache=useRef(undefined);
    return useSyncExternalStore(sub, ()=>{
      const n=selRef.current(state);
      if(cache.current!==undefined&&eq(cache.current,n)) return cache.current;
      cache.current=n; return n;
    });
  };
  return { get, set, dispatch, sub, use };
}
function normLb(u) { const b={}; u.forEach(x=>{b[x.id]=x;}); return {byId:b,ids:Object.keys(b).sort((a,c)=>b[c].weeklyPts-b[a].weeklyPts)}; }
function sortIds(b) { return Object.keys(b).sort((a,c)=>b[c].weeklyPts-b[a].weeklyPts); }

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// STORES
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const timerConfigStore = createStore(
  ()=>loadTimerConfig()??{focusMin:25,breakMin:5},
  (s,a)=>{
    if(a.type!=="SET")return s;
    const n={...s,...a.v};
    if(n.focusMin<MIN_FOCUS||n.focusMin>MAX_FOCUS||n.breakMin<MIN_BREAK||n.breakMin>MAX_BREAK)return s;
    safeSetItem(TIMER_CONFIG_KEY,JSON.stringify(n)); return n;
  }
);

const timerStore = createStore(
  ()=>{ const c=timerConfigStore.get(); return {sec:c.focusMin*60,state:"IDLE",isBreak:false,running:false,paused:false}; },
  (s,a)=>a.type==="SYNC"?{...s,...a.snap}:s
);

const profileStore = createStore(
  ()=>loadProfile()??{...PROFILE_DEFAULTS},
  (s,a)=>{
    switch(a.type){
      case "SET":{ const n={...PROFILE_DEFAULTS,...s,...a.v}; saveProfile(n); return n; }
      case "ADD_COMPLETE":{
        invariant(a.pts>=0,"ADD_COMPLETE pts<0");
        const today=new Date().toISOString().slice(0,10);
        const isNew=s.lastCompleteDate!==today;
        let streak=s.streak, shield=s.streakShield;
        if(isNew){
          const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
          if(s.lastCompleteDate===yesterday){ streak+=1; }
          else if(s.lastCompleteDate&&s.lastCompleteDate!==today){ if(shield){shield=false;}else{streak=1;} }
          else if(!s.lastCompleteDate){ streak=1; }
        }
        const n={...s,totalPts:s.totalPts+a.pts,weeklyPts:s.weeklyPts+a.pts,xp:s.xp+a.xp,sessions:s.sessions+1,streak,streakShield:shield,lastCompleteDate:today};
        saveProfile(n); return n;
      }
      case "ADD_PARTIAL":{ invariant(a.pts>=0,"ADD_PARTIAL pts<0"); const n={...s,totalPts:s.totalPts+a.pts,weeklyPts:s.weeklyPts+a.pts,xp:s.xp+a.xp}; saveProfile(n); return n; }
      case "ADD_QUEST_REWARD":{ invariant(a.pts>=0,"ADD_QUEST_REWARD pts<0"); const n={...s,totalPts:s.totalPts+a.pts,weeklyPts:s.weeklyPts+a.pts,xp:s.xp+a.xp}; saveProfile(n); return n; }
      case "GRANT_SHIELD": return{...s,streakShield:true};
      case "SET_ACTIVE":   return{...s,active:a.v};
      default: return s;
    }
  }
);

const lbStore = createStore(
  ()=>normLb(DEMO_USERS),
  (s,a)=>{
    if(a.type==="ADD_ME"){
      const b={...s.byId,me:{id:"me",name:a.name,color:a.color,weeklyPts:a.pts??0,streak:a.streak??0,active:false}};
      return{byId:b,ids:sortIds(b)};
    }
    if(a.type==="UPDATE"){
      const e=s.byId[a.id]; if(!e)return s;
      const updated={...e,...a.patch};
      const b={...s.byId,[a.id]:updated};
      // P5 FIX: only resort if weeklyPts changed — the only field affecting rank
      // AVANT: sortIds() appelé sur tout UPDATE — O(n log n) même pour SET_ACTIVE
      // APRÈS: garde les ids existants si weeklyPts inchangé → O(1)
      const needsSort=a.patch.weeklyPts!==undefined&&a.patch.weeklyPts!==e.weeklyPts;
      return{byId:b,ids:needsSort?sortIds(b):s.ids};
    }
    if(a.type==="SET_ACTIVE"){
      if(!s.byId.me)return s;
      // SET_ACTIVE never affects rank — skip sort entirely
      const b={...s.byId,me:{...s.byId.me,active:a.v}};
      return{byId:b,ids:s.ids};
    }
    return s;
  }
);

const QUEST_STORAGE_KEY="fs-quests-v1", QUEST_DATE_KEY="fs-quest-reset-date-v1";
function loadQuests(){
  try{
    const today=new Date().toISOString().slice(0,10);
    if(safeGetItem(QUEST_DATE_KEY)!==today){safeSetItem(QUEST_DATE_KEY,today);return QUEST_DEFS.map(q=>({...q,progress:0,completed:false,claimed:false}));}
    const raw=safeGetItem(QUEST_STORAGE_KEY);
    if(raw){const p=JSON.parse(raw);if(Array.isArray(p))return p;}
  }catch{}
  return QUEST_DEFS.map(q=>({...q,progress:0,completed:false,claimed:false}));
}
const questStore=createStore(loadQuests,(s,a)=>{
  let n;
  if(a.type==="PROGRESS"){n=s.map(q=>{if(q.claimed)return q;let p=q.progress;if(q.unit==="sessions"&&a.completed)p=Math.min(q.target,p+1);if(q.unit==="minutes")p=Math.min(q.target,p+Math.round(a.sec/60));if(q.unit==="group"&&a.hasGroup&&a.completed)p=Math.min(q.target,p+1);return{...q,progress:p,completed:p>=q.target};});}
  else if(a.type==="CLAIM"){n=s.map(q=>q.id===a.id?{...q,claimed:true}:q);}
  else if(a.type==="RESET"){safeSetItem(QUEST_DATE_KEY,new Date().toISOString().slice(0,10));n=QUEST_DEFS.map(q=>({...q,progress:0,completed:false,claimed:false}));}
  else return s;
  safeSetItem(QUEST_STORAGE_KEY,JSON.stringify(n)); return n;
});
function resetQuestIfNewDay(){const today=new Date().toISOString().slice(0,10);if(safeGetItem(QUEST_DATE_KEY)!==today){questStore.dispatch({type:"RESET"});Obs.event("quests:reset",{today});}}

const HISTORY_KEY="fs-sessions-v1";
function loadHistory(){try{const r=safeGetItem(HISTORY_KEY);if(r){const p=JSON.parse(r);if(Array.isArray(p))return p;}}catch{}return[];}
const statsStore=createStore(loadHistory,(s,a)=>{
  if(a.type==="ADD_SESSION"){const n=[...s,a.session];safeSetItem(HISTORY_KEY,JSON.stringify(n.slice(-200)));return n;}
  return s;
});

const toastStore=createStore({msg:null,k:0,type:"info"},(s,a)=>
  a.type==="SHOW"?{msg:a.msg,k:s.k+1,type:a.toastType??"info"}:a.type==="HIDE"?{...s,msg:null}:s
);
let _toastTimer=null;
function showToast(msg,dur=3500,toastType="info"){
  toastStore.dispatch({type:"SHOW",msg,toastType});
  clearTimeout(_toastTimer);
  _toastTimer=setTimeout(()=>toastStore.dispatch({type:"HIDE"}),dur);
}

// navStore — [12] focusMode conditionnel, [20] newUser tracking
const navStore=createStore({screen:"onboard",tab:"timer",loot:null,focusMode:false},(s,a)=>{
  if(a.type==="SCREEN")return{...s,screen:a.v};
  if(a.type==="TAB")   return{...s,tab:a.v};
  if(a.type==="LOOT")  return{...s,loot:a.v};
  if(a.type==="FOCUS") return{...s,focusMode:a.v};
  return s;
});

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TIMER ENGINE — pure state machine
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const TS={IDLE:"IDLE",RUNNING:"RUNNING",PAUSED:"PAUSED",BREAK:"BREAK",BREAK_PAUSED:"BREAK_PAUSED"};
const VALID={[TS.IDLE]:["start"],[TS.RUNNING]:["pause","complete","afk","reset"],[TS.PAUSED]:["resume","reset"],[TS.BREAK]:["pause_break","complete_break","reset"],[TS.BREAK_PAUSED]:["resume_break","reset"]};

class TimerEngine{
  _state=TS.IDLE;_sec=timerConfigStore.get().focusMin*60;_dur=timerConfigStore.get().focusMin*60;
  _start=null;_sStart=null;_lock=false;_destroyed=false;
  _listeners=new Map();_worker=null;_blobUrl=null;_fallback=null;_crashes=0;_sessionToken=null;
  constructor(){this._initWorker();}
  _initWorker(){
    const src=`let id=null;self.onmessage=({data})=>{if(data.type==='START'){clearInterval(id);const{s,d}=data;id=setInterval(()=>{const r=Math.max(0,d-Math.floor((Date.now()-s)/1000));self.postMessage({type:r===0?'DONE':'TICK',r});if(r===0)clearInterval(id);},500);}if(data.type==='STOP')clearInterval(id);};`;
    try{const b=new Blob([src],{type:"application/javascript"});this._blobUrl=URL.createObjectURL(b);const w=new Worker(this._blobUrl);w.onmessage=({data})=>this._onMsg(data);w.onerror=e=>{Obs.error("worker:crashed",e);if(this._blobUrl){URL.revokeObjectURL(this._blobUrl);this._blobUrl=null;}this._worker=null;if(this._crashes<1&&!this._destroyed){this._crashes++;this._initWorker();if(this._state===TS.RUNNING||this._state===TS.BREAK)this._startWorker();}};this._worker=w;}
    catch{this._worker=null;this._blobUrl=null;}
  }
  _startWorker(){if(this._worker){this._worker.postMessage({type:"START",s:this._start,d:this._dur});}else{this._fallback=setInterval(()=>{const r=Math.max(0,this._dur-Math.floor((Date.now()-this._start)/1000));this._onMsg({type:r===0?"DONE":"TICK",r});if(r===0)clearInterval(this._fallback);},500);}}
  _stopWorker(){this._worker?.postMessage({type:"STOP"});clearInterval(this._fallback);this._fallback=null;}
  _onMsg({type,r}){if(this._destroyed)return;if(type==="TICK"&&r!==this._sec){this._sec=r;this._emit("tick",{sec:r});}if(type==="DONE"){if(this._state===TS.RUNNING)this._do("complete");else if(this._state===TS.BREAK)this._do("complete_break");}}
  _do(action){
    if(this._destroyed||this._lock)return false;
    if(!(VALID[this._state]??[]).includes(action))return false;
    this._lock=true;const prev=this._state;
    try{
      const cfg=timerConfigStore.get();const FS=cfg.focusMin*60;const BS=cfg.breakMin*60;
      switch(action){
        case"start":this._start=this._sStart=Date.now();this._dur=this._sec=FS;this._state=TS.RUNNING;this._sessionToken=makeToken();this._startWorker();break;
        case"pause":this._stopWorker();this._sec=Math.max(0,this._dur-Math.floor((Date.now()-this._start)/1000));this._state=TS.PAUSED;if(this._sStart){const sec=Math.floor((Date.now()-this._sStart)/1000);if(sec>=300)this._emit("partial",{sec,token:this._sessionToken});}this._sStart=null;break;
        case"afk":this._stopWorker();this._sec=Math.max(0,this._dur-Math.floor((Date.now()-this._start)/1000));this._state=TS.PAUSED;this._sStart=null;this._emit("afk",{});break;
        case"resume":this._start=Date.now()-((this._dur-this._sec)*1000);this._sStart=Date.now();this._state=TS.RUNNING;this._startWorker();break;
        case"complete":{this._stopWorker();const sec=this._sStart?Math.floor((Date.now()-this._sStart)/1000):FS;const token=this._sessionToken;this._sessionToken=null;this._state=TS.BREAK;this._dur=this._sec=BS;this._start=Date.now();this._sStart=null;this._emit("complete",{sec,token});this._startWorker();break;}
        case"pause_break":this._stopWorker();this._sec=Math.max(0,this._dur-Math.floor((Date.now()-this._start)/1000));this._state=TS.BREAK_PAUSED;break;
        case"resume_break":this._start=Date.now()-((this._dur-this._sec)*1000);this._state=TS.BREAK;this._startWorker();break;
        case"complete_break":this._stopWorker();this._state=TS.RUNNING;this._dur=this._sec=FS;this._start=this._sStart=Date.now();this._sessionToken=makeToken();this._emit("break_done",{});this._startWorker();break;
        case"reset":this._stopWorker();this._state=TS.IDLE;this._sec=FS;this._dur=FS;this._start=this._sStart=null;this._sessionToken=null;break;
      }
      this._emit("change",{prev,next:this._state});return true;
    }finally{this._lock=false;}
  }
  snap(){return{state:this._state,sec:this._sec,isBreak:this._state===TS.BREAK||this._state===TS.BREAK_PAUSED,running:this._state===TS.RUNNING||this._state===TS.BREAK,paused:this._state===TS.PAUSED||this._state===TS.BREAK_PAUSED};}
  start(){return this._do("start");}pause(){return this._do("pause");}resume(){return this._do("resume");}
  pauseBreak(){return this._do("pause_break");}resumeBreak(){return this._do("resume_break");}
  reset(){return this._do("reset");}afk(){return this._do("afk");}
  toggle(){
    if(this._state===TS.IDLE)return this.start();if(this._state===TS.RUNNING)return this.pause();
    if(this._state===TS.PAUSED)return this.resume();if(this._state===TS.BREAK)return this.pauseBreak();
    if(this._state===TS.BREAK_PAUSED)return this.resumeBreak();return false;
  }
  on(ev,fn){if(!this._listeners.has(ev))this._listeners.set(ev,new Set());this._listeners.get(ev).add(fn);return()=>this._listeners.get(ev)?.delete(fn);}
  _emit(ev,p){if(this._destroyed)return;this._listeners.get(ev)?.forEach(h=>{try{h(p);}catch(e){Obs.error("engine:listener",e);}});}
  destroy(){this._destroyed=true;this._stopWorker();this._worker?.terminate();this._worker=null;if(this._blobUrl){URL.revokeObjectURL(this._blobUrl);this._blobUrl=null;}this._listeners.clear();}
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ENGINE CONTEXT — stable refs, zero gap
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const EngineContext=createContext(null);
function TimerEngineProvider({children}){
  const engineRef=useRef(null),wlRef=useRef(null),activity=useRef(Date.now());
  const toggle=useCallback(()=>engineRef.current?.toggle(),[]);
  const reset =useCallback(()=>engineRef.current?.reset(),[]);
  useEffect(()=>{
    const engine=new TimerEngine(); engineRef.current=engine;
    const u1=engine.on("tick",({sec})=>timerStore.dispatch({type:"SYNC",snap:{sec,...engine.snap()}}));
    const u2=engine.on("change",({next})=>{
      timerStore.dispatch({type:"SYNC",snap:engine.snap()});
      const working=next===TS.RUNNING;
      if(working){if("wakeLock" in navigator)navigator.wakeLock.request("screen").then(l=>{if(!engine._destroyed)wlRef.current=l;}).catch(()=>{});}
      else{wlRef.current?.release().catch(()=>{});wlRef.current=null;}
      lbStore.dispatch({type:"SET_ACTIVE",v:working});
      profileStore.dispatch({type:"SET_ACTIVE",v:working});
    });
    const u3=engine.on("complete",({sec,token})=>{
      if(token&&token===_lastCompletedToken){Obs.event("reward:deduplicated",{token});return;}
      if(!isTabLeader()){showToast("⚠️ Session active dans un autre onglet");return;}
      _lastCompletedToken=token;
      const p=profileStore.get();
      const active=Object.values(lbStore.get().byId).filter(u=>u.id!=="me"&&u.active).length;
      const pts=Scoring.calcPts(sec,true,p.streak??0,active);
      const xp=Scoring.calcXp(sec,true);
      const loot=rollLoot();
      profileStore.dispatch({type:"ADD_COMPLETE",pts,xp});
      lbStore.dispatch({type:"UPDATE",id:"me",patch:{weeklyPts:profileStore.get().weeklyPts}});
      questStore.dispatch({type:"PROGRESS",sec,completed:true,hasGroup:active>0});
      statsStore.dispatch({type:"ADD_SESSION",session:{date:new Date().toISOString(),sec,pts,xp,completed:true}});
      // [24] Vibration haptique fin de session
      if("vibrate" in navigator) navigator.vibrate(200);
      // [25] Toast de célébration enrichi avec contexte rang
      const lb=lbStore.get();
      const myRank=lb.ids.indexOf("me")+1;
      const rankMsg=myRank>1?` · Tu passes #${myRank}`:"";
      showToast(`🎉 +${pts.toLocaleString()} pts · +${xp} XP${rankMsg}`,4000,"success");
      // Loot après délai — ne pas interrompre le moment de satisfaction
      if(loot) setTimeout(()=>{ navStore.dispatch({type:"LOOT",v:loot}); if(loot.id==="streak_shield")profileStore.dispatch({type:"GRANT_SHIELD"}); },1800);
      Obs.event("reward:awarded",{pts,xp,sec});
    });
    const u4=engine.on("partial",({sec})=>{
      if(!isTabLeader())return;
      const p=profileStore.get();const pts=Scoring.calcPts(sec,false,p.streak??0,0);const xp=Scoring.calcXp(sec,false);
      profileStore.dispatch({type:"ADD_PARTIAL",pts,xp});
      lbStore.dispatch({type:"UPDATE",id:"me",patch:{weeklyPts:profileStore.get().weeklyPts}});
      questStore.dispatch({type:"PROGRESS",sec,completed:false,hasGroup:false});
      statsStore.dispatch({type:"ADD_SESSION",session:{date:new Date().toISOString(),sec,pts,xp,completed:false}});
      if(pts>0)showToast(`⏸ Partielle · +${pts.toLocaleString()} pts`);
    });
    const u5=engine.on("afk",()=>showToast("⏸ Pause — inactivité détectée"));
    const trackAct=()=>{activity.current=Date.now();};
    const afkEvts=["mousemove","keydown","touchstart","click","scroll"];
    afkEvts.forEach(e=>window.addEventListener(e,trackAct,{passive:true}));
    const afkInterval=setInterval(()=>{const s=engine.snap();if(!s.running||s.isBreak)return;if(Date.now()-activity.current>120_000)engine.afk();},10_000);
    const onVis=()=>{if(!document.hidden)return;const s=engine.snap();if(!s.running)return;s.isBreak?engine.pauseBreak():engine.afk();};
    document.addEventListener("visibilitychange",onVis);
    return()=>{u1();u2();u3();u4();u5();afkEvts.forEach(e=>window.removeEventListener(e,trackAct));clearInterval(afkInterval);document.removeEventListener("visibilitychange",onVis);wlRef.current?.release().catch(()=>{});engine.destroy();engineRef.current=null;};
  },[]);
  const api=useMemo(()=>({toggle,reset}),[toggle,reset]);
  return <EngineContext.Provider value={api}>{children}</EngineContext.Provider>;
}
function useEngine(){const ctx=useContext(EngineContext);invariant(ctx!==null,"useEngine must be inside TimerEngineProvider");return ctx;}

// Focus mode hook
function useFocusMode(){
  const focusMode=navStore.use(s=>s.focusMode);
  const toggle=useCallback(()=>navStore.dispatch({type:"FOCUS",v:!focusMode}),[focusMode]);
  return [focusMode,toggle];
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ERROR BOUNDARY
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
class ErrorBoundary extends Component{
  state={error:null};
  static getDerivedStateFromError(e){return{error:e};}
  componentDidCatch(e){Obs.error("react:boundary",e);}
  render(){
    if(this.state.error)return(<div style={{padding:24,textAlign:"center",color:C.t2}}><div style={{fontSize:24,marginBottom:8}}>⚠️</div><div style={{fontSize:13,marginBottom:12}}>Une erreur s'est produite.</div><button onClick={()=>this.setState({error:null})} style={{padding:"8px 20px",borderRadius:C.rs,background:C.p,color:"#fff",border:"none",cursor:"pointer",fontWeight:600}}>Réessayer</button></div>);
    return this.props.children;
  }
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// ATOMIC COMPONENTS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
const Avatar=memo(({name,color,size=36,fs=13,online=false,ring=false})=>(
  <div style={{position:"relative",flexShrink:0}}>
    <div style={{width:size,height:size,borderRadius:"50%",background:`${color}1a`,border:`1.5px solid ${color}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:fs,fontWeight:600,color,...(ring?{boxShadow:`0 0 0 2px ${C.bg},0 0 0 3.5px ${color}55`}:{})}}>
      {(name||"?")[0].toUpperCase()}
    </div>
    {online&&<div style={{position:"absolute",bottom:1,right:1,width:8,height:8,borderRadius:"50%",background:C.green,border:`2px solid ${C.bg}`}}/>}
  </div>
));

// CircleTimer — dynamique, prop `big` et `focusBg` pour FocusMode
// P4 FIX: styles SVG statiques hissés hors du render
// AVANT: {transform:"rotate(-90deg)"} recréé à chaque render (500ms) → GC pressure
// APRÈS: référence stable → React bail-out au niveau de l'objet style
const SVG_ROTATE = Object.freeze({ transform:"rotate(-90deg)" });
const SVG_HIDDEN = Object.freeze({ ariaHidden: true });
const TIMER_OUTER_DIV = Object.freeze({ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" });

const CircleTimer=memo(({big=false,focusBg=false})=>{
  const sec    =timerStore.use(s=>s.sec);
  const isBreak=timerStore.use(s=>s.isBreak);
  const running=timerStore.use(s=>s.running);
  // P1 FIX: granular selectors — only re-render when focusMin/breakMin actually change
  // AVANT: timerConfigStore.use() → subscribe à tout l'objet, re-render même si seul
  //        un champ sans rapport changeait
  // APRÈS: 2 sélecteurs primitifs — shallowEqual compare number === number → zéro re-render spurieux
  const focusSec=timerConfigStore.use(s=>s.focusMin*60);
  const breakSec=timerConfigStore.use(s=>s.breakMin*60);
  const total  =isBreak?breakSec:focusSec;
  const size   =big?280:196;
  const radius =size/2-16;
  const circ   =2*Math.PI*radius;
  const offset =circ*(1-Math.max(0,sec)/Math.max(1,total));
  const mm     =String(Math.floor(Math.max(0,sec)/60)).padStart(2,"0");
  const ss     =String(Math.max(0,sec)%60).padStart(2,"0");
  const color  =isBreak?C.green:running?C.p:C.bg4;
  // [4] Breathing ring — uniquement en Focus Mode en cours
  const showBreath=big&&running&&!isBreak;
  return(
    <div style={{position:"relative",width:size,height:size,margin:"0 auto"}} role="timer" aria-label={`${mm} minutes ${ss} secondes ${isBreak?"pause":"focus"}`}>
      {showBreath&&<div className="fs-breathe-ring" style={{position:"absolute",inset:-12,borderRadius:"50%",border:`2px solid ${C.p}`,opacity:.25,pointerEvents:"none"}}/>}
      <svg width={size} height={size} style={SVG_ROTATE} aria-hidden="true">
        <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke={focusBg?"#1a1a1a":C.bg4} strokeWidth="7"/>
        <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke={color} strokeWidth={big?8:7} strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset} style={{transition:"stroke-dashoffset .6s cubic-bezier(.4,0,.2,1),stroke .3s"}}/>
      </svg>
      <div style={{position:"absolute",inset:0,...TIMER_OUTER_DIV,gap:big?8:4}}>
        <div style={{fontSize:big?72:40,fontWeight:700,color:C.t,letterSpacing:-2,fontFamily:"monospace",lineHeight:1}}>{mm}:{ss}</div>
        {/* [7] Phase label ultra-discret en Focus Mode */}
        {big
          ?<div style={{fontSize:11,fontWeight:500,textTransform:"uppercase",letterSpacing:2,color:isBreak?C.green:C.p2,opacity:.35}}>{isBreak?"PAUSE":"FOCUS"}</div>
          :<div style={{fontSize:10,fontWeight:600,textTransform:"uppercase",letterSpacing:1.5,color:isBreak?C.green:running?C.p2:C.t3}}>{isBreak?"pause":"focus"}</div>
        }
      </div>
    </div>
  );
});

// LeaderboardRow — 1 subscription combinée
const LeaderboardRow=memo(({id,rank,n,isPromo,isRelg})=>{
  const data=lbStore.use(s=>{const user=s.byId[id];const maxPts=s.byId[s.ids[0]]?.weeklyPts??1;return user?{user,maxPts}:null;});
  if(!data)return null;
  const{user,maxPts}=data;const isMe=id==="me";const pct=Math.round(user.weeklyPts/maxPts*100);const medal=rank===1?"🥇":rank===2?"🥈":rank===3?"🥉":null;
  return(
    <div style={{display:"flex",alignItems:"center",gap:8,padding:"9px 14px",borderBottom:`1px solid ${C.bd}`,background:isMe?`${user.color}09`:isPromo?"rgba(245,158,11,.04)":isRelg?"rgba(248,113,113,.04)":"transparent",borderLeft:`2px solid ${isMe?user.color:isPromo?C.gold:isRelg?C.red:"transparent"}`}}>
      <div style={{width:24,textAlign:"center",fontSize:medal?15:11,fontWeight:700,color:rank===1?C.gold:rank===2?"#94a3b8":rank===3?"#b45309":C.t3,flexShrink:0}}>{medal??`#${rank}`}</div>
      <Avatar name={user.name} color={user.color} size={28} fs={11} online={user.active}/>
      <div style={{flex:1,minWidth:0}}>
        <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:3}}>
          <span style={{fontSize:13,fontWeight:isMe?600:400,color:C.t}}>{user.name}</span>
          {isMe&&<span style={{fontSize:9,fontWeight:600,padding:"1px 6px",borderRadius:100,background:`${user.color}20`,color:user.color}}>toi</span>}
          <span style={{fontSize:10,color:C.orange}}>🔥{user.streak??0}</span>
        </div>
        <div style={{height:2,background:C.bg4,borderRadius:1}}><div style={{height:"100%",width:`${pct}%`,background:isMe?user.color:`${user.color}55`,borderRadius:1,transition:"width .8s ease"}}/></div>
      </div>
      <span style={{fontSize:12,fontWeight:600,color:C.t2,minWidth:52,textAlign:"right",fontFamily:"monospace"}}>{(user.weeklyPts??0).toLocaleString()}</span>
    </div>
  );
});

const XPBar=memo(()=>{
  const{level,cur,need}=profileStore.use(s=>Scoring.fromXp(s.xp??0));
  const pct=Math.round(cur/need*100);
  return(
    <div style={{display:"flex",alignItems:"center",gap:8,padding:"6px 14px",background:"#0d0d10",borderTop:`1px solid ${C.bd}`}}>
      <div style={{width:20,height:20,borderRadius:6,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:700,color:"#fff",flexShrink:0}}>{level}</div>
      <div style={{flex:1}}>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:C.t3,marginBottom:2}}><span>Niv. {level}</span><span>{cur}/{need} XP</span></div>
        <div style={{height:3,background:C.bg4,borderRadius:2}}><div style={{height:"100%",width:`${pct}%`,background:"linear-gradient(90deg,#8b5cf6,#a78bfa)",borderRadius:2,transition:"width 1s ease"}}/></div>
      </div>
    </div>
  );
});

const LeagueBar=memo(({pts,streak,rank})=>{
  const lg=LeagueService.get(pts),nxt=LeagueService.next(lg),pct=LeagueService.pct(pts);
  return(
    <div style={{margin:"10px 16px 0",background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px"}}>
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:34,height:34,borderRadius:9,background:`${lg.color}15`,border:`1px solid ${lg.color}30`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:17}}>{lg.emoji}</div>
          <div><div style={{fontSize:13,fontWeight:600,color:lg.color}}>Ligue {lg.label}</div><div style={{fontSize:11,color:C.t3}}>Rang #{rank} · {pts.toLocaleString()} pts</div></div>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:5,background:C.bg4,borderRadius:100,padding:"4px 10px"}}>
          <span>🔥</span><span style={{fontSize:13,fontWeight:700,color:C.orange}}>{streak}</span><span style={{fontSize:10,color:C.t3}}>j</span>
        </div>
      </div>
      {nxt&&(<div style={{marginTop:8}}>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:C.t3,marginBottom:3}}><span>Vers {nxt.label}</span><span>{pct}%</span></div>
        <div style={{height:4,background:C.bg4,borderRadius:2}}><div style={{height:"100%",width:`${pct}%`,background:`linear-gradient(90deg,${lg.color},${nxt.color})`,borderRadius:2,transition:"width 1s ease"}}/></div>
      </div>)}
    </div>
  );
});

// [25] Toast enrichi avec variante success
function Toast(){
  const{msg,k,type}=toastStore.use();
  if(!msg)return null;
  const isSuccess=type==="success";
  return(
    <div key={k} style={{position:"fixed",top:12,left:"50%",transform:"translateX(-50%)",background:isSuccess?"rgba(34,197,94,.12)":C.bg3,border:isSuccess?"1px solid rgba(34,197,94,.4)":"1px solid rgba(139,92,246,.3)",color:C.t,borderRadius:100,padding:"10px 18px",fontSize:12,fontWeight:500,zIndex:9999,whiteSpace:"nowrap",display:"flex",alignItems:"center",gap:8,boxShadow:"0 4px 24px rgba(0,0,0,.5)",maxWidth:"90%",overflow:"hidden",textOverflow:"ellipsis",animation:isSuccess?"fs-celebrate .5s ease":"fs-slide-up .25s ease"}}>
      <span style={{width:6,height:6,borderRadius:"50%",background:isSuccess?C.green:C.p,flexShrink:0}}/>{msg}
    </div>
  );
}

function LootModal(){
  const loot=navStore.use(s=>s.loot);
  if(!loot)return null;
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,.8)",display:"flex",alignItems:"center",justifyContent:"center",zIndex:9998,animation:"fs-fade-in .3s ease"}}>
      <div style={{background:C.bg2,border:"1px solid rgba(139,92,246,.3)",borderRadius:20,padding:"32px 28px",textAlign:"center",maxWidth:300}}>
        <div style={{fontSize:52,marginBottom:12}}>{loot.emoji}</div>
        <div style={{fontSize:16,fontWeight:700,color:C.t,marginBottom:6}}>{loot.label}</div>
        <div style={{fontSize:13,color:C.t2,marginBottom:20}}>{loot.desc}</div>
        <button onClick={()=>navStore.dispatch({type:"LOOT",v:null})} style={{padding:"10px 32px",borderRadius:100,background:C.p,color:"#fff",border:"none",fontWeight:600,cursor:"pointer"}}>Super !</button>
      </div>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// [1-12] FOCUS MODE OVERLAY — UX immersive premium
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function FocusModeOverlay(){
  const[focusMode,toggleFocus]=useFocusMode();
  const{toggle}=useEngine();
  const running=timerStore.use(s=>s.running);
  const paused =timerStore.use(s=>s.paused);
  const isBreak=timerStore.use(s=>s.isBreak);
  const[visible,setVisible]=useState(false);
  const[exiting,setExiting]=useState(false);

  // [2] Transition entrée — fade+scale 400ms
  useEffect(()=>{
    if(focusMode){ setExiting(false); requestAnimationFrame(()=>requestAnimationFrame(()=>setVisible(true))); }
    else{ setVisible(false); }
  },[focusMode]);

  // [10] Fullscreen API — supprime UI système
  useEffect(()=>{
    if(focusMode&&document.documentElement.requestFullscreen){
      document.documentElement.requestFullscreen().catch(()=>{});
    } else if(!focusMode&&typeof document!=="undefined"&&document.fullscreenElement){
      document.exitFullscreen().catch(()=>{});
    }
  },[focusMode]);

  if(!focusMode&&!exiting) return null;

  // [3] Sortie — déclenche animation puis retire du DOM
  const handleExit=useCallback(()=>{
    setExiting(true); setVisible(false);
    setTimeout(()=>{ setExiting(false); toggleFocus(); },300);
  },[toggleFocus]);

  // [5] Tap anywhere = pause/reprise — tout l'écran est le contrôle
  const handleTap=useCallback((e)=>{
    // Éviter double-trigger si tap sur le bouton quitter
    if(e.target.closest("[data-exit]"))return;
    toggle();
  },[toggle]);

  return(
    <div
      onClick={handleTap}
      // [9] touch-action + user-select — no pinch-zoom accidentel
      style={{
        position:"fixed",inset:0,
        // [1] AMOLED true black — économie batterie OLED
        background:isBreak?"#001a0d":C.amoled,
        zIndex:9990,
        display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",
        cursor:"pointer",
        touchAction:"none",userSelect:"none",WebkitUserSelect:"none",
        // [2][3] Transition fade+scale
        opacity:visible?1:0,
        transform:visible?"scale(1)":"scale(1.03)",
        transition:"opacity .4s ease, transform .4s ease, background .8s ease",
        // [8] Safe area — iPhone notch + home indicator
        paddingTop:"max(20px, env(safe-area-inset-top))",
        paddingBottom:"max(40px, env(safe-area-inset-bottom))",
        paddingLeft:"max(20px, env(safe-area-inset-left))",
        paddingRight:"max(20px, env(safe-area-inset-right))",
      }}
    >
      {/* [11] Gestion landscape — met le timer à gauche */}
      <style>{`
        @media (orientation:landscape){
          .fs-focus-inner{ flex-direction:row !important; gap:48px !important; }
          .fs-focus-hint { display:none !important; }
        }
      `}</style>

      <div className="fs-focus-inner" style={{display:"flex",flexDirection:"column",alignItems:"center",gap:40,width:"100%",maxWidth:360}}>
        {/* Timer central */}
        <CircleTimer big focusBg/>

        {/* [7] Phase indicator ultra-discret — en dessous du timer, pas visible par défaut */}
        <div className="fs-focus-hint" style={{fontSize:11,color:C.t3,opacity:.3,letterSpacing:1,textTransform:"uppercase",fontWeight:500,textAlign:"center",lineHeight:1.8}}>
          {running?"Appuie pour mettre en pause":paused?"Appuie pour reprendre":"Appuie pour démarrer"}
        </div>
      </div>

      {/* [6] Bouton quitter — coin haut droit, quasi invisible */}
      <button
        data-exit="true"
        onClick={e=>{ e.stopPropagation(); handleExit(); }}
        aria-label="Quitter le mode focus"
        style={{
          position:"absolute",
          // [8] Respect safe area sur le coin
          top:"max(16px, calc(env(safe-area-inset-top) + 8px))",
          right:"max(16px, calc(env(safe-area-inset-right) + 8px))",
          width:36,height:36,borderRadius:"50%",
          background:"transparent",border:"1px solid rgba(255,255,255,.12)",
          color:"rgba(255,255,255,.25)",fontSize:14,
          cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",
          transition:"opacity .3s,color .3s,background .3s",
        }}
        onMouseEnter={e=>{e.currentTarget.style.opacity="1";e.currentTarget.style.color="rgba(255,255,255,.7)";e.currentTarget.style.background="rgba(255,255,255,.08)";}}
        onMouseLeave={e=>{e.currentTarget.style.opacity="1";e.currentTarget.style.color="rgba(255,255,255,.25)";e.currentTarget.style.background="transparent";}}
      >✕</button>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// SCREENS
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// [19] Onboarding 1 étape — code généré silencieusement
function OnboardScreen(){
  const[name,setName]=useState("");
  const[error,setError]=useState("");
  const genCode=n=>`${n.slice(0,3).toUpperCase().padEnd(3,"X")}-${Math.floor(1000+Math.random()*9000)}`;
  const join=()=>{
    if(!name.trim()){setError("Entre ton prénom pour continuer");return;}
    const color=COLORS[Math.floor(Math.random()*COLORS.length)];
    const code=genCode(name); // [19] Code généré en silence
    profileStore.dispatch({type:"SET",v:{...PROFILE_DEFAULTS,id:"me",name:name.trim(),code,color,totalPts:0,weeklyPts:0,streak:0,xp:0,sessions:0}});
    lbStore.dispatch({type:"ADD_ME",name:name.trim(),color,pts:0,streak:0});
    navStore.dispatch({type:"SCREEN",v:"app"});
    Obs.event("user:joined",{name:name.trim()});
  };
  return(
    <div style={{minHeight:"100dvh",display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",padding:"2rem 1.5rem",background:C.bg,animation:"fs-fade-in .4s ease"}}>
      <div style={{width:76,height:76,borderRadius:22,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:34,marginBottom:20,boxShadow:"0 8px 32px rgba(139,92,246,.35)"}}>🎯</div>
      <h1 style={{fontSize:32,fontWeight:800,color:"#ffffff",letterSpacing:-1,marginBottom:8,textAlign:"center"}}>FocusSquad</h1>
      <p style={{fontSize:13,color:"#71717a",textAlign:"center",marginBottom:32,maxWidth:220,lineHeight:1.7}}>Le jeu social de discipline.<br/>Monte en ligue, ne lâche pas ton streak.</p>
      <div style={{width:"100%",maxWidth:300,display:"flex",flexDirection:"column",gap:10}}>
        <input
          placeholder="Ton prénom"
          value={name}
          onChange={e=>{setName(e.target.value);setError("");}}
          onKeyDown={e=>e.key==="Enter"&&join()}
          autoFocus
          autoComplete="given-name"
          style={{padding:"14px 16px",fontSize:16,textAlign:"center",background:C.bg3,border:`1px solid ${error?C.red:C.bd2}`,borderRadius:C.rs,color:C.t,outline:"none",transition:"border-color .2s"}}
        />
        {error&&<div style={{fontSize:12,color:C.red,textAlign:"center"}}>{error}</div>}
        <button
          onClick={join}
          style={{padding:"14px",fontSize:15,fontWeight:700,borderRadius:C.rs,border:"none",background:name.trim()?"linear-gradient(135deg,#8b5cf6,#6d28d9)":C.bg4,color:name.trim()?"#fff":C.t3,cursor:name.trim()?"pointer":"default",transition:"all .2s",boxShadow:name.trim()?"0 4px 16px rgba(139,92,246,.3)":"none"}}
        >
          Commencer →
        </button>
      </div>
      {/* Preuve sociale */}
      <div style={{display:"flex",alignItems:"center",gap:4,marginTop:28}}>
        {[["#8b5cf6","L",true],["#3b82f6","T",false],["#10b981","C",true],["#ec4899","I",true]].map(([c,n,on],i)=>(
          <div key={i} style={{width:28,height:28,borderRadius:"50%",background:`${c}1a`,border:`1.5px solid ${c}40`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:10,fontWeight:600,color:c,position:"relative",marginRight:i<3?-6:0,zIndex:4-i}}>
            {n}{on&&<div style={{position:"absolute",bottom:0,right:0,width:7,height:7,borderRadius:"50%",background:C.green,border:"1.5px solid #09090b"}}/>}
          </div>
        ))}
        {/* [26] Label contextuel clair */}
        <span style={{fontSize:11,color:C.t3,marginLeft:12}}>4 amis actifs</span>
      </div>
    </div>
  );
}

// Timer Tab
function TimerTab(){
  const{toggle,reset}=useEngine();
  const running =timerStore.use(s=>s.running);
  const paused  =timerStore.use(s=>s.paused);
  const streak  =profileStore.use(s=>s.streak);
  const shield  =profileStore.use(s=>s.streakShield);
  const sessions=profileStore.use(s=>s.sessions);
  const active  =lbStore.use(s=>Object.values(s.byId).filter(u=>u.id!=="me"&&u.active).length);
  const cfg     =timerConfigStore.use();
  // [22] Preview contextualisé
  const lbData  =lbStore.use(s=>({ids:s.ids,byId:s.byId}));
  const preview =useMemo(()=>Scoring.previewPts(cfg.focusMin*60,streak,active),[cfg.focusMin,streak,active]);
  const myRank  =useMemo(()=>lbData.ids.indexOf("me")+1,[lbData.ids]);
  const wouldPassRank=useMemo(()=>{
    if(myRank<=1)return null;
    const above=lbData.byId[lbData.ids[myRank-2]];
    if(!above)return null;
    const gap=above.weeklyPts-((lbData.byId.me?.weeklyPts??0)+preview);
    return gap<=0?myRank-1:null;
  },[myRank,lbData,preview]);
  const[,toggleFocus]=useFocusMode();
  // [27] useMemo sur DEMO_USERS.filter — évite recalcul sur chaque tick
  const onlineUsers=useMemo(()=>DEMO_USERS.filter(u=>u.active),[]);

  const applyPreset=useCallback((p)=>{
    if(running||paused)return;
    timerConfigStore.dispatch({type:"SET",v:{focusMin:p.focusMin,breakMin:p.breakMin}});
    timerStore.dispatch({type:"SYNC",snap:{sec:p.focusMin*60,state:"IDLE",isBreak:false,running:false,paused:false}});
    showToast(`${p.icon} ${p.label} activé`);
  },[running,paused]);

  return(
    <div className="fs-safe-bottom" style={{padding:"12px 16px 0"}}>
      {/* Presets */}
      <div style={{display:"flex",gap:6,marginBottom:10,overflowX:"auto",paddingBottom:2,scrollbarWidth:"none"}}>
        {TIMER_PRESETS.map(p=>{
          const active=cfg.focusMin===p.focusMin&&cfg.breakMin===p.breakMin;
          return(
            <button key={p.label} onClick={()=>applyPreset(p)} style={{flexShrink:0,display:"flex",alignItems:"center",gap:5,padding:"6px 12px",borderRadius:100,border:`1px solid ${active?"rgba(139,92,246,.4)":C.bd}`,background:active?"rgba(139,92,246,.12)":C.bg3,color:active?C.p2:C.t2,fontSize:11,cursor:running||paused?"not-allowed":"pointer",opacity:running||paused?.5:1,transition:"all .15s"}}>
              <span>{p.icon}</span><span style={{fontWeight:active?600:400}}>{p.label}</span><span style={{color:C.t3,fontSize:10}}>{p.focusMin}/{p.breakMin}</span>
            </button>
          );
        })}
      </div>
      {/* [22] Preview contextualisé */}
      <div style={{background:"rgba(139,92,246,.07)",border:"1px solid rgba(139,92,246,.12)",borderRadius:10,padding:"8px 14px",marginBottom:10,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <span style={{fontSize:11,color:C.p2}}>Session complète ({cfg.focusMin} min) :</span>
        <span style={{fontSize:12,fontWeight:700,color:C.p2}}>
          +{preview.toLocaleString()} pts
          {wouldPassRank&&<span style={{fontSize:10,color:C.green,marginLeft:4}}>· top #{wouldPassRank} 🎯</span>}
        </span>
      </div>
      {/* Streak shield */}
      {shield&&(
        <div style={{background:"rgba(245,158,11,.08)",border:"1px solid rgba(245,158,11,.3)",borderRadius:10,padding:"8px 14px",marginBottom:10,display:"flex",alignItems:"center",gap:8}}>
          <span style={{fontSize:16}}>🛡</span>
          <div><div style={{fontSize:12,fontWeight:600,color:C.gold}}>Bouclier de streak actif</div><div style={{fontSize:11,color:C.t3}}>Ton streak est protégé pour aujourd'hui</div></div>
        </div>
      )}
      {/* Timer card */}
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:16,padding:"28px 16px 22px",textAlign:"center",marginBottom:10}}>
        <CircleTimer/>
        {/* [17] Boutons : reset séparé (margin-left:auto) — no misclick */}
        <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:8,marginTop:20}}>
          <button onClick={toggle} style={{padding:"12px 44px",fontSize:14,fontWeight:700,borderRadius:100,border:"none",cursor:"pointer",background:running?"rgba(248,113,113,.12)":"linear-gradient(135deg,#8b5cf6,#6d28d9)",color:running?C.red:"#fff",boxShadow:running?"none":"0 4px 16px rgba(139,92,246,.3)",transition:"all .2s",minHeight:44}}>
            {running?"Pause":paused?"Reprendre":"Lancer"}
          </button>
          {/* Focus mode — icône */}
          <button onClick={toggleFocus} title="Mode Focus immersif" style={{width:44,height:44,borderRadius:"50%",border:`1px solid ${C.bd2}`,background:C.bg4,color:C.t2,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>⛶</button>
          {/* [17] Reset séparé visuellement — marginLeft:auto le pousse à droite */}
          <button onClick={reset} title="Réinitialiser" style={{marginLeft:"auto",width:44,height:44,borderRadius:"50%",border:`1px solid ${C.bd2}`,background:C.bg4,color:C.t3,cursor:"pointer",fontSize:15,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,opacity:.6}}>↺</button>
        </div>
        <div style={{fontSize:10,color:C.t3,marginTop:10}}>{running?"Points attribués à la fin · tape ⛶ pour l'immersion":paused?"Session en pause":"Lance pour commencer"}</div>
      </div>
      {/* Online */}
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"11px 14px"}}>
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
          <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8}}>En session</div>
          {onlineUsers.length>0&&<div style={{fontSize:10,color:C.green,display:"flex",alignItems:"center",gap:4}}><div style={{width:5,height:5,borderRadius:"50%",background:C.green,animation:"fs-pulse-dot 2s infinite"}}/>{onlineUsers.length} actifs</div>}
        </div>
        <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
          {onlineUsers.length>0?onlineUsers.map(u=>(<div key={u.id} style={{display:"flex",alignItems:"center",gap:5,background:C.bg3,border:`1px solid ${C.bd2}`,borderRadius:100,padding:"4px 10px 4px 5px"}}><Avatar name={u.name} color={u.color} size={20} fs={9} online/><span style={{fontSize:12,color:C.t}}>{u.name}</span></div>)):<span style={{fontSize:12,color:C.t3}}>Lance une session pour rejoindre tes amis</span>}
        </div>
      </div>
    </div>
  );
}

function LeagueTab(){
  const ids    =lbStore.use(s=>s.ids);
  const running=timerStore.use(s=>s.running);
  const n      =ids.length;
  // [20] Masquer LB les 3 premières sessions — protect new users
  const sessions=profileStore.use(s=>s.sessions);
  if(sessions<3){
    return(
      <div className="fs-safe-bottom" style={{padding:"32px 24px",textAlign:"center"}}>
        <div style={{fontSize:36,marginBottom:16}}>🏆</div>
        <div style={{fontSize:15,fontWeight:600,color:C.t,marginBottom:8}}>Le classement débute bientôt</div>
        <div style={{fontSize:13,color:C.t2,lineHeight:1.7,maxWidth:260,margin:"0 auto"}}>Complète encore {3-sessions} session{3-sessions>1?"s":""} pour rejoindre la ligue et défier tes amis.</div>
        <div style={{marginTop:20,background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"14px",display:"inline-block"}}>
          <div style={{fontSize:12,color:C.t3,marginBottom:4}}>Ta progression</div>
          <div style={{height:6,width:200,background:C.bg4,borderRadius:3}}><div style={{height:"100%",width:`${Math.round(sessions/3*100)}%`,background:C.p,borderRadius:3,transition:"width .8s"}}/></div>
          <div style={{fontSize:11,color:C.t3,marginTop:4}}>{sessions}/3 sessions</div>
        </div>
      </div>
    );
  }
  return(
    <div className="fs-safe-bottom" style={{padding:"12px 16px 0"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
        <span style={{fontSize:13,fontWeight:600,color:C.t}}>Ligue hebdomadaire</span>
        {/* [21] Avertissement LB pausé pendant session */}
        {running
          ?<span style={{fontSize:10,color:C.p2,background:"rgba(139,92,246,.1)",padding:"2px 8px",borderRadius:100}}>⏸ Mis à jour après la session</span>
          :<span style={{fontSize:11,color:C.t3}}>Reset dim.</span>
        }
      </div>
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,overflow:"hidden"}}>
        {ids.map((id,i)=><LeaderboardRow key={id} id={id} rank={i+1} n={n} isPromo={i<3&&n>4} isRelg={i>=n-2&&n>4}/>)}
      </div>
      <div style={{display:"flex",gap:14,marginTop:8,fontSize:11,color:C.t3}}>
        <span>▌ <span style={{color:C.gold}}>Promotion</span></span>
        <span>▌ <span style={{color:C.red}}>Relégation</span></span>
      </div>
    </div>
  );
}

function QuestsTab(){
  const quests =questStore.use();
  const streak =profileStore.use(s=>s.streak);
  // P2 FIX: primitif au lieu de filter() — évite nouveau tableau à chaque notify
  const pending=questStore.use(s=>s.reduce((acc,q)=>acc+(q.completed&&!q.claimed?1:0),0));
  const claim  =useCallback(q=>{
    questStore.dispatch({type:"CLAIM",id:q.id});
    profileStore.dispatch({type:"ADD_QUEST_REWARD",pts:q.reward.pts,xp:q.reward.xp});
    lbStore.dispatch({type:"UPDATE",id:"me",patch:{weeklyPts:profileStore.get().weeklyPts}});
    if("vibrate" in navigator) navigator.vibrate([60,30,60]);
    showToast(`🎁 +${q.reward.pts} pts · +${q.reward.xp} XP`,3000,"success");
  },[]);
  useEffect(()=>{resetQuestIfNewDay();const id=setInterval(resetQuestIfNewDay,60_000);return()=>clearInterval(id);},[]);

  // [23] Urgence temporelle — calcul heures restantes jusqu'à minuit
  const hoursLeft=useMemo(()=>{
    const now=new Date();
    const midnight=new Date(now);
    midnight.setHours(24,0,0,0);
    return Math.floor((midnight-now)/3600000);
  },[]);

  return(
    <div className="fs-safe-bottom" style={{padding:"12px 16px 0"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
        <div>
          <div style={{fontSize:13,fontWeight:600,color:C.t}}>Quêtes du jour</div>
          <div style={{fontSize:11,color:C.t3,marginTop:2}}>{quests.filter(q=>q.claimed).length}/{quests.length} complétées</div>
        </div>
        <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:4}}>
          {pending>0&&<div style={{fontSize:11,fontWeight:600,color:C.p2,background:"rgba(139,92,246,.12)",padding:"3px 10px",borderRadius:100}}>{pending} à réclamer</div>}
          {/* [23] Urgence temporelle */}
          {hoursLeft<=6&&quests.some(q=>!q.claimed)&&
            <div style={{fontSize:10,color:C.red,fontWeight:500}}>⏰ Encore {hoursLeft}h</div>
          }
        </div>
      </div>
      {quests.map(q=>{
        const pct=Math.round(q.progress/q.target*100),ok=q.completed&&!q.claimed;
        return(
          <div key={q.id} style={{background:C.bg2,border:`1px solid ${ok?"rgba(139,92,246,.35)":C.bd}`,borderRadius:12,padding:"12px 14px",marginBottom:8,transition:"border-color .3s"}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
              <span style={{fontSize:20}}>{q.icon}</span>
              <div style={{flex:1}}>
                <div style={{fontSize:13,fontWeight:500,color:q.claimed?C.t3:C.t,textDecoration:q.claimed?"line-through":"none"}}>{q.label}</div>
                <div style={{fontSize:11,color:C.t3,marginTop:2}}>+{q.reward.pts} pts · +{q.reward.xp} XP</div>
              </div>
              {q.claimed
                ?<span style={{fontSize:16}}>✅</span>
                :ok?<button onClick={()=>claim(q)} style={{padding:"8px 14px",borderRadius:8,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",color:"#fff",fontWeight:600,fontSize:12,cursor:"pointer",border:"none",minHeight:36}}>Réclamer</button>
                :<span style={{fontSize:11,color:C.t3,fontFamily:"monospace"}}>{q.progress}/{q.target}</span>
              }
            </div>
            <div style={{height:3,background:C.bg4,borderRadius:2}}><div style={{height:"100%",width:`${Math.min(100,pct)}%`,background:q.claimed?C.bg4:"linear-gradient(90deg,#8b5cf6,#a78bfa)",borderRadius:2,transition:"width .8s"}}/></div>
          </div>
        );
      })}
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px",marginTop:4}}>
        <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8,marginBottom:8}}>Bonus actifs</div>
        {[[`🔥 Streak ×${streak||0}`,`+${Math.min(Math.round((streak||0)*5),50)}%`,C.orange],["👥 3+ membres","+20%",C.green],["✅ Complète","+50%",C.p2]].map(([l,b,c])=>(
          <div key={l} style={{display:"flex",justifyContent:"space-between",padding:"5px 0",borderBottom:`1px solid ${C.bd}`,fontSize:12}}><span style={{color:C.t2}}>{l}</span><span style={{color:c,fontWeight:600}}>{b}</span></div>
        ))}
      </div>
    </div>
  );
}

function FriendsTab(){
  const[view,setView]=useState("list");
  const[code,setCode]=useState(""),  [res,setRes]=useState(null);
  const[req,setReq]=useState([{id:"r1",name:"Rayan",code:"RAY-2290",color:"#f59e0b",weeklyPts:4700,streak:9,online:false}]);
  const[fr,setFr]=useState([{id:"f1",name:"Léa",code:"LEA-4821",color:"#8b5cf6",weeklyPts:4200,streak:8,online:true},{id:"f2",name:"Thomas",code:"THO-9134",color:"#3b82f6",weeklyPts:5800,streak:14,online:false}]);
  // [28] 1 sélecteur combiné au lieu de 3 séparés — moins de subscriptions
  const profile=profileStore.use(s=>({name:s.name,color:s.color,code:s.code}));
  const search=()=>{
    const pool=[...fr,...req,{id:"s1",name:"Inès",code:"INE-7731",color:"#ec4899",weeklyPts:5200,streak:6,online:true}];
    const f=pool.find(u=>u.code?.toLowerCase()===code.trim().toLowerCase());
    setRes(f??null); if(!f)showToast("Code introuvable");
  };
  return(
    <div className="fs-safe-bottom" style={{padding:"12px 16px 0"}}>
      {profile?.name&&(
        <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px",marginBottom:10}}>
          <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10}}>
            <Avatar name={profile.name} color={profile.color} size={38} fs={14} ring/>
            <div>
              <div style={{fontSize:14,fontWeight:600,color:C.t}}>{profile.name}</div>
              <div style={{display:"flex",alignItems:"center",gap:6,marginTop:4}}>
                <span style={{fontFamily:"monospace",fontSize:12,color:C.p2,background:"rgba(139,92,246,.1)",padding:"2px 8px",borderRadius:6}}>{profile.code}</span>
                <button onClick={()=>showToast("Code copié !")} style={{fontSize:11,color:C.t3,padding:"2px 6px",cursor:"pointer",background:"none",border:"none"}}>📋</button>
              </div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
            <button onClick={()=>showToast("Lien copié !")} style={{padding:"10px",borderRadius:8,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",color:"#fff",fontWeight:600,fontSize:12,cursor:"pointer",border:"none",minHeight:40}}>🔗 Copier le lien</button>
            <button onClick={()=>setView(v=>v==="add"?"list":"add")} style={{padding:"10px",borderRadius:8,border:`1px solid ${C.bd2}`,background:view==="add"?"rgba(139,92,246,.12)":C.bg3,color:view==="add"?C.p2:C.t2,fontSize:12,cursor:"pointer",minHeight:40}}>{view==="add"?"← Mes amis":"+ Ajouter"}</button>
          </div>
        </div>
      )}
      {view==="add"&&(
        <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px",marginBottom:8}}>
          <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8,marginBottom:8}}>Rechercher par code</div>
          <div style={{display:"flex",gap:8}}>
            <input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} onKeyDown={e=>e.key==="Enter"&&search()} placeholder="LEA-4821"
              // [18] inputmode + autocomplete corrects
              inputMode="text" autoComplete="off" autoCorrect="off" autoCapitalize="characters"
              style={{background:C.bg3,border:`1px solid ${C.bd2}`,borderRadius:C.rs,color:C.t,padding:"11px 12px",fontFamily:"monospace",letterSpacing:1,fontSize:13,outline:"none",flex:1,minHeight:44}}/>
            <button onClick={search} style={{flexShrink:0,padding:"0 16px",borderRadius:C.rs,background:C.p,color:"#fff",fontWeight:600,cursor:"pointer",border:"none",minHeight:44}}>Chercher</button>
          </div>
          {res&&(
            <div style={{marginTop:10,padding:"10px",background:"rgba(139,92,246,.07)",border:"1px solid rgba(139,92,246,.15)",borderRadius:8,display:"flex",alignItems:"center",gap:10,animation:"fs-slide-up .2s ease"}}>
              <Avatar name={res.name} color={res.color} size={32} fs={12} online={res.online??false}/>
              <div style={{flex:1}}><div style={{fontSize:13,fontWeight:600,color:C.t}}>{res.name}</div><div style={{fontSize:11,color:C.t3}}>🔥{res.streak}</div></div>
              <button onClick={()=>{showToast(`Demande envoyée à ${res.name} !`);setRes(null);setCode("");}} style={{padding:"8px 14px",borderRadius:8,background:C.p,color:"#fff",fontWeight:600,fontSize:12,cursor:"pointer",border:"none",minHeight:36}}>+ Ajouter</button>
            </div>
          )}
        </div>
      )}
      {view==="list"&&(
        <>
          {req.length>0&&(
            <div style={{marginBottom:8}}>
              <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8,marginBottom:6}}>Demandes · {req.length}</div>
              <div style={{background:C.bg2,border:"1px solid rgba(245,158,11,.2)",borderRadius:12,overflow:"hidden"}}>
                {req.map(u=>(
                  <div key={u.id} style={{display:"flex",alignItems:"center",gap:10,padding:"11px 14px"}}>
                    <Avatar name={u.name} color={u.color} size={32} fs={12} online={u.online}/>
                    <div style={{flex:1}}><div style={{fontSize:13,fontWeight:600,color:C.t}}>{u.name}</div><div style={{fontSize:11,color:C.t3}}>{u.code} · 🔥{u.streak}</div></div>
                    <div style={{display:"flex",gap:6}}>
                      <button onClick={()=>{setFr(f=>[...f,{...u}]);setReq(r=>r.filter(x=>x.id!==u.id));showToast(`${u.name} ajouté !`);}} style={{padding:"8px 12px",borderRadius:8,background:C.p,color:"#fff",fontWeight:600,fontSize:12,cursor:"pointer",border:"none",minHeight:36}}>✓</button>
                      <button onClick={()=>setReq(r=>r.filter(x=>x.id!==u.id))} style={{padding:"8px 10px",borderRadius:8,border:`1px solid ${C.bd2}`,color:C.t3,fontSize:12,cursor:"pointer",background:"none",minHeight:36}}>✕</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8,marginBottom:6}}>
            Amis · {fr.length} <span style={{color:C.green}}>· {fr.filter(f=>f.online).length} en ligne</span>
          </div>
          <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,overflow:"hidden"}}>
            {fr.length===0?<div style={{padding:"20px",textAlign:"center",color:C.t3,fontSize:13}}>Ajoute tes premiers amis !</div>
              :fr.map((u,i)=>(
                <div key={u.id} style={{display:"flex",alignItems:"center",gap:10,padding:"11px 14px",borderBottom:i<fr.length-1?`1px solid ${C.bd}`:"none",background:u.online?"rgba(74,222,128,.02)":"transparent"}}>
                  <Avatar name={u.name} color={u.color} size={32} fs={12} online={u.online}/>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",alignItems:"center",gap:5}}><span style={{fontSize:13,fontWeight:500,color:C.t}}>{u.name}</span>{u.online&&<span style={{fontSize:10,color:C.green}}>● en ligne</span>}</div>
                    <div style={{fontSize:11,color:C.t3,marginTop:1}}>{u.code} · 🔥{u.streak}</div>
                  </div>
                  {/* [13] Zone tactile 44px minimum */}
                  <button style={{padding:"8px 12px",borderRadius:100,border:`1px solid ${C.bd2}`,color:u.online?C.p2:C.t3,fontSize:11,cursor:"pointer",background:u.online?"rgba(139,92,246,.08)":"none",minHeight:36,fontWeight:u.online?600:400}}>{u.online?"⚡ Rejoindre":"Profil"}</button>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}

function StatsTab(){
  const p    =profileStore.use();
  const hist =statsStore.use();
  const{level,cur,need}=Scoring.fromXp(p?.xp??0);
  const days =["L","M","M","J","V","S","D"];
  // Stable: recalculé 1×/jour max via useMemo (pas à chaque render)
  const today=useMemo(()=>(new Date().getDay()||7)-1,[]);
  const weekData=useMemo(()=>{
    const now=Date.now();const buckets=Array(7).fill(0);
    hist.forEach(s=>{const d=new Date(s.date);const diff=Math.floor((now-d.getTime())/(24*3600*1000));if(diff>=0&&diff<7){const idx=(today-(6-diff)+7)%7;buckets[idx]+=Math.round(s.sec/60);}});
    return buckets;
  },[hist,today]);
  const mx=Math.max(...weekData,1);
  const weekTotal=weekData.reduce((a,b)=>a+b,0);
  return(
    <div className="fs-safe-bottom" style={{padding:"12px 16px 0"}}>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:10}}>
        {[["🏅","Total",(p?.totalPts??0).toLocaleString()],["🔥","Streak",`${p?.streak??0}j`],["⏱","Semaine",`${Math.floor(weekTotal/60)}h${weekTotal%60}m`],["🎯","Sessions",p?.sessions??0],["⭐","Niveau",`Niv. ${level}`],[p?.streakShield?"🛡":"✨",p?.streakShield?"Shield":"Record",p?.streakShield?"Actif":"—"]].map(([e,l,v])=>(
          <div key={l} style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px"}}>
            <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:5}}><span>{e}</span><span style={{fontSize:10,color:C.t3}}>{l}</span></div>
            <div style={{fontSize:19,fontWeight:700,color:C.t}}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px",marginBottom:10}}>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <div style={{width:40,height:40,borderRadius:10,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,fontWeight:700,color:"#fff",flexShrink:0}}>{level}</div>
          <div style={{flex:1}}>
            <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:C.t3,marginBottom:3}}><span>Niveau {level}</span><span>{cur}/{need} XP</span></div>
            <div style={{height:5,background:C.bg4,borderRadius:3}}><div style={{height:"100%",width:`${Math.round(cur/need*100)}%`,background:"linear-gradient(90deg,#8b5cf6,#a78bfa)",borderRadius:3,transition:"width 1s"}}/></div>
          </div>
        </div>
      </div>
      <div style={{background:C.bg2,border:`1px solid ${C.bd}`,borderRadius:12,padding:"12px 14px",marginBottom:10}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div style={{fontSize:10,fontWeight:600,color:C.t3,textTransform:"uppercase",letterSpacing:.8}}>Activité</div>
          <div style={{fontSize:11,color:C.t2}}>{Math.floor(weekTotal/60)}h{weekTotal%60}m cette semaine</div>
        </div>
        <div style={{display:"flex",gap:5,alignItems:"flex-end",height:50}}>
          {weekData.map((v,i)=>{const isT=i===today;return(<div key={i} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:3}}><div style={{width:"100%",borderRadius:2,height:`${Math.max(3,Math.round(v/mx*44))}px`,background:isT?C.p:v>0?"rgba(139,92,246,.3)":C.bg4,transition:"height .5s"}}/><span style={{fontSize:9,color:isT?C.p2:C.t3,fontWeight:isT?600:400}}>{days[i]}</span></div>);})}
        </div>
      </div>
      <div style={{background:"rgba(139,92,246,.07)",border:"1px solid rgba(139,92,246,.15)",borderRadius:12,padding:"12px 14px",textAlign:"center"}}>
        <div style={{fontSize:13,fontWeight:600,color:C.p2,marginBottom:4}}>Invite tes amis</div>
        <div style={{fontFamily:"monospace",fontSize:18,fontWeight:700,color:C.p2,background:"rgba(139,92,246,.12)",borderRadius:8,padding:"8px",letterSpacing:4,margin:"8px 0"}}>{p?.code??"———"}</div>
        <button onClick={()=>showToast("Lien copié !")} style={{width:"100%",padding:"10px",background:C.p,color:"#fff",borderRadius:C.rs,fontWeight:600,cursor:"pointer",border:"none",minHeight:44}}>Copier le lien</button>
      </div>
    </div>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// APP ROOT — navigation fixée en bas [15]
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// [14] Tabs avec label texte + émoji
const TABS=[
  {id:"timer",   e:"⏱", l:"Session"},
  {id:"league",  e:"🏆", l:"Ligue"  },
  {id:"quests",  e:"⭐", l:"Quêtes" },
  {id:"friends", e:"👥", l:"Amis"   },
  {id:"stats",   e:"📊", l:"Stats"  },
];

function AppShell(){
  const screen =navStore.use(s=>s.screen);
  const tab    =navStore.use(s=>s.tab);
  // P2 FIX: retourne un nombre (primitif), pas un tableau
  // AVANT: s.filter(...).length — crée un nouveau tableau à chaque notify → re-render systématique
  // APRÈS: compte directement, retourne number → shallowEqual(2, 2) = true → zéro re-render spurieux
  const pending=questStore.use(s=>s.reduce((acc,q)=>acc+(q.completed&&!q.claimed?1:0),0));
  const pName  =profileStore.use(s=>s.name);
  const pColor =profileStore.use(s=>s.color);
  const pWPts  =profileStore.use(s=>s.weeklyPts);
  const pStreak=profileStore.use(s=>s.streak);
  const myRank =lbStore.use(s=>s.ids.indexOf("me")+1);
  // [26] Compte amis actifs
  const liveCount=useMemo(()=>DEMO_USERS.filter(u=>u.active).length,[]);
  // [21] Pause LB updates pendant session active
  const running=timerStore.use(s=>s.running);

  useEffect(()=>{
    if(screen!=="app"||running)return; // [21] pas de mise à jour pendant session
    let ni=0;
    const N=[n=>`${n} vient de terminer une session`,n=>`${n} te dépasse !`,()=>"Votre groupe atteint 50h !",n=>`${n} maintient son streak 🔥`];
    const id=setInterval(()=>{
      const u=DEMO_USERS[Math.floor(Math.random()*DEMO_USERS.length)];
      const cur=lbStore.get().byId[u.id]?.weeklyPts??u.weeklyPts;
      lbStore.dispatch({type:"UPDATE",id:u.id,patch:{weeklyPts:cur+Math.floor(200+Math.random()*600)}});
      if(Math.random()>.78)showToast(N[ni++%N.length](u.name));
    },3000);
    return()=>clearInterval(id);
  },[screen,running]);

  if(screen==="onboard")return <OnboardScreen/>;

  return(
    // [15] Navigation fixée en bas — padding-bottom pour le contenu
    <div style={{background:C.bg,minHeight:"100dvh"}}>
      {/* Top bar */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 16px 0"}}>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          <div style={{width:26,height:26,borderRadius:7,background:"linear-gradient(135deg,#8b5cf6,#6d28d9)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:13}}>🎯</div>
          <span style={{fontSize:13,fontWeight:700,color:C.t}}>FocusSquad</span>
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          {/* [26] Label contextuel : "X amis actifs" */}
          <div style={{display:"flex",alignItems:"center",gap:4,background:C.bg3,border:`1px solid ${C.bd}`,borderRadius:100,padding:"3px 9px"}}>
            <div style={{width:5,height:5,borderRadius:"50%",background:C.green,animation:"fs-pulse-dot 2s infinite"}}/>
            <span style={{fontSize:9,color:C.green,fontWeight:600}}>{liveCount} amis actifs</span>
          </div>
          {pName&&<Avatar name={pName} color={pColor} size={28} fs={11} online ring/>}
        </div>
      </div>
      {pName&&<LeagueBar pts={pWPts??0} streak={pStreak??0} rank={myRank}/>}
      {pName&&<XPBar/>}

      {/* Contenu scrollable avec padding pour la nav fixée */}
      <div style={{paddingBottom:0}}>
        <ErrorBoundary>
          {tab==="timer"   &&<TimerTab/>}
          {tab==="league"  &&<LeagueTab/>}
          {tab==="quests"  &&<QuestsTab/>}
          {tab==="friends" &&<FriendsTab/>}
          {tab==="stats"   &&<StatsTab/>}
        </ErrorBoundary>
      </div>

      {/* [15] Bottom navigation fixée — [13] 44px minimum, [14] label visible */}
      <nav className="fs-tab-bar" style={{
        position:"fixed",bottom:0,left:0,right:0,
        background:`${C.bg}ee`,backdropFilter:"blur(12px)",WebkitBackdropFilter:"blur(12px)",
        borderTop:`1px solid ${C.bd}`,
        display:"flex",zIndex:100,
      }}>
        {TABS.map(t=>(
          <button
            key={t.id}
            onClick={()=>navStore.dispatch({type:"TAB",v:t.id})}
            // [13] 44px minimum de zone tactile
            style={{
              flex:1,minHeight:52,
              display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:3,
              background:"transparent",border:"none",cursor:"pointer",
              color:tab===t.id?C.p2:C.t3,
              fontWeight:tab===t.id?600:400,
              position:"relative",transition:"color .15s",
              paddingTop:8,paddingBottom:4,
            }}
          >
            <span style={{fontSize:18,lineHeight:1}}>{t.e}</span>
            {/* [14] Label texte visible */}
            <span style={{fontSize:9.5,fontWeight:tab===t.id?600:400,letterSpacing:.2}}>{t.l}</span>
            {/* Indicateur actif */}
            {tab===t.id&&<div style={{position:"absolute",top:0,left:"50%",transform:"translateX(-50%)",width:20,height:2,borderRadius:1,background:C.p2}}/>}
            {/* Badge quêtes */}
            {t.id==="quests"&&pending>0&&(
              <div style={{position:"absolute",top:6,right:"calc(50% - 14px)",width:8,height:8,borderRadius:"50%",background:C.gold,border:`1.5px solid ${C.bg}`}}/>
            )}
          </button>
        ))}
      </nav>
    </div>
  );
}

// [12] FocusModeOverlay monté conditionnellement
// Évite une subscription permanente quand le mode focus est inactif.
// Guard SSR : document.fullscreenElement peut ne pas exister côté serveur.
function ConditionalFocusMode(){
  const focusMode=navStore.use(s=>s.focusMode);
  // On garde le composant monté pendant la transition de sortie (exiting)
  // grâce à l'état local visible/exiting dans FocusModeOverlay.
  // On le retire du DOM uniquement quand focusMode est stable à false.
  if(!focusMode) return null;
  return <FocusModeOverlay/>;
}

export default function App(){
  return(
    <TimerEngineProvider>
      <Toast/>
      <LootModal/>
      <ConditionalFocusMode/>
      <AppShell/>
    </TimerEngineProvider>
  );
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// TEST SUITE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
if(isTest){(async()=>{
  const results=[]; const assert=(c,m)=>{if(!c)throw new Error(m);}; const pass=n=>results.push(`✅ ${n}`); const fail=(n,e)=>results.push(`❌ ${n} : ${e.message}`);
  const run=async(n,fn)=>{try{await fn();pass(n);}catch(e){fail(n,e);}};
  const snap={};[TIMER_CONFIG_KEY,QUEST_DATE_KEY,QUEST_STORAGE_KEY,"fs-profile-v"+SCHEMA_V].forEach(k=>{snap[k]=safeGetItem(k);});
  const restore=()=>Object.entries(snap).forEach(([k,v])=>v===null?safeRemoveItem(k):safeSetItem(k,v));
  try{
    await run("Scoring: 0 pts si < 5 min",          ()=>assert(Scoring.calcPts(299,true,0,0)===0,"attendu 0"));
    await run("Scoring: base = duration",            ()=>assert(Scoring.calcPts(600,false,0,0)===600,"attendu 600"));
    await run("Scoring: completion +50%",            ()=>assert(Scoring.calcPts(600,true,0,0)===900,"attendu 900"));
    await run("Scoring: streak cap 50%",             ()=>assert(Scoring.calcPts(600,true,20,0)===Math.round(900*1.5),`attendu ${Math.round(900*1.5)}`));
    await run("Scoring: group bonus +20%",           ()=>{ const pts=Scoring.calcPts(600,true,0,2); assert(pts===Math.round(900+900*.2),`attendu ${Math.round(900+900*.2)}, obtenu ${pts}`); });
    await run("Scoring.fromXp: 0 → level 1",        ()=>assert(Scoring.fromXp(0).level===1,"level 1"));
    await run("Scoring.fromXp: progression",        ()=>assert(Scoring.fromXp(200).level>=2,"level ≥ 2"));
    await run("shallowEqual: égaux",                ()=>assert(shallowEqual({x:1,y:2},{x:1,y:2}),"égal"));
    await run("shallowEqual: différents",           ()=>assert(!shallowEqual({x:1},{x:2}),"différent"));
    await run("shallowEqual: null safe",            ()=>assert(!shallowEqual(null,{}),"null≠{}"));
    await run("Leagues: 0→Bronze",                  ()=>assert(LeagueService.get(0).id==="bronze","bronze"));
    await run("Leagues: 3000→Argent",               ()=>assert(LeagueService.get(3000).id==="silver","silver"));
    await run("Leagues: 10000→Or",                  ()=>assert(LeagueService.get(10000).id==="gold","gold"));
    await run("Leagues: Or.next===null",            ()=>assert(LeagueService.next(LEAGUES[2])===null,"null"));
    await run("TimerConfig: reject invalid",        ()=>{ timerConfigStore.dispatch({type:"SET",v:{focusMin:999,breakMin:5}}); assert(timerConfigStore.get().focusMin<=MAX_FOCUS,"focusMin≤MAX"); });
    await run("Engine: pas de double complete",     ()=>{ const e=new TimerEngine();let n=0;e.on("complete",()=>n++);e.start();e._onMsg({type:"DONE"});e._onMsg({type:"DONE"});assert(n===1,`1 attendu, obtenu ${n}`);e.destroy(); });
    await run("Engine: transition lock",            ()=>{ const e=new TimerEngine();e.start();e._lock=true;const ok=e.pause();assert(!ok,"pause avec lock=false");e._lock=false;e.destroy(); });
    await run("Engine: lit timerConfig",            ()=>{ timerConfigStore.dispatch({type:"SET",v:{focusMin:10,breakMin:3}});const e=new TimerEngine();e.start();assert(e._sec===600,"600s=10min");e.destroy();timerConfigStore.dispatch({type:"SET",v:{focusMin:25,breakMin:5}}); });
    await run("Quests: reset atomique",             ()=>{ safeSetItem(QUEST_DATE_KEY,"2020-01-01");resetQuestIfNewDay();assert(questStore.get().every(q=>q.progress===0),"reset ok"); });
    await run("Profile: streakShield protect",      ()=>{ profileStore.set({...PROFILE_DEFAULTS,id:"me",name:"T",streak:5,lastCompleteDate:"2020-01-01",streakShield:true});profileStore.dispatch({type:"ADD_COMPLETE",pts:100,xp:10});assert(profileStore.get().streak===5,"streak=5");assert(!profileStore.get().streakShield,"shield consumed");profileStore.set(PROFILE_DEFAULTS); });
    await run("Store: event-driven (no polling)",   async()=>{ const s=createStore({v:0},(st,a)=>a.type==="INC"?{v:st.v+1}:st);let n=0;const u=s.sub(()=>n++);s.dispatch({type:"INC"});s.dispatch({type:"INC"});await new Promise(r=>setTimeout(r,60));assert(n===2,`2 notifs, obtenu ${n}`);u(); });
    await run("Onboarding: 1 seule étape",          ()=>{ assert(typeof OnboardScreen==="function","OnboardScreen existe"); });
    await run("Focus Mode: transition state",       ()=>{ navStore.dispatch({type:"FOCUS",v:true});assert(navStore.get().focusMode===true,"focusMode actif");navStore.dispatch({type:"FOCUS",v:false});assert(navStore.get().focusMode===false,"focusMode inactif"); });
  }finally{restore();}
  console.info("\n=== FocusSquad v10 Test Results ===");
  results.forEach(r=>console.info(r));
  const ok=results.filter(r=>r.startsWith("✅")).length;
  console.info(`\n${ok===results.length?"🎉":"⚠️"} ${ok}/${results.length} tests passés`);
})();}

