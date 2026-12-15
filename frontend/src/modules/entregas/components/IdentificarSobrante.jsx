import {useEffect,useId,useRef,useState} from "react";

const campos=[
  ["abonado","numero_abonado","Abonado","10245"],
  ["clave","clave_catastral","Clave catastral","10-20-03-04"]
];

export default function IdentificarSobrante({fila,api,lote,actualizar,buscar,motivo}) {
  const id=useId();
  const [campo,activar]=useState("");
  const [opciones,mostrar]=useState([]);
  const [indice,resaltar]=useState(-1);
  const consultar=useRef(api.sugerirSobrantes);
  consultar.current=api.sugerirSobrantes;
  const valor=campo==="abonado"?fila.numero_abonado:fila.clave_catastral;
  useEffect(()=>{
    mostrar([]); resaltar(-1);
    const prefijo=String(valor||"").replace(/[ .-]/g,"");
    if(!campo || !consultar.current || !/^\d{2,30}$/.test(prefijo)) return;
    const control=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const lista=await consultar.current(lote,campo,prefijo,control.signal);
        if(!control.signal.aborted && Array.isArray(lista)) mostrar(lista);
      } catch { /* El ingreso manual sigue disponible sin historial. */ }
    },180);
    return ()=>{clearTimeout(timer);control.abort();};
  },[campo,valor,lote]);

  function elegir(item) {
    activar(""); mostrar([]);
    const datos={numero_abonado:String(item.numero_abonado||""),clave_catastral:item.clave_catastral||"",abonado_nombre:item.abonado_nombre||""};
    actualizar(datos);
    if(!datos.numero_abonado || !datos.clave_catastral || !datos.abonado_nombre)
      buscar(datos.numero_abonado || datos.clave_catastral,datos.numero_abonado?"abonado":"clave",datos);
  }
  function tecla(e) {
    if(!opciones.length) return;
    if(e.key==="Escape"){e.preventDefault();e.stopPropagation();mostrar([]);}
    if(e.key==="ArrowDown" || e.key==="ArrowUp"){
      e.preventDefault();
      resaltar(i=>e.key==="ArrowDown"?(i+1)%opciones.length:i<=0?opciones.length-1:i-1);
    }
    if(e.key==="Enter" && opciones[indice]){e.preventDefault();elegir(opciones[indice]);}
  }
  return <>
    {campos.map(([tipo,key,label,placeholder])=>{
      const abierto=campo===tipo && opciones.length>0;
      return <label key={tipo}>
        <span>{label}</span>
        <input value={fila[key]} inputMode={tipo==="abonado"?"numeric":undefined} autoComplete="off"
          role="combobox" aria-autocomplete="list" aria-expanded={abierto} aria-controls={abierto?id:undefined}
          aria-activedescendant={abierto && indice>=0?id+"-"+indice:undefined}
          onChange={e=>{activar(tipo);mostrar([]);actualizar({[key]:e.target.value,abonado_nombre:""});}}
          onKeyDown={tecla} placeholder={placeholder}
          onBlur={e=>{activar(""); if(campo===tipo) buscar(e.target.value,tipo);}}/>
      </label>;
    })}
    {campo && opciones.length>0 && <div className="ent-previos is-wide" id={id} role="listbox" aria-label="Sobrantes anteriores">
      {opciones.map((item,i)=><button type="button" role="option" tabIndex={-1} id={id+"-"+i} key={i} aria-selected={i===indice}
        onMouseDown={e=>e.preventDefault()} onClick={()=>elegir(item)}>
        <b>{item.numero_abonado || "Sin número"} · {item.clave_catastral}</b>
        <span>{item.abonado_nombre}</span><small>Anterior · {motivo(item.motivo)}</small>
      </button>)}
    </div>}
  </>;
}
