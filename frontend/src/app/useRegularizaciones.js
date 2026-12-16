import {useEffect,useRef,useState} from "react";

export function useRegularizaciones(apiFetch,usuario,fecha,detalle){
  const [datos,guardar]=useState(null);
  const [error,avisar]=useState("");
  const [cargando,esperar]=useState(false);
  const [version,cambiar]=useState(0);
  const pedir=useRef(apiFetch);
  pedir.current=apiFetch;
  const clave="regularizaciones-vistas-"+usuario;
  useEffect(()=>{
    if(!usuario){guardar(null);return;}
    const control=new AbortController();
    let ocupado=false;
    async function consultar(){
      if(ocupado)return;
      ocupado=true;
      esperar(true);
      try{
        const r=await pedir.current("/clandestinos/regularizaciones"+(detalle?"":"?resumen=1"),{signal:control.signal});
        if(!r.ok)throw new Error();
        const resultado=await r.json();
        if(control.signal.aborted)return;
        let visto=false;
        try{visto=localStorage.getItem(clave)===resultado.version;}catch{}
        guardar({...resultado,usuario,visto});
        avisar("");
      }catch{
        if(!control.signal.aborted) avisar("No se pudo comparar el padrón.");
      }finally{
        ocupado=false;
        if(!control.signal.aborted)esperar(false);
      }
    }
    consultar();
    const periodo=setInterval(()=>{if(!document.hidden)consultar();},300000);
    return ()=>{clearInterval(periodo);control.abort();};
  },[usuario,clave,fecha,detalle,version]);
  if(!usuario)return null;
  const actual=datos?.usuario===usuario?datos:null;
  return {datos:actual,error,cargando,actualizar:()=>cambiar(v=>v+1),visto:()=>{
    if(!actual)return;
    try{localStorage.setItem(clave,actual.version);}catch{}
    guardar({...actual,visto:true});
  }};
}
