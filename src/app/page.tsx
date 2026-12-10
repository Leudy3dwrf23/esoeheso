import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, CalendarDays, ChevronRight, MapPin, MessageCircle, Navigation } from 'lucide-react';
import { suggestedSlots } from '@/lib/booking';
import { barbers,business,gallery,hours,openNow,products,promotions,services } from '@/lib/catalog';
import { dateAt, day, localTime, longDate, money, whatsapp } from '@/lib/domain';
import { weeklyHours } from '@/lib/weekly-hours';
import { PublicFooter, PublicHeader } from '@/components/public-shell';
import { Gallery } from '@/components/gallery';
import './home.css';

export const dynamic='force-dynamic';
const formatMinute = (min:number)=>min===1440?'12:00 a. m.':localTime(dateAt('2026-01-01',min));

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
    services(info.id),barbers(info.id),hours(info.id,true),gallery(info.id),products(info.id),promotions(info.id),
  ]);
  const now=new Date();
  const businessHours=schedule.filter(h=>h.barber_id===null);
  const opening=openNow(businessHours,now);
  const primary=catalog.filter(item=>!item.addon);
  const date=day(now);
  const activeOffers=offers.filter(o=>o.featured && o.starts_on<=date && (!o.weekdays.length || o.weekdays.includes(dateAt(date,720).getUTCDay())));
  const candidate=primary.find(item=>item.barbers.some(id=>team.some(b=>b.id===id)));
  const nextSlots=candidate
    ? await suggestedSlots(info,candidate,team.filter(b=>candidate.barbers.includes(b.id)).map(b=>b.id),schedule,now)
    : [];
  const nextDay=nextSlots[0]?.date;
  const style={'--gold':info.accent,'--ink':info.dark} as CSSProperties;
  const schema={'@context':'https://schema.org','@type':'HairSalon',name:info.name,address:info.address,hasMap:info.maps_url,
    ...(info.phone ? {telephone:'+'+info.phone}:{}),...(!info.demo?{openingHoursSpecification:businessHours.map(h=>({'@type':'OpeningHoursSpecification',dayOfWeek:['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][h.weekday],opens:clock(h.open_min),closes:clock(h.close_min)}))}:{})};
  return <div style={style} className="public-site">
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/>
    <PublicHeader info={info}/>
    <main id="contenido">
      <div className="wrap home-intro">
        <section className="home-hero" aria-labelledby="barberia">
          <div className="home-hero-copy">
            <a className="home-location" href="#ubicacion"><MapPin size={17} aria-hidden="true"/> {info.address}</a>
            <h1 id="barberia" translate="no">{info.name}</h1>
            <p className="home-description">{info.description || 'Consulta los servicios, elige tu horario y reserva tu cita en línea.'}</p>
            {info.slogan && info.slogan !== 'Cada detalle cuenta.' && <p className="home-slogan">{info.slogan}</p>}
            <div className="actions">
              <Link className="button" href="/reservar"><CalendarDays size={19} aria-hidden="true"/> Reservar cita</Link>
              <a className="home-text-link" href="#servicios">Ver precios <ChevronRight size={16} aria-hidden="true"/></a>
            </div>
            {info.demo && <p className="home-demo">Servicios y horarios de demostración.</p>}
          </div>
          <figure className="home-photo">
            <Image src={info.hero ?? '/hero.webp'} alt="" fill sizes="(max-width: 759px) 92vw, 52vw" preload unoptimized={!!info.hero}/>
            {!info.hero && <figcaption>Fotografía ilustrativa</figcaption>}
          </figure>
        </section>
        {candidate && nextDay && <section aria-labelledby="horas-disponibles" className="home-slots">
          <div><h2 id="horas-disponibles">Próximos turnos</h2><p>{candidate.name} <span>{money(candidate.price)} · {candidate.minutes} min</span></p></div>
          <div className="home-slot-picker">
            <p>{nextDay===date?'Hoy':longDate(dateAt(nextDay))}</p>
            <div className="suggested-times">{nextSlots.map(slot=>{
              const params=new URLSearchParams({servicio:candidate.id,barbero:slot.barberId,fecha:slot.date,hora:slot.start});
              return <Link key={slot.start} prefetch={false} href={'/reservar?'+params.toString()} aria-label={'Reservar '+candidate.name+' el '+longDate(dateAt(slot.date))+' a las '+localTime(slot.start)}>{localTime(slot.start)}<ArrowUpRight size={14} aria-hidden="true"/></Link>;
            })}</div>
          </div>
        </section>}
      </div>
      <section className="wrap section home-services" id="servicios">
        <h2 className="section-heading">Servicios y precios</h2>
        {primary.length ? <div className="service-list">{primary.map(s=>{
          const extras=catalog.filter(a=>s.addons.includes(a.id));
          return <article key={s.id}>
            <Link className="service-row" href={'/reservar?servicio='+s.id} aria-label={'Reservar '+s.name+', '+s.minutes+' minutos, '+money(s.price)}>
              {s.image && <Image src={s.image} alt="" width={56} height={56} unoptimized className="thumb"/>}
              <div className="service-copy"><h3>{s.name}</h3><p>{s.description}</p>
                {extras.length>0 && <small>Adicionales · {extras.map(a=>a.name).join(', ')}</small>}
              </div>
              <div className="service-price"><strong>{money(s.price)}</strong><span>{s.minutes} min</span></div>
              <span className="home-service-arrow"><ArrowUpRight aria-hidden="true" size={19}/></span>
            </Link>
          </article>;
        })}</div> : <p className="muted">Los servicios se publicarán cuando el negocio configure su catálogo.</p>}
      </section>
      {offers.length>0 && <section className="wrap section compact" id="promociones"><h2 className="section-heading">Promociones</h2>
        <div className="product-grid">{activeOffers.map(o=><article className="product" key={o.id}><div><h3>{o.title}</h3><p>{o.description}</p><Link className="text-link" href={'/promocion/'+o.id}>Ver promoción</Link></div></article>)}</div>
        <Link className="button outline" href="/promociones">Ver todas las promociones</Link>
      </section>}
      <section className="wrap section compact" id="galeria"><h2 className="section-heading">{info.demo?'Galería de ejemplo':'Galería de cortes'}</h2><Gallery items={photos}/></section>
      <section className="wrap section compact" id="productos"><div className="shop-heading"><h2>Productos</h2>{items.length>0&&<Link className="text-link" href="/tienda">Ver tienda</Link>}</div>
        {items.length ? <div className="product-grid">{items.slice(0,3).map(item=><article className="product" key={item.id}>
          {item.image && <Image src={item.image} alt={item.name} width={360} height={230} unoptimized/>}
          <div><span className="eyebrow">{item.category}</span><h3>{item.name}</h3><p>{item.description}</p><span>{money(item.price)} · {item.stock?'Disponible':'Agotado'}</span></div>
        </article>)}</div> : <p className="muted">Próximamente podrás consultar el catálogo en línea.</p>}
      </section>
      <section id="ubicacion" className="location"><div className="wrap section location-grid">
        <div><h2>Visítanos</h2><p><MapPin size={18} aria-hidden="true"/> {info.address}</p>
          <div className="actions">
            <a className="button" href={info.maps_url} target="_blank" rel="noreferrer"><Navigation size={18} aria-hidden="true"/> Cómo llegar</a>
            {info.whatsapp && <a className="button outline" href={whatsapp(info.whatsapp,'Hola, quisiera información de '+info.name+'.')} target="_blank" rel="noreferrer"><MessageCircle size={19} aria-hidden="true"/> WhatsApp</a>}
          </div>
        </div>
        <div><h3>Horario {info.demo && <small className="muted">de ejemplo</small>}</h3>
          {businessHours.length > 0 && <p className="home-status"><span className={opening?'status-dot open':'status-dot'} aria-hidden="true"/>{opening?'Abierto ahora':'Cerrado ahora'}</p>}
          {businessHours.length ? <dl className="hours">{weeklyHours(businessHours).map(({label,periods})=>{
            return <div key={label}><dt>{label}</dt><dd>{periods.length?periods.map(h=>formatMinute(h.open_min)+' – '+formatMinute(h.close_min)).join(' / '):'Cerrado'}</dd></div>;
          })}</dl> : <p>Horario por publicar.</p>}
        </div>
      </div></section>
      {(info.policy||info.faq.length>0)&&<section className="wrap section compact"><h2>Antes de reservar</h2>{info.policy&&<p className="preline">{info.policy}</p>}{info.faq.map((item,i)=><details key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section>}
    </main><PublicFooter info={info}/>
  </div>;
}
function clock(min:number){return String(Math.floor(min/60)).padStart(2,'0')+':'+String(min%60).padStart(2,'0');}
