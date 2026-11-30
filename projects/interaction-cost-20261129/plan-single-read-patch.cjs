'use strict';
function patch(c,p){
 const rep=(s,a,b)=>{if(s.split(a).length!==2)throw Error("anchor "+a.slice(0,80));return s.replace(a,b)};
 c=rep(c,`return global.AMG.Hechos.todos().then(function (todos) {
      var r = calcularSaldo(todos, clienteId, _ventasActuales(ventas));`,`return global.AMG.Hechos.todos().then(function (todos) {
      return saldoDesdeHechos(todos, clienteId, ventas);
    });
  }

  function saldoDesdeHechos(todos, clienteId, ventas) {
      var r = calcularSaldo(todos, clienteId, _ventasActuales(ventas));`);
 c=rep(c,`aplicacionesAceptadas: r.aplicacionesAceptadas };
      });
    });
  }`,`aplicacionesAceptadas: r.aplicacionesAceptadas };
      });
  }`);
 c=rep(c,`saldoDeCliente: saldoDeCliente,`,`saldoDeCliente: saldoDeCliente,
    saldoDesdeHechos: saldoDesdeHechos,`);
 p=rep(p,`return _sinDuplicados((todos || []).filter(function (h) {
        return String(_d(h).clienteId || "") === String(clienteId);
      }), "clienteId");`,`return filtrarHechos(todos, clienteId);`);
 p=rep(p,`function fechaDe(h) {`,`function filtrarHechos(todos, clienteId) {
    return _sinDuplicados((todos || []).filter(function (h) {
      return String(_d(h).clienteId || "") === String(clienteId);
    }), "clienteId");
  }
  function fechaDe(h) {`);
 p=rep(p,`return hechosDe(clienteId).then(function (hs) {
      var creados`,`return hechosDe(clienteId).then(planDesdeHechos);
  }

  function planDesdeHechos(hs) {
      var creados`);
 p=rep(p,`motivo: p.motivo || ""
      };
    });
  }`,`motivo: p.motivo || ""
      };
  }`);
 p=rep(p,`function saldoActual(duenoId) {`,`function saldoActual(duenoId, todos) {`);
 p=rep(p,`return global.AMG.Cartera.saldoDeCliente(duenoId).then(function (s) { return s.saldo; });`,`var C = global.AMG.Cartera;
        return (todos && C.saldoDesdeHechos ? C.saldoDesdeHechos(todos, duenoId) : C.saldoDeCliente(duenoId)).then(function (s) { return s.saldo; });`);
 p=rep(p,`return planActivo(clienteId).then(function (plan) {
      if (!plan) return { hayPlan: false, estado: "sin_plan" };
      return saldoActual(clienteId).then(function (saldo) {`,`return Promise.resolve().then(function () {
      return global.AMG && global.AMG.Hechos && global.AMG.Hechos.todos ? global.AMG.Hechos.todos() : [];
    }).then(function (todos) {
      var hs = filtrarHechos(todos, clienteId);
      var plan = planDesdeHechos(hs);
      if (!plan) return { hayPlan: false, estado: "sin_plan" };
      return saldoActual(clienteId, todos).then(function (saldo) {`);
 p=rep(p,`return hechosDe(clienteId).then(function (hs) {
        var abonado`,`var abonado`);
 p=rep(p,`avisarDesdeDias: plan.avisarDesdeDias
        };
        });
      });`,`avisarDesdeDias: plan.avisarDesdeDias
        };
      });`);
 return [c,p]
}
module.exports=patch;
