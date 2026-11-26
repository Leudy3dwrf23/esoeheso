import type { ClientRow } from '@/lib/admin-queries';
import type { Field } from './admin-forms';
export function clientFields(client?:ClientRow):Field[]{
  return [
    {name:'name',label:'Nombre',value:client?.name,required:true},
    {name:'phone',label:'Teléfono',type:'tel',value:client?'+'+client.phone:undefined,required:true},
    {name:'image',label:'Fotografía privada',type:'image',value:client?.image,private:true},
    {name:'notes',label:'Notas internas',type:'textarea',value:client?.notes},
  ];
}
