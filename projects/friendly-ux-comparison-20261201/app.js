(() => {
  "use strict";
  const views = {
    "com-pagos": ["Commissions", "Liquidaciones", "¿A quién tengo que pagar?", "Abre una obligación, verifica su saldo y revisa el comprobante antes de registrar el pago."],
    "com-cuentas": ["Commissions", "Por asociado", "¿Qué pasó en esta cuenta?", "Busca al asociado y sigue sus ventas, ajustes y pagos en una sola ficha."],
    "com-historial": ["Commissions", "Historial", "¿Cómo se formó esta cifra?", "Agrupa movimientos, busca un recibo y exporta el detalle del período."],
    "dash-hoy": ["Dashboard", "Vista general", "¿Cómo va el negocio?", "Lee los importes de Gastos y abre el detalle cuando lo necesites."],
    "dash-alertas": ["Dashboard", "Por atender", "¿Qué tengo que resolver?", "Abre un caso con su contexto y ten el dinero del negocio a la vista."],
    "dash-analisis": ["Dashboard", "Comparar períodos", "¿Qué cambió este mes?", "Compara el mismo indicador entre períodos y baja al informe correspondiente."]
  };
  const refs = [
    ["ConsignCloud · saldos y liquidaciones", "https://help.consigncloud.com/en/articles/16445776-account-balances", "La ficha enlaza el saldo con sus movimientos filtrados."],
    ["SimpleConsign · pagos", "https://help.simpleconsign.com/hc/en-us/articles/21875487802893-Consignor-Payouts", "La misma operación se puede iniciar desde un asociado o desde saldos pendientes."],
    ["Ricochet · historial", "https://help.ricoconsign.com/en/articles/2579900-run-a-payout-history-report", "La fecha del pago y la fecha de venta responden a preguntas distintas."],
    ["Shopify · Analytics", "https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/overview-dashboard/using-the-overview-dashboard", "Cada indicador abre su informe con contexto."],
    ["Square · tendencias", "https://squareup.com/help/us/en/article/5381-in-app-summaries-and-reports", "Dos períodos se comparan usando la misma medida."],
    ["Lightspeed · inicio", "https://x-series-support.lightspeedhq.com/hc/en-us/articles/25534030080795-Using-the-home-dashboard", "Las notificaciones operativas llevan al detalle junto a los indicadores del día."]
  ];
  const rows = [
    {id:"V-1048", person:"Ana Torres", item:"Cuenco de cerámica", rack:"Percha Centro", customer:"Nora", date:"2026-11-26", sale:16000, commission:9600, status:"due"},
    {id:"V-1035", person:"Ana Torres", item:"Jarrón pequeño", rack:"Percha Centro", customer:"Irene", date:"2026-11-18", sale:8000, commission:4800, status:"due"},
    {id:"V-1044", person:"Martín Vega", item:"Lámina botánica", rack:"Percha Feria", customer:"Omar", date:"2026-11-24", sale:9000, commission:5400, status:"due"},
    {id:"A-018", person:"Martín Vega", item:"Devolución parcial", rack:"Percha Feria", customer:"Omar", date:"2026-11-27", sale:-2000, commission:-1200, status:"due", origin:"V-1044"},
    {id:"V-1027", person:"Sol Paredes", item:"Estuche de lino", rack:"Percha Centro", customer:"Mara", date:"2026-11-11", sale:5800, commission:2900, status:"paid", payout:"P-031", payoutDate:"2026-11-22"},
    {id:"V-1049", person:"Sol Paredes", item:"Bolso de lino", rack:"Percha Centro", customer:"Mara", date:"2026-11-28", sale:4400, commission:2200, status:"due"},
    {id:"V-1012", person:"Lucía Mora", item:"Collar de cobre", rack:"Percha Feria", customer:"Elena", date:"2026-11-05", sale:7400, commission:null, status:"review"},
    {id:"V-1024", person:"Pilar Reyes", item:"Lámpara de mesa", rack:"Percha Centro", customer:"Irene", date:"2026-11-09", sale:9000, commission:4500, status:"hold"},
    {id:"V-1051", person:"Pilar Reyes", item:"Escultura de papel", rack:"Percha Feria", customer:"Nora", date:"2026-11-28", sale:5800, commission:1450, status:"collect"},
    {id:"V-1050", person:"Venta de la casa", item:"Tarjeta ilustrada", rack:"Percha Centro", customer:"Elena", date:"2026-11-28", sale:3900, commission:0, status:"zero"},
    {id:"V-0988", person:"Ana Torres", item:"Vaso esmaltado", rack:"Percha Centro", customer:"Nora", date:"2026-10-14", sale:12000, commission:7200, status:"paid", payout:"P-024", payoutDate:"2026-11-02"},
    {id:"V-0991", person:"Martín Vega", item:"Impresión floral", rack:"Percha Feria", customer:"Elena", date:"2026-10-19", sale:7500, commission:4500, status:"paid", payout:"P-023", payoutDate:"2026-10-30"}
  ];
  const periods = {
    nov: {name:"Noviembre 2026", sales:526400, received:498700, costs:185700, split:61700, expenses:[["Arriendo",52000],["Operación",29200],["Envíos",16600]], reversed:3800, count:94, houseShare:3250, legacyExpense:[["Gasto sin fecha",null]]},
    oct: {name:"Octubre 2026", sales:471200, received:459100, costs:168800, split:52600, expenses:[["Arriendo",52000],["Operación",32000],["Envíos",22400]], reversed:2300, count:87, houseShare:2400, legacyExpense:[]}
  };
  const view = document.body.dataset.view;
  const pages = {"com-pagos": "comisiones-liquidaciones.html", "com-cuentas": "comisiones-por-asociado.html", "com-historial": "comisiones-historial.html", "dash-hoy": "dashboard-vista-general.html", "dash-alertas": "dashboard-por-atender.html", "dash-analisis": "dashboard-comparar-periodos.html"};
  const dashboard = view.startsWith("dash");
  const initialPeriod = sessionStorage.getItem("friendly-ux-period");
  const state = {period:Object.hasOwn(periods, initialPeriod) || (!dashboard && initialPeriod==="all") ? initialPeriod : "nov", person:sessionStorage.getItem("friendly-ux-associate") || "Ana Torres", query:"", group:"total", filter:"all", metric:"sales", batches:[]};
  const main = document.querySelector("#main"), dialog = document.querySelector("#detail"), notice = document.querySelector("#notice");
  const status = {due:"Por pagar",paid:"Pagado",review:"Por verificar",hold:"Retenido",collect:"Por cobrar a asociado",zero:"Sin comisión"};
  const groupKeys = {total:"Total",person:"Asociado",item:"Producto",rack:"Percha / evento",customer:"Cliente",date:"Período"};
  const money = new Intl.NumberFormat("es-EC", {style:"currency",currency:"USD"});
  const fmt = cents => cents === null ? "—" : money.format(cents / 100);
  const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const total = (list, type) => list.reduce((sum,r) => sum + (r[type] ?? 0), 0);
  const slug = {nov:"2026-11",oct:"2026-10"};
  const isPeriod = (date, period=state.period) => period === "all" || date.slice(0,7) === slug[period];
  const grossRows = () => rows.filter(r => isPeriod(r.date));
  const inBatch = row => state.batches.some(batch => batch.ids.includes(row.id));
  const rowStatus = row => inBatch(row) ? "paid" : row.status;
  const commissionRows = () => grossRows().filter(r => r.status !== "zero");
  const byName = name => commissionRows().filter(r => r.person === name);
  const due = list => total(list.filter(r => rowStatus(r)==="due"), "commission");
  const normalize = value => String(value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  const matches = row => normalize([row.id,row.person,row.item,row.rack,row.customer,status[rowStatus(row)]].join(" ")).includes(normalize(state.query));
  const periodLabel = () => periods[state.period]?.name ?? "Todas las fechas";
  const linkTo = key => "./" + pages[key];
  const tag = (text, cls="") => '<span class="pill '+cls+'">'+escape(text)+'</span>';
  const button = (label, action, value, cls="") => '<button type="button" class="action '+cls+'" data-action="'+action+'" data-value="'+escape(value)+'">'+escape(label)+'</button>';
  const anchor = (label, key, person="") => '<a class="action" href="'+linkTo(key)+'"'+(person?' data-associate="'+escape(person)+'"':'')+'>'+escape(label)+'</a>';
  const option = (key, label, current) => '<option value="'+escape(key)+'"'+(key===current?' selected':'')+'>'+escape(label)+'</option>';
  const choice = (key,label,list,val) => '<label class="field">'+escape(label)+'<select aria-label="'+escape(label)+'" data-field="'+key+'">'+Object.entries(list).map(([k,v])=>option(k,v,val)).join("")+'</select></label>';
  const search = () => '<label class="field search">Buscar<input type="search" data-field="query" placeholder="Nombre, producto o recibo" value="'+escape(state.query)+'"></label>';
  const body = (title, content, cls="", description="") => '<section class="panel tag-card '+cls+'"><div class="panel-head"><div><h2>'+title+'</h2>'+(description?'<p>'+description+'</p>':'')+'</div></div>'+content+'</section>';
  const stat = (label,value,cls="") => '<div class="stat tag-card '+cls+'"><span>'+escape(label)+'</span><strong>'+escape(value)+'</strong></div>';
  const empty = (message="No hay movimientos en este recorte.") => '<p class="empty">'+message+'</p>';
  const expandable = (label,content) => '<details class="subpanel"><summary>'+label+'</summary>'+content+'</details>';
  const rowList = content => content.length ? '<ul class="list">'+content.map(item=>'<li>'+item+'</li>').join("")+'</ul>' : empty();
  const standardRow = (title, subtitle, tail) => '<div class="row"><div class="row-copy"><strong>'+escape(title)+'</strong>'+(subtitle?'<small>'+escape(subtitle)+'</small>':'')+'</div><div class="row-actions">'+tail+'</div></div>';
  const paymentHistory = () => rowList([
    ...rows.filter(r => r.payout && isPeriod(r.payoutDate)).map(r=>standardRow(r.person+' · '+r.payout,r.payoutDate+' · venta '+r.date, '<strong class="money">'+fmt(r.commission)+'</strong>'+button("Recibo","receipt",r.id))),
    ...state.batches.filter(batch=>isPeriod(batch.date)).map(batch=>standardRow(batch.person+' · '+batch.id,batch.date+' · liquidación de ejemplo','<strong class="money">'+fmt(batch.cents)+'</strong>'+button("Recibo","payout",batch.id)))
  ]);
  const saleList = list => rowList(list.map(r => standardRow(r.item,r.id+' · '+r.date+' · '+r.rack, r.status==="review" || r.status==="hold" ? button("Revisar","review",r.id) : '<strong class="money">'+fmt(r.commission)+'</strong>'+tag(status[rowStatus(r)])+button("Recibo","receipt",r.id))));
  const attention = () => rowList(commissionRows().filter(r=>r.status==="review"||r.status==="hold").map(r=>standardRow(r.person,r.item+' · '+status[r.status],button("Revisar","review",r.id))));
  const people = () => [...new Set(commissionRows().map(r=>r.person))].filter(name=>byName(name).some(matches));
  const commissionStats = () => { const all=commissionRows(), uncertain=all.filter(r=>r.commission===null);
    return '<div class="stats">'+stat("Por pagar",fmt(due(all)),"strong")+stat("Comisión registrada",fmt(total(all,"commission")))+stat("Retenido",fmt(total(all.filter(r=>r.status==="hold"),"commission")))+stat("Por verificar",uncertain.length?uncertain.length+" recibo"+(uncertain.length>1?"s":""):"Sin casos",uncertain.length?"danger":"")+'</div>';
  };
  function commissionsPayout() {
    const list = people().filter(p=>due(byName(p))>0).map(name=>standardRow(name,byName(name).filter(r=>rowStatus(r)==="due").map(r=>r.rack).filter((r,i,a)=>a.indexOf(r)===i).join(" · "),'<strong class="money">'+fmt(due(byName(name)))+'</strong>'+anchor("Ver cuenta","com-cuentas",name)+button("Ver liquidación","settle",name,"primary")));
    return commissionStats()+'<div class="columns">'+body("Saldos por pagar",'<div class="toolbar">'+search()+'</div>'+rowList(list))+
      '<div>'+body("Por verificar y retenidos",attention(),"attention")+body("Pagos realizados",paymentHistory(),"","Según fecha de pago")+body("El asociado paga a la casa",saleList(commissionRows().filter(r=>r.status==="collect")))+'</div></div>'+
      expandable("Ver asociados, ventas y ajustes",saleList(commissionRows()));
  }
  function commissionsAccounts() {
    const names = people();
    if (!names.includes(state.person)) state.person = names[0] ?? "";
    const directory = names.length ? rowList(names.map(name=>'<button class="row" data-action="person" data-value="'+escape(name)+'" type="button"'+(name===state.person?' aria-current="true"':'')+'><span>'+escape(name)+'</span><span class="money">'+fmt(due(byName(name)))+'</span></button>')) : empty("No hay asociados que coincidan.");
    const selected = byName(state.person).sort((a,b)=>b.date.localeCompare(a.date));
    const last = rows.filter(r=>r.person===state.person&&r.payout).map(r=>r.payoutDate).sort().at(-1);
    const balance = '<div class="balance-card"><p>Saldo por pagar</p><strong>'+fmt(due(selected))+'</strong><p>'+(last?'Último pago registrado · '+last:"Sin pago anterior en el ejemplo")+'</p></div>';
    const profile = selected.length ? body(escape(state.person),balance+(due(selected)>0?button("Ver liquidación","settle",state.person,"primary"):"")+expandable("Ventas, devoluciones y retenciones",saleList(selected))+expandable("Historial de pagos",rowList([
      ...rows.filter(r=>r.person===state.person&&r.payout).map(r=>standardRow(r.payout,r.payoutDate,'<strong class="money">'+fmt(r.commission)+'</strong>'+button("Recibo","receipt",r.id))),
      ...state.batches.filter(h=>h.person===state.person).map(h=>standardRow(h.id,h.date,'<strong class="money">'+fmt(h.cents)+'</strong>'+button("Recibo","payout",h.id)))
    ])),"","Cuenta del asociado") : body("Ficha del asociado",empty("Selecciona un asociado."));
    return '<div class="columns start">'+body("Comisionistas y consignadores",'<div class="toolbar">'+search()+'</div>'+directory)+profile+'</div>';
  }
  const filtered = () => commissionRows().filter(matches).filter(r=>state.filter==="all"||rowStatus(r)===state.filter);
  function commissionsHistory() {
    const groups = new Map();
    const list = filtered();
    for(const row of list){
      const name = state.group==="total" ? row.id+" · "+row.item : state.group==="date" ? row.date.slice(0,7) : row[state.group];
      const group = groups.get(name) ?? [];
      group.push(row); groups.set(name,group);
    }
    const table = '<table class="ledger"><thead><tr><th scope="col">Detalle</th><th scope="col">Comisión registrada</th><th scope="col">Ventas de las filas</th><th scope="col">Abrir</th></tr></thead><tbody>'+
      [...groups.entries()].map(([name,set])=>'<tr><td>'+escape(name)+'</td><td>'+(set.some(r=>r.commission===null)?tag("Por verificar","warn"):fmt(total(set,"commission")))+'</td><td>'+fmt(total(set,"sale"))+'</td><td>'+button(state.group==="total"?(["review","hold"].includes(set[0].status)?"Revisar":"Recibo"):"Movimientos",state.group==="total"?(["review","hold"].includes(set[0].status)?"review":"receipt"):"movement",state.group==="total"?set[0].id:name)+'</td></tr>').join("")+'</tbody><tfoot><tr><td>Total registrado en este filtro</td><td>'+fmt(total(list,"commission"))+ (list.some(r=>r.commission===null)?'<br><small>Hay importes por verificar</small>':"")+'</td><td>'+fmt(total(list,"sale"))+'</td><td></td></tr></tfoot></table>';
    return body("Historial de comisiones",'<div class="toolbar">'+search()+choice("group","Agrupar por",groupKeys,state.group)+choice("filter","Estado",{all:"Todos",due:"Por pagar",paid:"Pagado",review:"Por verificar",hold:"Retenido",collect:"Por cobrar a asociado"},state.filter)+button("Exportar CSV","export","")+'</div>'+
      '<p class="cwd">Ventas brutas del período · '+fmt(total(grossRows(),"sale"))+' · '+grossRows().length+' movimientos</p>'+
      (list.length?table:empty("Ningún movimiento coincide con estos filtros."))+expandable("Historial por fecha de pago",paymentHistory()));
  }
  const finance = p => {
    const spent = p.expenses.reduce((a,b)=>a+b[1],0);
    const known = p.legacyExpense.length===0;
    return {sales:p.sales,received:p.received,spent:known?spent:null,net:known?p.sales-spent:null,house:known?p.sales-p.costs-p.split-spent:null,margin:known?p.sales-p.costs-spent:null};
  };
  const allExpenses = Object.values(periods).flatMap(p=>p.expenses).reduce((sum,entry)=>sum+entry[1],0);
  const finances = [["sales","Ventas del mes"],["received","Dinero recibido"],["spent","Gastos del mes"],["net","Ventas menos gastos"],["house","Resultado de la casa"]];
  function financeOverview(includeLink=true) {
    const p=periods[state.period], f=finance(p);
    return '<div class="stats finance">'+finances.map(([k,label])=>stat(label,f[k]===null?"— Por verificar":fmt(f[k]),f[k]===null?"danger":k==="sales"?"strong gain":k==="received"?"gain":k==="spent"?"expense":"")).join("")+'</div>'+
      '<div class="chips" aria-label="Gastos con categoría e importe verificados">'+p.expenses.map(([label,c])=>tag(label+" · "+fmt(c))).join("")+'</div>'+
      expandable("Más indicadores de Gastos",'<div class="stats">'+stat("Gastos · todas las fechas registradas",fmt(allExpenses))+stat("Margen tras costos y gastos",fmt(f.margin))+stat("Comisiones devengadas · casa paga",fmt(p.split))+stat("Parte de la casa · asociado paga",fmt(p.houseShare))+'</div>')+
      (includeLink?'<div class="sections">'+button("Ver Gastos","report","Gastos")+'</div>':'');
  }
  const navReports = () => '<div class="sections">'+["Hoy","Inventario","Clientes","Dinero","Equipo","Herramientas"].map(s=>button(s,"report",s)).join("")+anchor("Commissions","com-pagos")+'</div>';
  const alerts = () => {
    const review = commissionRows().filter(r=>r.status==="review");
    const items = review.map(r=>standardRow("Comisión por verificar",r.id+" · "+r.person,button("Revisar","review",r.id)));
    if(periods[state.period].legacyExpense.length) items.push(standardRow("Gasto con fecha pendiente","Resultado de la casa por verificar",button("Revisar Gastos","report","Gastos")));
    items.push(standardRow("Existencias por revisar","2 productos cerca de su punto de reposición",button("Abrir inventario","report","Inventario")));
    return rowList(items);
  };
  function dashboardOverview() {
    const p=periods[state.period];
    return body("Finanzas · "+escape(p.name),financeOverview(),"","Las tarjetas y el detalle de Gastos usan los mismos importes.")+
      '<div class="columns">'+body("Actividad del período",rowList([standardRow("Ventas registradas","Cantidad de ventas",'<strong>'+p.count+'</strong>'),standardRow("Devoluciones","Importe del período",'<strong class="money">'+fmt(p.reversed)+'</strong>')]))+
      body("Requiere atención",alerts(),"attention")+'</div>'+navReports();
  }
  function dashboardAttention() {
    const p=periods[state.period], f=finance(p);
    return '<div class="columns">'+body("Qué puedes atender ahora",alerts(),"attention")+body("Dinero del período",'<div class="balance-card"><p>Dinero recibido</p><strong>'+fmt(f.received)+'</strong></div>'+rowList([standardRow("Gastos del mes",p.name,f.spent===null?tag("Por verificar","warn"):'<strong class="money">'+fmt(f.spent)+'</strong>'),standardRow("Comisiones por pagar","Obligaciones conciliadas del período",'<strong class="money">'+fmt(due(commissionRows()))+'</strong>'+anchor("Ver liquidaciones","com-pagos"))]))+'</div>'+
      body("Finanzas y gastos",financeOverview())+navReports();
  }
  function dashboardAnalysis() {
    const p=periods[state.period], f=finance(p), other=periods[state.period==="nov"?"oct":"nov"], of=finance(other);
    const active = state.metric;
    const max = Math.max(Math.abs(f[active]??0),Math.abs(of[active]??0),1);
    const chart = '<div class="chart">'+[[p.name,f[active],""],[other.name,of[active],"past"]].map(([name,v,cls])=>'<div class="chart-row"><span>'+escape(name)+'</span><span aria-hidden="true" class="track '+cls+'">'+(v===null?'':'<i style="width:'+Math.abs(v)/max*100+'%"></i>')+'</span><strong class="money">'+(v===null?"Por verificar":fmt(v))+'</strong></div>').join("")+'</div>'+
      (f[active]===null||of[active]===null?'<p class="muted">Hay datos por verificar. La variación queda pendiente.</p>':'<p class="cwd">Diferencia respecto al otro período · '+fmt(f[active]-of[active])+'</p>');
    return '<div class="columns">'+body("Comparación mensual",'<div class="toolbar">'+choice("metric","Indicador",Object.fromEntries(finances),active)+'</div>'+chart+'<div class="sections">'+button("Abrir informe","report",active==="sales"?"Hoy":"Gastos")+'</div>')+
      body("Composición de gastos",rowList(p.expenses.map(([name,c])=>standardRow(name,p.name,'<strong class="money">'+fmt(c)+'</strong>'))))+'</div>'+
      body("Detalle financiero",financeOverview())+navReports();
  }
  const renderers = {"com-pagos":commissionsPayout,"com-cuentas":commissionsAccounts,"com-historial":commissionsHistory,"dash-hoy":dashboardOverview,"dash-alertas":dashboardAttention,"dash-analisis":dashboardAnalysis};
  function render(focusSearch=false) {
    const [surface,label,title,desc] = views[view];
    const options = {nov:periods.nov.name,oct:periods.oct.name,...(dashboard?{}:{all:"Todas las fechas"})};
    const currentSearch=document.activeElement?.matches('[data-field=query]')?document.activeElement:null;
    const selection=currentSearch?.selectionStart;
    main.innerHTML='<header class="intro"><div><p class="eyebrow">'+surface+' · '+label+'</p><h1>'+title+'</h1><p class="lede">'+desc+'</p></div>'+choice("period","Período",options,state.period)+'</header>'+renderers[view]();
    if(focusSearch&&currentSearch){
      const input=main.querySelector('[data-field=query]');
      input?.focus(); if(selection!==null)input?.setSelectionRange(selection,selection);
    }
  }
  document.querySelector("#navigation").innerHTML = ["Commissions","Dashboard"].map(surface=>'<div class="nav-set"><b>'+surface+'</b>'+Object.entries(views).filter(([,v])=>v[0]===surface).map(([key,v])=>'<a href="'+escape(linkTo(key))+'"'+(key===view?' aria-current="page"':'')+'>'+v[1]+'</a>').join("")+'</div>').join("");
  const nav = document.querySelector("#navigation");
  nav.insertAdjacentHTML("beforeend", '<label class="field nav-picker">Alternativa<select id="view-picker" aria-label="Alternativa">'+["Commissions","Dashboard"].map(surface=>'<optgroup label="'+surface+'">'+Object.entries(views).filter(([,v])=>v[0]===surface).map(([key,v])=>option(key,v[1],view)).join("")+'</optgroup>').join("")+'</select></label>');
  document.querySelector("#view-picker").addEventListener("change",event=>{location.href=linkTo(event.target.value);});
  const friendlyIcons = {"hoy": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\"><circle cx=\"12\" cy=\"12\" r=\"4\"></circle><line x1=\"12\" y1=\"2\" x2=\"12\" y2=\"5\"></line><line x1=\"12\" y1=\"19\" x2=\"12\" y2=\"22\"></line><line x1=\"2\" y1=\"12\" x2=\"5\" y2=\"12\"></line><line x1=\"19\" y1=\"12\" x2=\"22\" y2=\"12\"></line><line x1=\"4.6\" y1=\"4.6\" x2=\"6.6\" y2=\"6.6\"></line><line x1=\"17.4\" y1=\"17.4\" x2=\"19.4\" y2=\"19.4\"></line><line x1=\"4.6\" y1=\"19.4\" x2=\"6.6\" y2=\"17.4\"></line><line x1=\"17.4\" y1=\"6.6\" x2=\"19.4\" y2=\"4.6\"></line></svg>", "inventario": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"10\" width=\"8\" height=\"8\"></rect><rect x=\"13\" y=\"10\" width=\"8\" height=\"8\"></rect><rect x=\"8\" y=\"3\" width=\"8\" height=\"6\"></rect></svg>", "escanear": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><line x1=\"12\" y1=\"1\" x2=\"12\" y2=\"23\"></line><path d=\"M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6\"></path></svg>", "perchas": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/><rect x=\"14\" y=\"14\" width=\"7\" height=\"7\" rx=\"1.5\"/></svg>", "clientes": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"9\" cy=\"8\" r=\"3.4\"></circle><path d=\"M2.8 20c0-3.4 2.8-5.6 6.2-5.6s6.2 2.2 6.2 5.6\"></path><circle cx=\"17\" cy=\"9\" r=\"2.6\"></circle><path d=\"M15.4 14.9c2.9 0 5.8 1.8 5.8 5.1\"></path></svg>", "comisiones": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z\"></path><path d=\"m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z\"></path><path d=\"M7 21h10\"></path><path d=\"M12 3v18\"></path><path d=\"M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2\"></path></svg>", "gastos": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z\"></path><path d=\"M16 12h.01M3 9h18\"></path></svg>", "etiquetas": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11.2V5a1 1 0 0 1 1-1h6.2L21 14.8 13.8 22 3 11.2z\"></path><circle cx=\"7.6\" cy=\"7.6\" r=\"1.3\" fill=\"currentColor\" stroke=\"none\"></circle></svg>", "avanzado": "<svg aria-hidden=\"true\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z\"></path></svg>"};
  const appSections = [["hoy","Hoy","Hoy"],["inventario","Inventario","Inventario"],["escanear","Vendido","Vendido"],["perchas","Perchas","Perchas"],["clientes","Clientes","Clientes"],["comisiones","Commissions",""],["gastos","Gastos","Gastos"],["etiquetas","Etiquetas","Etiquetas"],["avanzado","Herramientas","Herramientas"]];
  const dashSections = [["inicio","Inicio",""],["hoy","Hoy","Hoy"],["comisiones","Commissions",""],["inventario","Inventario","Inventario"],["clientes","Clientes","Clientes"],["equipo","Equipo","Equipo"],["alertas","Alertas",""],["herramientas","Herramientas","Herramientas"]];
  document.querySelector("#friendly-nav").innerHTML = (dashboard?dashSections:appSections).map(([key,label,reportName])=>{
    const content = (dashboard?"":(friendlyIcons[key]??""))+'<span>'+label+'</span>';
    const current = (!dashboard&&key==="comisiones")||(dashboard&&(view==="dash-alertas"?key==="alertas":key==="inicio"));
    if(reportName)return '<button type="button" data-action="report" data-value="'+reportName+'">'+content+'</button>';
    const destination = key==="comisiones"?"com-pagos":key==="alertas"?"dash-alertas":"dash-hoy";
    return '<a href="'+linkTo(destination)+'"'+(current?' aria-current="page"':'')+'>'+content+'</a>';
  }).join("");
  document.querySelector("#references").innerHTML = '<p>Base de comparación · Friendly v0.9.49. «Por verificar», ceros confirmados, historial, devoluciones, retenciones, pagador y filtros son parte del recorrido. El botón de pago solo simula una confirmación local. Los reportes mantienen una única base de importes de ejemplo.</p><ul>'+refs.map(([label,url,insight])=>'<li><a href="'+url+'">'+label+'</a> · '+insight+'</li>').join("")+'</ul>';
  function show(title,content){
    document.querySelector("#dialog-title").textContent=title;
    document.querySelector("#dialog-body").innerHTML=content;
    if(!dialog.open) dialog.showModal();
    dialog.querySelector("button")?.focus();
  }
  const receipt = r => '<p><strong>'+escape(r.item)+'</strong> · '+escape(r.person)+'</p><p>'+escape(r.id)+' · '+r.date+' · '+escape(r.rack)+'</p><p>Venta '+fmt(r.sale)+' · Comisión '+(r.commission===null?"por verificar":fmt(r.commission))+'</p><p>'+status[rowStatus(r)]+(r.origin?' · Ajuste vinculado a '+r.origin:"")+(r.payout?' · Pago '+r.payout+' del '+r.payoutDate:"")+'</p>';
  function review(r){
    const held=r.status==="hold";
    show("Revisar "+r.id,receipt(r)+'<p><strong>'+(held?"Pago retenido a la espera de respaldo.":"El recibo y el reparto histórico no coinciden.")+'</strong></p><p>'+(held?"La obligación queda fuera de la liquidación.":"El importe sigue sin confirmar y no se convierte en cero.")+'</p><div class="row-actions">'+button("Ver recibo","receipt",r.id)+button("Dejar pendiente","close","")+'</div>');
  }
  function settlement(name){
    if (state.period==="all") {
      show("Selecciona un mes para liquidar",'<p>El historial de todas las fechas es de consulta.</p><div class="sections">'+button("Noviembre 2026","settle-period","nov|"+name)+button("Octubre 2026","settle-period","oct|"+name)+'</div>');
      return;
    }
    const payable=byName(name).filter(r=>rowStatus(r)==="due");
    const cents=total(payable,"commission");
    show("Liquidación · "+name,'<p>'+periodLabel()+' · La casa paga al asociado</p>'+
      (cents>0?saleList(payable)+'<p><strong>Total '+fmt(cents)+'</strong></p><div class="row-actions">'+button("Confirmar en el ejemplo","pay",name,"primary")+'</div>':empty("Ya no hay un saldo por pagar en este período.")));
  }
  const reportRows = {
    Vendido:[["Cuenco de cerámica","26 nov · Percha Centro","1 unidad"],["Bolso de lino","28 nov · Percha Centro","1 unidad"]],
    Perchas:[["Percha Centro","Exhibición en tienda",""],["Percha Feria","Evento",""]],
    Etiquetas:[["Etiquetas de producto","Identificación por producto o SKU",""]],
    Inventario:[["Cuenco de cerámica","Stock moderado","4 unidades"],["Jarrón pequeño","Stock disponible","12 unidades"]],
    Clientes:[["Nora","Última compra · 26 nov","1 recibo"],["Elena","Última compra · 28 nov","2 recibos"]],
    Dinero:[["Dinero recibido","Ventas cobradas y abonos",""],["Pagos a asociados","Consulta por fecha de pago",""]],
    Equipo:[["Dueño","Administración",""],["Colaborador","Operación diaria",""]],
    Herramientas:[["Reportes","Descargar CSV desde Historial",""],["Acceso","Atajos a informes y secciones",""]]
  };
  function report(name) {
    const p=periods[state.period]??periods.nov, f=finance(p);
    if(name==="Gastos"){show("Gastos · "+p.name,financeOverview(false)+rowList(p.legacyExpense.map(([s])=>standardRow(s,"Falta verificar fecha e importe",tag("Por verificar","warn")))));return;}
    if(name==="Hoy"){show("Ventas · "+p.name,stat("Ventas del mes",fmt(f.sales),"strong")+saleList(grossRows()));return;}
    const list=reportRows[name]??[];
    show(name,rowList(list.map(([title,subtitle,end])=>standardRow(title,subtitle,end?tag(end,title==="Cuenco de cerámica"?"stock":""):"")))+(name==="Dinero"?expandable("Pagos a asociados",paymentHistory()):""));
  }
  function updatePeriod(val){
    state.period=val;
    sessionStorage.setItem("friendly-ux-period",val);
    render();
  }
  main.addEventListener("input",e=>{if(e.target.dataset.field==="query"){state.query=e.target.value;render(true);}});
  main.addEventListener("change",e=>{
    const field=e.target.dataset.field;
    if(field==="period"){updatePeriod(e.target.value);return;}
    if(["group","filter","metric"].includes(field)){
      state[field]=e.target.value;render();main.querySelector('[data-field='+field+']')?.focus();
    }
  });
  document.addEventListener("click", e => {
    const associateLink = e.target.closest("a[data-associate]");
    if(associateLink)sessionStorage.setItem("friendly-ux-associate",associateLink.dataset.associate);
    const control = e.target.closest("button[data-action]");
    if (!control) return;
    const {action,value} = control.dataset;
    const row = rows.find(r=>r.id===value);
    if(action==="close"){dialog.close();return;}
    if(action==="person"){state.person=value;sessionStorage.setItem("friendly-ux-associate",value);render();[...main.querySelectorAll('[data-action=person]')].find(el=>el.dataset.value===value)?.focus();return;}
    if(action==="receipt"&&row){show("Recibo "+row.id,receipt(row));return;}
    if(action==="review"&&row){review(row);return;}
    if(action==="settle"){settlement(value);return;}
    if(action==="settle-period"){
      const [period,name]=value.split("|");updatePeriod(period);settlement(name);return;
    }
    if(action==="pay"){
      const payable=byName(value).filter(r=>rowStatus(r)==="due");
      const cents=total(payable,"commission");
      if(cents<=0||state.period==="all")return;
      const batch={id:"DEMO-"+(state.batches.length+1),person:value,date:slug[state.period]+"-30",ids:payable.map(r=>r.id),cents};
      state.batches.push(batch);render();
      show("Pago de ejemplo confirmado",'<p>'+escape(value)+' · '+fmt(cents)+'</p><p>Comprobante '+batch.id+' · solo en esta vista de prueba.</p>');
      notice.textContent="Pago de ejemplo confirmado";return;
    }
    if(action==="payout"){
      const batch=state.batches.find(b=>b.id===value);
      if(batch)show("Comprobante "+batch.id,'<p>'+escape(batch.person)+' · '+fmt(batch.cents)+'</p>'+saleList(rows.filter(r=>batch.ids.includes(r.id))));return;
    }
    if(action==="movement"){
      const list=filtered().filter(r=>(state.group==="date"?r.date.slice(0,7):r[state.group])===value);
      show(value,saleList(list));return;
    }
    if(action==="report"){report(value);return;}
    if(action==="export"){
      const csv=[["Recibo","Fecha venta","Fecha pago","Asociado","Producto","Percha","Cliente","Venta USD","Comisión USD","Estado"],...filtered().map(r=>[r.id,r.date,r.payoutDate??state.batches.find(b=>b.ids.includes(r.id))?.date??"",r.person,r.item,r.rack,r.customer,r.sale/100,r.commission===null?"":r.commission/100,status[rowStatus(r)]])].map(line=>line.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(",")).join("\r\n");
      const url=URL.createObjectURL(new Blob(["\ufeff",csv],{type:"text/csv;charset=utf-8"}));
      const a=document.createElement("a");a.href=url;a.download="friendly-comisiones-"+state.period+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      notice.textContent="CSV de los movimientos filtrados descargado";
    }
  });
  render();
})();
