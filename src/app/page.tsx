import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { CalendarDays, Clock3, MapPin, MessageCircle, Navigation, Scissors, Sparkles, WandSparkles } from 'lucide-react';
import { availability } from '@/lib/booking';
import { barbers,business,gallery,hours,openNow,products,promotions,services } from '@/lib/catalog';
import { addDays, dateAt, day, localTime, longDate, money, whatsapp, WEEKDAYS } from '@/lib/domain';
import { PublicFooter, PublicHeader } from '@/components/public-shell';
import { Gallery } from '@/components/gallery';

export const dynamic='force-dynamic';
const formatMinute = (min:number)=>min===1440?'12:00 a. m.':localTime(dateAt('2026-01-01',min));
const icons=[Scissors,WandSparkles,Sparkles];

export async function generateMetadata() {
  const info = await business().catch(()=>null);
  if (!info) return {};
  const origin = process.env.APP_ORIGIN ?? 'http://localhost:3000';
  const description = info.description || 'Barbería en Santiago de los Caballeros. Explora servicios y reserva tu cita.';
  return {title:{absolute:info.name+' · Santiago de los Caballeros'},description,
    metadataBase:new URL(origin),alternates:{canonical:'/'},openGraph:{type:'website',locale:'es_DO',title:info.name,description,images:[info.hero ?? '/hero.webp']}};
}
export default async function Home() {
  const info = await business().catch(()=>null);
  if (!info) return <><PublicHeader/><main id="contenido" className="wrap section"><h1>Yeiker Barber Shop</h1><p>El sitio está temporalmente fuera de servicio. Inténtalo más tarde.</p></main></>;
  const [catalog,team,schedule,photos,items,offers]=await Promise.all([
    services(info.id),barbers(info.id),hours(info.id),gallery(info.id),products(info.id),promotions(info.id),
  ]);
  const opening=openNow(schedule);
  const primary=catalog.filter(item=>!item.addon);
  const date=day();
  const activeOffers=offers.filter(o=>o.featured && o.starts_on<=date && (!o.weekdays.length || o.weekdays.includes(dateAt(date,720).getUTCDay())));
  const candidate=primary.find(item=>item.barbers.some(id=>team.some(b=>b.id===id)));
  const candidateBarber=team.find(b=>candidate?.barbers.includes(b.id));
  let nextDay=date;
  let nextSlots:string[]=[];
  if (candidate && candidateBarber) {
    const scan = await Promise.all(Array.from({length:Math.min(7,info.max_days+1)},(_,i)=>{
      const checkDate=addDays(date,i);
      return availability(info.id,{barberId:candidateBarber.id,date:checkDate,serviceIds:[candidate.id]}).then(({slots})=>({date:checkDate,slots})).catch(()=>({date:checkDate,slots:[] as string[]}));
    }));
    const next=scan.find(result=>result.slots.length);
    if(next){nextDay=next.date;nextSlots=next.slots.slice(0,3);}
  }
  const style={'--gold':info.accent,'--ink':info.dark} as CSSProperties;
  const schema={'@context':'https://schema.org','@type':'HairSalon',name:info.name,address:info.address,hasMap:info.maps_url,
    ...(info.phone ? {telephone:'+'+info.phone}:{}),...(!info.demo?{openingHoursSpecification:schedule.map(h=>({'@type':'OpeningHoursSpecification',dayOfWeek:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][h.weekday],opens:clock(h.open_min),closes:clock(h.close_min)}))}:{})};
  return <div style={style} className="public-site">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/>
    <PublicHeader info={info}/>
    <main id="contenido">
      <section className="hero">
        <Image src={info.hero ?? '/hero.webp'} alt="" className="hero-photo" fill sizes="100vw" preload unoptimized={!!info.hero}/>
        <div className="hero-shade"/>
        <div className="wrap hero-copy">
          <p className="eyebrow"><span/> BARBERÍA EN SANTIAGO</p>
          <h1>{info.slogan==='Cada detalle cuenta.' ? <>Cada detalle<br/><em>cuenta.</em></> : info.slogan || info.name}</h1>
          <p className="hero-description">{info.description || 'Explora los servicios y consulta la disponibilidad en Santiago de los Caballeros.'}</p>
          <div className="actions"><Link className="button" href="/reservar"><CalendarDays size={19}/> Reserva tu cita</Link>
            {info.whatsapp && <a className="button outline" href={whatsapp(info.whatsapp,'Hola, quisiera información de '+info.name+'.')} target="_blank" rel="noreferrer"><MessageCircle size={19}/> WhatsApp</a>}
          </div>
          <div className="hero-location"><MapPin size={17}/><span>{info.address}</span></div>
        </div>
        {!info.hero && <small className="photo-credit">Fotografía ilustrativa</small>}
      </section>
      <div className="service-strip"><div className="wrap strip-row">
        <div className="strip-status"><span className={opening?'status-dot open':'status-dot'}/><div><strong>{schedule.length ? opening?'Abierto ahora':'Cerrado ahora':'Horario por configurar'}</strong>{info.demo && <small>Datos de demostración</small>}</div></div>
        <div className="strip-slots"><Clock3 size={19}/><div><strong>Próximos horarios</strong><small>{nextSlots.length ? (nextDay===date?'Hoy':longDate(dateAt(nextDay)))+' · '+nextSlots.map(localTime).join('  /  ') : 'Consulta la agenda en línea'}</small></div></div>
        <Link href="/reservar" className="text-link">Ver disponibilidad</Link>
      </div></div>
      <section className="wrap section" id="servicios">
        <div className="section-heading"><p className="eyebrow">SERVICIOS</p><h2>Elige tu próximo corte.</h2></div>
        {primary.length ? <div className="service-list">{primary.map((s,i)=>{const Icon=icons[i%icons.length];return <article key={s.id} className="service-row">
          {s.image ? <Image src={s.image} alt="" width={60} height={60} unoptimized className="thumb"/> : <span className="service-icon"><Icon size={24} strokeWidth={1.5}/></span>}
          <div><h3>{s.name}</h3><p>{s.description}</p>{s.addons.length>0&&<small>Adicionales · {catalog.filter(a=>s.addons.includes(a.id)).map(a=>a.name).join(', ')}</small>}</div>
          <div className="service-price"><strong>{money(s.price)}</strong><span><Clock3 size={14}/> {s.minutes} min</span></div>
          <Link className="button outline" href={'/reservar?servicio='+s.id}>Reservar<span className="sr-only"> {s.name}</span></Link>
        </article>;})}</div> : <p className="muted">Los servicios se publicarán cuando el negocio configure su catálogo.</p>}
      </section>
      {offers.length>0 && <section className="wrap section compact" id="promociones"><div className="section-heading"><p className="eyebrow">PROMOCIONES</p><h2>Ofertas de temporada</h2></div>
        <div className="product-grid">{activeOffers.map(o=><article className="product" key={o.id}><div><h3>{o.title}</h3><p>{o.description}</p><Link className="text-link" href={'/promocion/'+o.id}>Ver promoción</Link></div></article>)}</div>
        <Link className="button outline" href="/promociones">Ver todas las promociones</Link>
      </section>}
      <section className="wrap section compact" id="galeria"><div className="section-heading"><p className="eyebrow">GALERÍA</p><h2>{info.demo?'Estilos de ejemplo':'Trabajo de barbería'}</h2></div><Gallery items={photos}/></section>
      <section className="wrap section compact" id="productos"><div className="section-heading"><p className="eyebrow">PRODUCTOS</p><h2>Cuidado personal</h2></div>
        {items.length ? <><div className="product-grid">{items.map(item=><article className="product" key={item.id}>
          {item.image && <Image src={item.image} alt={item.name} width={360} height={230} unoptimized/>}
          <div><span className="eyebrow">{item.category}</span><h3>{item.name}</h3><p>{item.description}</p><span>{money(item.price)} · {item.stock?'Disponible':'Agotado'}</span></div>
        </article>)}</div><Link className="button outline" href="/tienda">Ver tienda y carrito</Link></> : <p className="muted">Próximamente podrás consultar el catálogo en línea.</p>}
      </section>
      <section id="ubicacion" className="location"><div className="wrap section location-grid">
        <div><p className="eyebrow">VISÍTANOS</p><h2>En Santiago de los Caballeros</h2><p><MapPin size={18}/> {info.address}</p><a className="button" href={info.maps_url} target="_blank" rel="noreferrer"><Navigation size={18}/> Cómo llegar</a></div>
        <div><h3>Horario {info.demo && <small className="muted">de ejemplo</small>}</h3>
          {schedule.length ? <dl className="hours">{WEEKDAYS.map((name,i)=>{
            const periods=schedule.filter(h=>h.weekday===i);
            return <div key={name}><dt>{name}</dt><dd>{periods.length?periods.map(h=>formatMinute(h.open_min)+' – '+formatMinute(h.close_min)).join(' / '):'Cerrado'}</dd></div>;
          })}</dl> : <p>Horario por publicar.</p>}
        </div>
      </div></section>
      {(info.policy||info.faq.length>0)&&<section className="wrap section compact"><h2>Antes de reservar</h2>{info.policy&&<p className="preline">{info.policy}</p>}{info.faq.map((item,i)=><details key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>}
    </main><PublicFooter info={info}/>
  </div>;
}
function clock(min:number){return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');}
