'use client';

import { useState,type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client-api';
import { Button,Feedback } from './ui';

type Primitive=string|number|boolean|null;
export type Field={
  name:string;label:string;type?:'text'|'textarea'|'number'|'money'|'promotionAmount'|'checkbox'|'select'|'multi'|'date'|'time'|'datetime'|'email'|'password'|'tel'|'color'|'image'|'faq';
  value?:Primitive|string[]|number[]|{question:string;answer:string}[];options?:{value:string|number;label:string}[];
  required?:boolean;min?:number;max?:number;placeholder?:string;private?:boolean;
};
type Result={id?:string;code?:string;total?:number};
function decode(field:Field,data:FormData) {
  const value=data.get(field.name)?.toString()??'';
  switch(field.type) {
    case 'checkbox':return data.has(field.name);
    case 'number':return Number(value);
    case 'money':return Math.round(Number(value)*100);
    case 'promotionAmount':return data.get('kind')==='percent'?Number(value):Math.round(Number(value)*100);
    case 'time':{const [h,m]=value.split(':').map(Number);return field.name==='closeMin'&&h===0&&m===0?1440:h*60+m;}
    case 'datetime':return new Date(value+'-04:00').toISOString();
    case 'multi':return data.getAll(field.name).map(v=>typeof field.options?.[0]?.value==='number'?Number(v):String(v));
    case 'select':return value===''?null:typeof field.options?.find(o=>String(o.value)===value)?.value==='number'?Number(value):value;
    default:return value;
  }
}
function Upload({field,setImage,disabled}:{field:Field;setImage:(path:string|null)=>void;disabled:boolean}) {
  const [path,setPath]=useState(field.value as string|null|undefined);
  const [marked,setMarked]=useState(false);
  return <div className="upload-input">
    <label>{field.label}<input name={field.name} type="file" accept="image/jpeg,image/png,image/webp" required={field.required&&!path} disabled={disabled} onChange={e=>setMarked(!!e.currentTarget.files?.length)}/></label>
    {path&&<div className="actions"><small>Imagen registrada</small>{!field.required&&<Button className="outline small" disabled={disabled} onClick={()=>{setPath(null);setImage(null);}}>Quitar imagen</Button>}</div>}
    {marked&&<small>La imagen se subirá al guardar.</small>}
  </div>;
}
export function EditForm({action,fields,base={},label='Guardar',message='Cambios guardados.',reset=false,confirm}:{action:string;fields:Field[];base?:Record<string,unknown>;label?:string;message?:string;reset?:boolean;confirm?:string}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [success,setSuccess]=useState('');
  const [removed,setRemoved]=useState<Record<string,boolean>>({});
  const [uploaded,setUploaded]=useState<Record<string,{file:File;image:string}>>({});
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);setError('');setSuccess('');
    const form=e.currentTarget;
    const data=new FormData(form);
    const values={...base};
    try {
      for(const field of fields) {
        if(field.type==='image'){
          const file=data.get(field.name);
          values[field.name]=removed[field.name]?null:field.value??null;
          if(file instanceof File&&file.size){
            const prior=uploaded[field.name];
            if(prior?.file.name===file.name && prior.file.size===file.size && prior.file.lastModified===file.lastModified) {
              values[field.name]=prior.image;
              continue;
            }
            if(file.size>5*1024*1024) throw new Error('La imagen supera los 5 MB.');
            const result=await fetch('/api/upload'+(field.private?'?private=1':''),{method:'POST',headers:{'Content-Type':file.type},body:file});
            const response=await result.json();
            if(!result.ok) throw new Error(response.error??'No pudimos guardar la imagen.');
            values[field.name]=response.image;
            setUploaded(current=>({...current,[field.name]:{file,image:response.image}}));
          }
        } else if(field.type==='faq'){
          const raw=String(data.get(field.name)??'').trim();
          values[field.name]=raw?raw.split('\n').filter(Boolean).map(line=>{
            const index=line.indexOf('|');
            if(index<1||!line.slice(index+1).trim()) throw new Error('Escribe cada pregunta y respuesta separadas por |.');
            return {question:line.slice(0,index).trim(),answer:line.slice(index+1).trim()};
          }):[];
        } else values[field.name]=decode(field,data);
      }
      const result=await api<Result>('/api/admin/'+action,values);
      setSuccess(message+(result.code?' · '+result.code:''));
      if(reset){form.reset();setRemoved({});setUploaded({});}
      router.refresh();
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <form className="panel-form" onSubmit={submit}><fieldset className="field-grid" disabled={busy}>
    {fields.map(field=>{
      const {name,label,type='text',value,required,min,max,placeholder,options=[]}=field;
      if(type==='image') return <Upload key={name+String(value)} field={field} disabled={busy} setImage={()=>setRemoved({...removed,[name]:true})}/>;
      if(type==='checkbox') return <label className="toggle" key={name}><input name={name} type="checkbox" defaultChecked={!!value}/>{label}</label>;
      if(type==='multi') return <fieldset className="multi-options" key={name}><legend>{label}</legend>{options.map(o=><label className="toggle" key={o.value}><input name={name} type="checkbox" value={o.value} defaultChecked={Array.isArray(value)&&(value as Primitive[]).includes(o.value)}/>{o.label}</label>)}{!options.length&&<small className="muted">Sin opciones disponibles</small>}</fieldset>;
      if(type==='select') return <label key={name}>{label}<select name={name} required={required} defaultValue={String(value??'')}>
        <option value="">{required?'Selecciona':'Ninguno / general'}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
      if(type==='textarea'||type==='faq') return <label key={name} className="full-field">{label}<textarea name={name} required={required} rows={3} maxLength={type==='faq'?16000:5000}
        defaultValue={type==='faq'?(value as {question:string;answer:string}[]|undefined)?.map(x=>x.question+' | '+x.answer).join('\n'):String(value??'')} placeholder={placeholder}/></label>;
      const defaultValue=type==='money'&&typeof value==='number'?(value/100).toFixed(2):
        type==='time'&&typeof value==='number'?String(Math.floor(value%1440/60)).padStart(2,'0')+':'+String(value%60).padStart(2,'0'):String(value??'');
      const decimal=type==='money'||type==='promotionAmount';
      return <label key={name}>{label}<input name={name} type={decimal?'number':type==='datetime'?'datetime-local':type} defaultValue={defaultValue}
        required={required} min={min} max={max} maxLength={['text','tel','email','password'].includes(type)?type==='password'?72:160:undefined}
        autoComplete={type==='password'?'new-password':undefined} minLength={type==='password'?12:undefined} step={decimal?'0.01':undefined} placeholder={placeholder}/></label>;
    })}
    </fieldset><Feedback error={error} message={success}/><Button type="submit" disabled={busy}>{busy?'Guardando…':label}</Button>
  </form>;
}

export function AdminAction({action,data,label,confirm,style='outline',onDone}:{action:string;data:unknown;label:string;confirm?:string;style?:string;onDone?:()=>void}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function run(){
    if(confirm&&!window.confirm(confirm)) return;
    setBusy(true);setError('');
    try{await api('/api/admin/'+action,data);onDone?.();router.refresh();}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <span className="inline-action"><Button className={style+' small'} disabled={busy} onClick={run}>{busy?'Guardando…':label}</Button><Feedback error={error}/></span>;
}
export function Login() {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const data=new FormData(e.currentTarget);
    setBusy(true);setError('');
    try{await api('/api/admin/login',{email:data.get('email'),password:data.get('password')});router.replace('/admin');router.refresh();}
    catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  return <form className="panel-form" onSubmit={submit}>
    <label>Correo electrónico<input name="email" type="email" autoComplete="username" required maxLength={200}/></label>
    <label>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={72}/></label>
    <Feedback error={error}/><Button type="submit" disabled={busy} className="wide">{busy?'Verificando…':'Iniciar sesión'}</Button>
  </form>;
}
export function Logout() {
  const router=useRouter();
  return <AdminAction action="logout" data={{}} label="Cerrar sesión" onDone={()=>router.replace('/admin/login')}/>;
}
export function Print(){return <Button className="outline no-print" onClick={()=>window.print()}>Imprimir</Button>;}
