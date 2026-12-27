/* BU Calendar Glass Card - v1.0.0
 * Home Assistant Lovelace custom card
 */
const CARD_VERSION = "1.3.0";
const DEFAULT_CONFIG = {
  type: "custom:bu-calendar-glass-card",
  name: "BU Calendar",
  calendars: [
    { entity: "calendar.familie_ueckert", name: "Familie ueckert", color: "#3988ff" },
    { entity: "calendar.feiertage_in_deutschland", name: "Feiertage", color: "#35c979" },
    { entity: "calendar.geburtstage", name: "Geburtstage", color: "#a76bff" }
  ],
  default_view: "week",
  week_start: "monday",
  show_description: true,
  refresh_interval: 5,
  glass_opacity: 88,
  font_size: "medium",
  day_height: "normal",
  animations: true
};

class BUCalendarGlassCard extends HTMLElement {
  static getConfigElement() {
    return document.createElement("bu-calendar-glass-card-editor");
  }
  static getStubConfig() {
    return {
      type: "custom:bu-calendar-glass-card",
      name: "BU Calendar",
      default_view: "week",
      week_start: "monday",
      refresh_interval: 5,
      calendars: DEFAULT_CONFIG.calendars.map(c => ({ ...c }))
    };
  }
  constructor() {
    super();
    this.attachShadow({mode:"open"});
    this._config = null;
    this._hass = null;
    this._events = [];
    this._selectedDate = this._dateKey(new Date());
    this._view = "week";
    this._loading = false;
    this._lastFetch = 0;
  }
  setConfig(config) {
    if (!config) throw new Error("Bitte eine Konfiguration angeben.");
    this._config = { ...DEFAULT_CONFIG, ...config };
    this._config.calendars = (config.calendars || DEFAULT_CONFIG.calendars).map((c, i) => ({
      ...DEFAULT_CONFIG.calendars[i], ...c
    }));
    this._view = config.default_view || "week";
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    this._render();
    this._fetchEvents();
  }
  getCardSize() { return 7; }
  _dateKey(d) {
    const y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,"0"), day=String(d.getDate()).padStart(2,"0");
    return `${y}-${m}-${day}`;
  }
  _parseDate(value) {
    if (!value) return new Date();
    // Google Calendar all-day dates are YYYY-MM-DD and represent local
    // calendar dates, not UTC instants. Parse them as local midnight.
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split("-").map(Number);
      return new Date(y, m - 1, d, 0, 0, 0, 0);
    }
    const d = new Date(value);
    return isNaN(d) ? new Date() : d;
  }
  _startOfWeek(d) {
    const x = new Date(d); x.setHours(0,0,0,0);
    const day = x.getDay();
    const offset = this._config.week_start === "sunday" ? -day : -(day + 6) % 7;
    x.setDate(x.getDate()+offset); return x;
  }
  async _fetchEvents() {
    if (!this._hass || !this._config || this._loading) return;
    const now = Date.now();
    const mins = Number(this._config.refresh_interval || 5);
    if (now - this._lastFetch < mins*60*1000) return;
    this._loading = true; this._lastFetch = now;
    const start = new Date(); start.setMonth(start.getMonth()-1); start.setHours(0,0,0,0);
    const end = new Date(); end.setFullYear(end.getFullYear()+1); end.setHours(23,59,59,999);
    const all = [];
    for (const cal of this._config.calendars || []) {
      if (cal.enabled === false || !cal.entity || !this._hass.states[cal.entity]) continue;
      try {
        const params = `?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
        // Home Assistant's calendar REST endpoint returns an array; all-day
        // events use start.date/end.date, timed events use start.dateTime/end.dateTime.
        const result = await this._hass.callApi("GET", `calendars/${encodeURIComponent(cal.entity)}${params}`);
        (Array.isArray(result) ? result : []).forEach(ev => {
          const startValue = ev.start?.dateTime || ev.start?.date || ev.start;
          const endValue = ev.end?.dateTime || ev.end?.date || ev.end;
          all.push({
            ...ev,
            start: startValue,
            end: endValue,
            entity: cal.entity,
            calendarName: cal.name || cal.entity,
            color: cal.color || "#3988ff"
          });
        });
      } catch (err) {
        console.warn("BU Calendar: Termine konnten nicht geladen werden", cal.entity, err);
      }
    }
    this._events = all.sort((a,b)=>this._parseDate(a.start).getTime()-this._parseDate(b.start).getTime());
    this._loading = false; this._render();
  }
  _move(delta) {
    const d = this._parseDate(this._selectedDate);
    if (this._view === "week") d.setDate(d.getDate()+delta*7);
    else if (this._view === "month") d.setMonth(d.getMonth()+delta);
    else d.setFullYear(d.getFullYear()+delta);
    this._selectedDate = this._dateKey(d); this._render();
  }
  _eventsForDay(key) {
    return this._events.filter(e => {
      const startValue = e.start;
      const endValue = e.end || e.start;
      const startDate = this._parseDate(startValue);
      const startKey = this._dateKey(startDate);

      // For all-day events Google uses an exclusive end date. For example,
      // 24 Dec -> 25 Dec means the event belongs only to 24 Dec.
      if (typeof startValue === "string" && /^\d{4}-\d{2}-\d{2}$/.test(startValue) &&
          typeof endValue === "string" && /^\d{4}-\d{2}-\d{2}$/.test(endValue)) {
        return key >= startKey && key < endValue;
      }

      // Timed events use instants; subtract 1 ms from the exclusive end
      // so an event ending exactly at midnight is not shown on the next day.
      const endDate = this._parseDate(endValue);
      endDate.setMilliseconds(endDate.getMilliseconds() - 1);
      return key >= startKey && key <= this._dateKey(endDate);
    });
  }
  _fmt(d, opts) { return new Intl.DateTimeFormat("de-DE", opts).format(d); }
  _eventTime(e) {
    const d=this._parseDate(e.start);
    return String(e.start || "").length <= 10 ? "Ganztägig" : this._fmt(d,{hour:"2-digit",minute:"2-digit"});
  }
  _render() {
    if (!this.shadowRoot || !this._config) return;
    const d=this._parseDate(this._selectedDate);
    const title = this._view==="year" ? String(d.getFullYear()) :
      this._view==="month" ? this._fmt(d,{month:"long",year:"numeric"}) :
      `KW ${this._weekNumber(d)} · ${this._fmt(this._startOfWeek(d),{day:"2-digit",month:"short"})} – ${this._fmt(new Date(this._startOfWeek(d).getTime()+6*86400000),{day:"2-digit",month:"short",year:"numeric"})}`;
    const opacity = Math.min(100, Math.max(20, Number(this._config.glass_opacity ?? 88))) / 100;
    const fontSize = ({small:"12px",medium:"14px",large:"16px"})[this._config.font_size] || "14px";
    const dayHeight = ({compact:"58px",normal:"84px",large:"112px"})[this._config.day_height] || "84px";
    this.shadowRoot.innerHTML = `<style>
      :host{display:block;color:var(--primary-text-color);font-family:var(--paper-font-body1_-_font-family,Arial)}
      .shell{background:linear-gradient(135deg,rgba(35,42,58,var(--bu-opacity,.88)),rgba(15,20,31,calc(var(--bu-opacity,.88) - .06)));border:1px solid rgba(255,255,255,.13);border-radius:24px;padding:18px;box-shadow:0 12px 35px rgba(0,0,0,.22);backdrop-filter:blur(18px);overflow:hidden;font-size:var(--bu-font,14px)}
      .shell.animated{animation:buGlow 8s ease-in-out infinite alternate}
      @keyframes buGlow{from{box-shadow:0 12px 32px rgba(0,0,0,.2)}to{box-shadow:0 14px 38px rgba(65,130,255,.16)}}
      .day{min-height:var(--bu-day-height,84px)}
      .top{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
      .heading{font-size:21px;font-weight:700;letter-spacing:.2px}.sub{opacity:.65;font-size:12px;margin-top:3px}
      .actions,.tabs{display:flex;gap:6px;align-items:center}.btn{border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.07);color:inherit;border-radius:12px;padding:8px 11px;cursor:pointer;font-size:13px}
      .btn.active{background:rgba(90,150,255,.24);border-color:rgba(100,160,255,.5)}
      .nav{display:flex;align-items:center;gap:8px;margin:17px 0 12px}.period{font-weight:600;flex:1;text-align:center;text-transform:capitalize}
      .grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:7px}.dow{text-align:center;font-size:11px;opacity:.65;padding:5px}
      .day{min-height:84px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.045);border-radius:13px;padding:8px;cursor:pointer;min-width:0}
      .day.selected{outline:2px solid rgba(100,165,255,.85);background:rgba(65,125,230,.16)}
      .day.today .num{color:#8dbbff;font-weight:800}.num{font-size:13px}.dots{display:flex;gap:3px;margin-top:8px;flex-wrap:wrap}.dot{width:7px;height:7px;border-radius:50%}
      .mini{font-size:10px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:5px}
      .monthgrid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}.monthgrid .day{min-height:66px}
      .yeargrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}.monthbox{border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.045);border-radius:14px;padding:10px;cursor:pointer}.monthbox strong{display:block;text-transform:capitalize;margin-bottom:7px}.monthdays{display:grid;grid-template-columns:repeat(7,1fr);gap:3px}.monthdays span{font-size:9px;text-align:center;opacity:.72;padding:2px 0}.monthdays .has{color:#9bc2ff;font-weight:bold}
      .details{margin-top:17px;border-top:1px solid rgba(255,255,255,.12);padding-top:14px}.detailtitle{font-weight:700;margin-bottom:10px}.event{display:flex;gap:10px;padding:10px 11px;margin:7px 0;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.07);border-radius:13px}.stripe{width:4px;border-radius:5px;flex:none}.eventmain{min-width:0;flex:1}.eventname{font-weight:600}.meta{font-size:11px;opacity:.68;margin-top:3px}.empty{opacity:.6;font-size:13px;padding:12px 2px}
      @media(max-width:600px){.shell{padding:12px}.day{min-height:62px;padding:6px}.mini{display:none}.yeargrid{grid-template-columns:repeat(2,minmax(0,1fr))}.heading{font-size:18px}}
      /* BU Home Dashboard inspired warm smoked-glass design */
      .shell{
        background:
          radial-gradient(ellipse at 10% 0%,rgba(255,205,151,.13),transparent 42%),
          radial-gradient(ellipse at 92% 8%,rgba(255,157,83,.10),transparent 38%),
          linear-gradient(135deg,rgba(75,67,60,var(--bu-opacity,.88)),rgba(35,32,31,calc(var(--bu-opacity,.88) - .05)));
        border:1px solid rgba(235,220,203,.30);
        box-shadow:0 18px 48px rgba(0,0,0,.36),inset 0 1px 0 rgba(255,255,255,.15);
        backdrop-filter:blur(20px) saturate(125%);
      }
      .shell:before{
        content:"";position:absolute;inset:0;pointer-events:none;border-radius:inherit;
        background:linear-gradient(120deg,rgba(255,245,226,.09),transparent 32%,transparent 68%,rgba(255,185,120,.05));
      }
      .shell>*{position:relative}
      .heading{color:#f5f0e9;letter-spacing:-.35px;text-shadow:0 1px 8px rgba(0,0,0,.25)}
      .sub{color:rgba(238,229,217,.68)}
      .btn{
        color:#f0ece6;border:1px solid rgba(238,225,207,.24);
        background:linear-gradient(145deg,rgba(83,75,68,.65),rgba(35,32,31,.72));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 4px 12px rgba(0,0,0,.12);
        transition:all .18s ease;
      }
      .btn:hover{border-color:rgba(255,193,128,.55);box-shadow:0 0 14px rgba(255,168,75,.12);transform:translateY(-1px)}
      .btn.active{
        color:#fff4e5;background:linear-gradient(135deg,rgba(197,123,55,.38),rgba(91,72,61,.7));
        border-color:rgba(255,184,105,.65);box-shadow:0 0 14px rgba(255,159,61,.12),inset 0 1px 0 rgba(255,255,255,.12)
      }
      .period{color:#f4eee6;text-shadow:0 1px 8px rgba(0,0,0,.25)}
      .dow{color:rgba(239,231,220,.68);letter-spacing:.35px}
      .day{
        position:relative;overflow:hidden;
        border:1px solid rgba(237,224,208,.19);
        background:linear-gradient(145deg,rgba(111,101,91,.38),rgba(47,44,43,.52));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.075),0 4px 12px rgba(0,0,0,.10);
        transition:border-color .18s ease,background .18s ease,box-shadow .18s ease,transform .18s ease;
      }
      .day:hover{border-color:rgba(255,191,119,.55);background:linear-gradient(145deg,rgba(130,111,91,.46),rgba(57,48,42,.62));box-shadow:0 0 16px rgba(255,174,91,.12);transform:translateY(-1px)}
      .day.selected{outline:none;border-color:#e5a65f;background:linear-gradient(145deg,rgba(164,112,65,.42),rgba(57,48,43,.7));box-shadow:0 0 0 1px rgba(238,178,111,.3),0 0 18px rgba(255,165,73,.16),inset 0 0 16px rgba(255,205,145,.06)}
      .day.today .num{color:#ffc06d;text-shadow:0 0 10px rgba(255,174,76,.38)}
      .num{color:#f1ece5;font-weight:600}
      .dot{box-shadow:0 0 7px currentColor}
      .mini{color:#eee4d8;opacity:.92}
      .monthbox{border:1px solid rgba(237,224,208,.19);background:linear-gradient(145deg,rgba(111,101,91,.38),rgba(47,44,43,.52));box-shadow:inset 0 1px 0 rgba(255,255,255,.07)}
      .monthbox:hover{border-color:rgba(255,191,119,.55);box-shadow:0 0 16px rgba(255,174,91,.12)}
      .monthdays .has{color:#ffc06d;text-shadow:0 0 8px rgba(255,174,76,.25)}
      .details{border-top-color:rgba(237,224,208,.2)}
      .detailtitle{color:#f4eee6}
      .event{background:linear-gradient(110deg,rgba(105,93,81,.40),rgba(42,39,37,.55));border:1px solid rgba(237,224,208,.17);box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
      .eventname{color:#f6f0e8}
      .meta{color:rgba(238,229,217,.68)}
      .empty{color:rgba(238,229,217,.62)}
      @media(prefers-reduced-motion:reduce){.shell.animated{animation:none}.btn,.day,.monthbox{transition:none}}

    </style>
    <div class="shell ${this._config.animations === false ? "" : "animated"}" style="--bu-opacity:${opacity};--bu-font:${fontSize};--bu-day-height:${dayHeight}">
      <div class="top"><div><div class="heading">${this._esc(this._config.name||"BU Calendar")}</div><div class="sub">Google Kalender · Familie · Feiertage · Geburtstage</div></div>
        <div class="tabs">${["week","month","year"].map(v=>`<button class="btn ${this._view===v?"active":""}" data-view="${v}">${v==="week"?"Woche":v==="month"?"Monat":"Jahr"}</button>`).join("")}</div>
      </div>
      <div class="nav"><button class="btn" data-move="-1">‹</button><div class="period">${title}</div><button class="btn" data-move="1">›</button><button class="btn" data-today>Heute</button></div>
      <div id="calendar">${this._view==="year"?this._renderYear(d):this._renderGrid(d)}</div>
      <div class="details"><div class="detailtitle">Termine am ${this._fmt(d,{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</div>${this._renderDetails(this._selectedDate)}</div>
    </div>`;
    this.shadowRoot.querySelectorAll("[data-view]").forEach(b=>b.addEventListener("click",()=>{this._view=b.dataset.view;this._render();}));
    this.shadowRoot.querySelectorAll("[data-move]").forEach(b=>b.addEventListener("click",()=>this._move(Number(b.dataset.move))));
    this.shadowRoot.querySelector("[data-today]").addEventListener("click",()=>{this._selectedDate=this._dateKey(new Date());this._render();});
    this.shadowRoot.querySelectorAll("[data-date]").forEach(b=>b.addEventListener("click",()=>{this._selectedDate=b.dataset.date;this._render();}));
    this.shadowRoot.querySelectorAll("[data-month]").forEach(b=>b.addEventListener("click",()=>{const x=new Date(d);x.setMonth(Number(b.dataset.month));this._selectedDate=this._dateKey(x);this._view="month";this._render();}));
  }
  _renderGrid(d) {
    let start, count;
    if(this._view==="week"){start=this._startOfWeek(d);count=7;}
    else {start=new Date(d.getFullYear(),d.getMonth(),1);start.setDate(start.getDate()-((start.getDay()+6)%7));count=42;}
    let out=`<div class="grid">${["Mo","Di","Mi","Do","Fr","Sa","So"].map(x=>`<div class="dow">${x}</div>`).join("")}</div><div class="${this._view==="month"?"monthgrid":"grid"}">`;
    for(let i=0;i<count;i++){const day=new Date(start);day.setDate(start.getDate()+i);const key=this._dateKey(day), ev=this._eventsForDay(key);
      const selected=key===this._selectedDate, today=key===this._dateKey(new Date());
      const previews=ev.slice(0,this._view==="week"?2:1).map(e=>`<div class="mini">${this._esc(e.summary||"Termin")}</div>`).join("");
      out+=`<button class="day ${selected?"selected":""} ${today?"today":""}" data-date="${key}"><div class="num">${day.getDate()}</div><div class="dots">${ev.slice(0,5).map(e=>`<i class="dot" style="background:${this._safeColor(e.color)}"></i>`).join("")}</div>${previews}</button>`;
    }
    return out+"</div>";
  }
  _renderYear(d) {
    let out='<div class="yeargrid">';
    const todayKey=this._dateKey(new Date());
    const selected=new Date(this._selectedDate+"T12:00:00");
    for(let m=0;m<12;m++){
      const first=new Date(d.getFullYear(),m,1), days=new Date(d.getFullYear(),m+1,0).getDate(), offset=(first.getDay()+6)%7;
      let eventDays=0, eventDots="";
      for(let day=1;day<=days;day++){
        const key=this._dateKey(new Date(d.getFullYear(),m,day));
        const dayEvents=this._eventsForDay(key);
        if(dayEvents.length){eventDays++;eventDots+=`<i class="monthdot" style="background:${this._safeColor(dayEvents[0].color)}"></i>`;}
      }
      out+=`<button class="monthbox ${selected.getFullYear()===d.getFullYear()&&selected.getMonth()===m?"monthselected":""}" data-month="${m}">
        <div class="monthhead"><strong>${this._fmt(first,{month:"long"})}</strong><span class="monthcount">${eventDays} ${eventDays===1?"Tag":"Tage"}</span></div>
        <div class="monthweek">${["M","D","M","D","F","S","S"].map(x=>`<span>${x}</span>`).join("")}</div>
        <div class="monthdays">`;
      for(let i=0;i<offset;i++)out+="<span></span>";
      for(let day=1;day<=days;day++){
        const key=this._dateKey(new Date(d.getFullYear(),m,day)), has=this._eventsForDay(key).length>0;
        out+=`<span class="${has?"has":""} ${key===todayKey?"monthtoday":""} ${key===this._selectedDate?"monthchosen":""}">${day}</span>`;
      }
      out+=`</div><div class="monthfoot">${eventDots||'<span class="monthnone">Keine Termine</span>'}</div></button>`;
    }
    return out+"</div>";
  }
  _renderDetails(key) {
    const ev=this._eventsForDay(key);
    if(!ev.length)return '<div class="empty">Keine Termine an diesem Tag.</div>';
    return ev.map(e=>`<div class="event"><div class="stripe" style="background:${this._safeColor(e.color)}"></div><div class="eventmain"><div class="eventname">${this._esc(e.summary||"Termin")}</div><div class="meta">${this._eventTime(e)} · ${this._esc(e.calendarName)}</div>${this._config.show_description&&e.description?`<div class="meta">${this._esc(e.description)}</div>`:""}</div></div>`).join("");
  }
  _weekNumber(d){const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()));x.setUTCDate(x.getUTCDate()+4-(x.getUTCDay()||7));const y=new Date(Date.UTC(x.getUTCFullYear(),0,1));return Math.ceil((((x-y)/86400000)+1)/7);}
  _safeColor(c){return /^#[0-9a-f]{6}$/i.test(c||"")?c:"#3988ff";}
  _esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
}

class BUCalendarGlassCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = {
      ...DEFAULT_CONFIG,
      ...config,
      calendars: (config.calendars || DEFAULT_CONFIG.calendars).map((cal, i) => ({
        ...DEFAULT_CONFIG.calendars[i], ...cal
      }))
    };
    this._render();
  }
  set hass(hass) { this._hass = hass; }
  _render() {
    if (!this._config) return;
    const c = this._config;
    this.innerHTML = `<style>
      .wrap{display:grid;gap:14px;color:var(--primary-text-color)}
      .section{border:1px solid var(--divider-color);border-radius:12px;padding:12px;display:grid;gap:10px}
      .section h3{font-size:14px;margin:0;font-weight:650}
      .row{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end}
      label{display:block;font-size:12px;opacity:.78;margin-bottom:5px}
      input:not([type=checkbox]):not([type=color]),select{box-sizing:border-box;width:100%;padding:8px;border:1px solid var(--divider-color);border-radius:8px;background:var(--card-background-color);color:var(--primary-text-color)}
      input[type=color]{width:100%;height:36px;border:1px solid var(--divider-color);border-radius:8px;background:var(--card-background-color);padding:3px}
      input[type=range]{width:100%}
      .cal{display:grid;grid-template-columns:minmax(0,1fr) 84px 54px;gap:8px;align-items:end;padding:10px;border:1px solid var(--divider-color);border-radius:10px}
      .toggle{display:flex;align-items:center;gap:8px;font-size:13px}
      .hint{font-size:11px;opacity:.65}
      @media(max-width:500px){.row{grid-template-columns:1fr}.cal{grid-template-columns:minmax(0,1fr) 70px}}
    

      /* BU visionOS-inspired spatial glass */
      .shell{
        position:relative; isolation:isolate; overflow:hidden;
        background:
          radial-gradient(ellipse at 18% -12%,rgba(255,255,255,.19),transparent 42%),
          radial-gradient(ellipse at 94% 0%,rgba(122,169,255,.12),transparent 36%),
          linear-gradient(145deg,rgba(42,48,59,.66),rgba(17,21,29,.76));
        border:1px solid rgba(255,255,255,.23);
        border-radius:28px;
        box-shadow:0 24px 70px rgba(0,0,0,.32),inset 0 1px 0 rgba(255,255,255,.22),inset 0 -1px 0 rgba(255,255,255,.05);
        -webkit-backdrop-filter:blur(34px) saturate(155%);
        backdrop-filter:blur(34px) saturate(155%);
      }
      .shell:before{
        content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;border-radius:inherit;
        background:linear-gradient(118deg,rgba(255,255,255,.12),transparent 24%,transparent 72%,rgba(164,190,255,.07));
      }
      .shell:after{
        content:"";position:absolute;left:8%;right:8%;top:0;height:1px;pointer-events:none;
        background:linear-gradient(90deg,transparent,rgba(255,255,255,.42),transparent);
      }
      .shell>*{position:relative}
      .heading{color:rgba(255,255,255,.96);font-weight:650;letter-spacing:-.45px;text-shadow:0 1px 10px rgba(0,0,0,.18)}
      .sub{color:rgba(235,241,250,.68)}
      .btn{
        color:rgba(255,255,255,.91);
        border:1px solid rgba(255,255,255,.19);
        border-radius:999px;
        background:linear-gradient(145deg,rgba(255,255,255,.13),rgba(255,255,255,.055));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.16),0 6px 18px rgba(0,0,0,.12);
        -webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);
        transition:transform .2s ease,border-color .2s ease,background .2s ease,box-shadow .2s ease;
      }
      .btn:hover{transform:translateY(-1px);border-color:rgba(255,255,255,.38);background:rgba(255,255,255,.15);box-shadow:0 8px 22px rgba(0,0,0,.16),inset 0 1px 0 rgba(255,255,255,.2)}
      .btn.active{
        color:#fff;background:linear-gradient(145deg,rgba(104,166,255,.34),rgba(111,132,190,.19));
        border-color:rgba(174,207,255,.52);box-shadow:0 0 0 1px rgba(160,198,255,.10),0 7px 22px rgba(54,111,205,.18),inset 0 1px 0 rgba(255,255,255,.22)
      }
      .period{color:rgba(255,255,255,.94);font-weight:620}
      .dow{color:rgba(230,237,248,.62);font-weight:600;letter-spacing:.25px}
      .day,.monthbox{
        position:relative;overflow:hidden;
        border:1px solid rgba(255,255,255,.14);
        border-radius:19px;
        background:linear-gradient(145deg,rgba(255,255,255,.105),rgba(255,255,255,.045));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 8px 22px rgba(0,0,0,.10);
        -webkit-backdrop-filter:blur(18px) saturate(135%);backdrop-filter:blur(18px) saturate(135%);
        transition:transform .2s ease,border-color .2s ease,background .2s ease,box-shadow .2s ease;
      }
      .day:hover,.monthbox:hover{
        transform:translateY(-1px);border-color:rgba(255,255,255,.31);
        background:linear-gradient(145deg,rgba(255,255,255,.16),rgba(255,255,255,.065));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 10px 26px rgba(0,0,0,.15)
      }
      .day.selected{
        outline:none;border-color:rgba(151,194,255,.72);
        background:linear-gradient(145deg,rgba(104,166,255,.25),rgba(117,143,201,.12));
        box-shadow:0 0 0 1px rgba(151,194,255,.18),0 0 25px rgba(91,151,255,.15),inset 0 1px 0 rgba(255,255,255,.22)
      }
      .day.today .num{color:#d8eaff;text-shadow:0 0 12px rgba(130,185,255,.45)}
      .num{color:rgba(255,255,255,.91);font-weight:600}
      .dot{box-shadow:0 0 8px currentColor}
      .mini{color:rgba(244,247,252,.86)}
      .monthdays .has{color:#d4e7ff;text-shadow:0 0 8px rgba(130,185,255,.26)}
      .details{border-top-color:rgba(255,255,255,.16)}
      .detailtitle{color:rgba(255,255,255,.94)}
      .event{
        border:1px solid rgba(255,255,255,.13);border-radius:16px;
        background:linear-gradient(120deg,rgba(255,255,255,.105),rgba(255,255,255,.045));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.11),0 5px 16px rgba(0,0,0,.09);
        -webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)
      }
      .eventname{color:rgba(255,255,255,.95)}
      .meta,.empty{color:rgba(231,237,247,.66)}
      @media(prefers-reduced-motion:reduce){.btn,.day,.monthbox{transition:none}}


      /* BU visionOS Year Overview — floating monthly glass panels */
      .yeargrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;align-items:stretch}
      .monthbox{
        min-width:0;padding:14px 13px 11px;border-radius:22px;text-align:left;color:rgba(255,255,255,.92);
        border:1px solid rgba(255,255,255,.19);
        background:linear-gradient(145deg,rgba(255,255,255,.13),rgba(255,255,255,.045));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 12px 30px rgba(0,0,0,.13);
        -webkit-backdrop-filter:blur(24px) saturate(145%);backdrop-filter:blur(24px) saturate(145%);
      }
      .monthbox:hover{transform:translateY(-2px);border-color:rgba(255,255,255,.36);background:linear-gradient(145deg,rgba(255,255,255,.18),rgba(255,255,255,.065));box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 16px 34px rgba(0,0,0,.18)}
      .monthbox.monthselected{border-color:rgba(157,199,255,.62);box-shadow:0 0 0 1px rgba(157,199,255,.12),0 0 24px rgba(101,157,255,.13),inset 0 1px 0 rgba(255,255,255,.2)}
      .monthhead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px}
      .monthhead strong{font-size:14px;letter-spacing:.1px;margin:0;color:rgba(255,255,255,.96)}
      .monthcount{font-size:9px;white-space:nowrap;color:rgba(226,236,250,.58);font-weight:600}
      .monthweek,.monthdays{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px}
      .monthweek{margin-bottom:4px}
      .monthweek span{font-size:8px;text-align:center;color:rgba(226,236,250,.42);font-weight:700}
      .monthdays span{font-size:10px;text-align:center;line-height:1.55;padding:1px 0;border-radius:6px;color:rgba(255,255,255,.72);opacity:1}
      .monthdays .has{color:#d8eaff;font-weight:750;background:rgba(122,177,255,.19);text-shadow:0 0 9px rgba(130,185,255,.32)}
      .monthdays .monthtoday{outline:1px solid rgba(255,255,255,.58);color:#fff;background:rgba(255,255,255,.12)}
      .monthdays .monthchosen{background:rgba(116,170,255,.42);color:#fff;box-shadow:0 0 10px rgba(116,170,255,.24)}
      .monthfoot{display:flex;align-items:center;gap:4px;min-height:8px;margin-top:9px}
      .monthdot{width:5px;height:5px;border-radius:50%;box-shadow:0 0 7px currentColor}
      .monthnone{font-size:8px;color:rgba(226,236,250,.32)}
      @media(max-width:900px){.yeargrid{grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}}
      @media(max-width:600px){.yeargrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.monthbox{padding:10px 8px;border-radius:17px}.monthhead strong{font-size:12px}.monthdays span{font-size:9px}}
      @media(prefers-reduced-motion:reduce){.monthbox{transition:none}}
</style>
    <div class="wrap">
      <div class="section">
        <h3>Allgemein</h3>
        <div><label>Kartenname</label><input id="name" value="${this._esc(c.name || "BU Calendar")}"></div>
        <div class="row">
          <div><label>Standardansicht</label><select id="view"><option value="week">Woche</option><option value="month">Monat</option><option value="year">Jahr</option></select></div>
          <div><label>Wochenstart</label><select id="week"><option value="monday">Montag</option><option value="sunday">Sonntag</option></select></div>
        </div>
        <div class="row">
          <div><label>Aktualisierung (Minuten)</label><input id="refresh" type="number" min="1" max="60" value="${Number(c.refresh_interval || 5)}"></div>
          <div><label>Schriftgröße</label><select id="font"><option value="small">Klein</option><option value="medium">Mittel</option><option value="large">Groß</option></select></div>
        </div>
        <div class="row">
          <div><label>Höhe der Tagesfelder</label><select id="dayheight"><option value="compact">Kompakt</option><option value="normal">Normal</option><option value="large">Groß</option></select></div>
          <div class="toggle"><input id="description" type="checkbox" ${c.show_description !== false ? "checked" : ""}><label for="description">Terminbeschreibung anzeigen</label></div>
        </div>
      </div>
      <div class="section">
        <h3>Kalender und Farben</h3>
        ${(c.calendars || DEFAULT_CONFIG.calendars).map((cal, i) => `<div class="cal">
          <div><label>Kalendername</label><input data-name="${i}" value="${this._esc(cal.name || "")}"><label style="margin-top:7px">Entity-ID</label><input data-entity="${i}" value="${this._esc(cal.entity || "")}" placeholder="calendar.mein_kalender"></div>
          <div><label>Farbe</label><input data-color="${i}" type="color" value="${/^#[0-9a-f]{6}$/i.test(cal.color || "") ? cal.color : "#3988ff"}"></div>
          <div class="toggle"><input data-enabled="${i}" type="checkbox" ${cal.enabled !== false ? "checked" : ""}><label>Aktiv</label></div>
        </div>`).join("")}
      </div>
      <div class="section">
        <h3>Darstellung</h3>
        <div><label>Glas-Transparenz: <strong id="opacity-value">${Number(c.glass_opacity ?? 88)}%</strong></label><input id="opacity" type="range" min="20" max="100" step="1" value="${Number(c.glass_opacity ?? 88)}"></div>
        <label class="toggle"><input id="animations" type="checkbox" ${c.animations !== false ? "checked" : ""}> Dezente Glas-Animation aktivieren</label>
      </div>
    </div>`;
    this.querySelector("#view").value = c.default_view || "week";
    this.querySelector("#week").value = c.week_start || "monday";
    this.querySelector("#font").value = c.font_size || "medium";
    this.querySelector("#dayheight").value = c.day_height || "normal";
    this.querySelectorAll("input,select").forEach(el => {
      el.addEventListener("input", () => {
        if (el.id === "opacity") this.querySelector("#opacity-value").textContent = `${el.value}%`;
        this._changed();
      });
      el.addEventListener("change", () => this._changed());
    });
  }
  _changed() {
    const next = {
      ...this._config,
      name: this.querySelector("#name").value,
      default_view: this.querySelector("#view").value,
      week_start: this.querySelector("#week").value,
      refresh_interval: Number(this.querySelector("#refresh").value) || 5,
      font_size: this.querySelector("#font").value,
      day_height: this.querySelector("#dayheight").value,
      show_description: this.querySelector("#description").checked,
      glass_opacity: Number(this.querySelector("#opacity").value),
      animations: this.querySelector("#animations").checked
    };
    next.calendars = (this._config.calendars || DEFAULT_CONFIG.calendars).map((cal, i) => ({
      ...cal,
      name: this.querySelector(`[data-name="${i}"]`)?.value || cal.name,
      entity: this.querySelector(`[data-entity="${i}"]`)?.value || cal.entity,
      color: this.querySelector(`[data-color="${i}"]`)?.value || cal.color,
      enabled: this.querySelector(`[data-enabled="${i}"]`)?.checked !== false
    }));
    this._config = next;
    this.dispatchEvent(new CustomEvent("config-changed", {
      detail: { config: next }, bubbles: true, composed: true
    }));
  }
  _esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({
      "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    }[c]));
  }
}
customElements.define("bu-calendar-glass-card",BUCalendarGlassCard);
customElements.define("bu-calendar-glass-card-editor",BUCalendarGlassCardEditor);
window.customCards=window.customCards||[];
window.customCards.push({type:"bu-calendar-glass-card",name:"BU Calendar Glass Card",description:"Glassmorphism Kalenderkarte mit Wochen-, Monats- und Jahresansicht.",preview:true});
console.info(`%c BU Calendar Glass Card %c ${CARD_VERSION} `,"background:#3988ff;color:white;font-weight:bold","background:#222;color:#fff");
