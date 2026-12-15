import {formatCurrency} from "../../../utils/currency";
const dinero=n=>formatCurrency(n/100);
import {fechaCorta} from "../cartera";

function Evolucion({serie}) {
  const puntos=serie.slice().reverse();
  const validos=puntos.filter(p=>p.saldo!=null);
  if(validos.length<2) return <small>Sin dos cortes completos para estas cuentas</small>;
  const min=Math.min(...validos.map(p=>p.saldo)), max=Math.max(...validos.map(p=>p.saldo));
  const x=i=>8+384*i/(puntos.length-1);
  const y=p=>max===min?36:64-55*(p.saldo-min)/(max-min);
  return <div className="cb-serie">
    <svg viewBox="0 0 400 74" role="img" aria-label="Saldo de las mismas cuentas por corte">
      {[9,36,64].map(n=><path key={n} d={"M8 "+n+"h384"} stroke="#dbe5ee" strokeDasharray="3 3"/>)}
      {puntos.map((p,i)=>p.saldo!=null && <g key={i}>
        {puntos[i-1]?.saldo!=null && <line x1={x(i-1)} y1={y(puntos[i-1])} x2={x(i)} y2={y(p)} stroke="#1564ad" strokeWidth="2"/>}
        <circle cx={x(i)} cy={y(p)} r="3.5" fill="#1564ad"><title>{fechaCorta(p.fecha)} · {dinero(p.saldo)}</title></circle>
      </g>)}
    </svg>
    <small>{fechaCorta(validos[0].fecha)} · {dinero(validos[0].saldo)} → {fechaCorta(validos.at(-1).fecha)} · {dinero(validos.at(-1).saldo)}</small>
  </div>;
}

export default function Cartera({a,n,tasa,simular,estado,seleccionar}) {
  const capital=a.total?Math.max(0,Math.min(100,100*a.capital/a.total)):0;
  return <section className="cb-fin" aria-label="Análisis de cartera">
    <div className="cb-kpis">
      <div>Cartera gestionable<strong>{dinero(a.total)}</strong></div>
      <div>Abonados<strong>{n.toLocaleString("es-HN")}</strong></div>
      <div>Saldo promedio<strong>{dinero(a.media)}</strong></div>
      <div>Cambio vs. anterior {a.comparables>0 && "· "+a.comparables+" cuentas"}<strong className={a.cambio>0?"cb-sube":a.cambio<0?"cb-baja":""}>
        {a.cambio==null?"—":(a.cambio>0?"+":"")+dinero(a.cambio)}</strong></div>
    </div>
    <div className="cb-analisis">
      <div><b>Evolución {a.serie.length>0 && "· "+a.serie[0].cuentas.toLocaleString("es-HN")+" cuentas comparables"}</b>
        {a.serie.length>0 && <Evolucion serie={a.serie}/>}
        {estado && <small>{estado}</small>}
        {a.serie.some(p=>p.saldo==null) && <small>Se omiten cortes con cuentas sin comparar.</small>}
      </div>
      <div><b>Composición del saldo</b>
        {a.completo ? <>
          <div className="cb-partes"><i style={{width:capital+"%"}}/></div>
          <span>Capital <b>{dinero(a.capital)}</b></span>
          <span>Intereses <b>{dinero(a.intereses)}</b></span>
        </>:<small>Desglose incompleto</small>}
      </div>
      <div><b>Recuperación estimada</b>
        <span><select aria-label="Porcentaje de recuperación" value={tasa} onChange={e=>simular(Number(e.target.value))}>
          {[10,25,50].map(p=><option key={p} value={p}>{p} %</option>)}</select><strong>{dinero(Math.round(a.total*tasa/100))}</strong></span>
        <button className="pq-link" type="button" onClick={seleccionar}>{a.mitad.toLocaleString("es-HN")} cuentas concentran al menos el 50 %</button>
      </div>
    </div>
  </section>;
}
