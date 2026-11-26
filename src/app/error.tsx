'use client';
export default function ErrorPage({reset}:{reset:()=>void}) {return <main id="contenido" className="wrap section"><h1>No pudimos abrir esta página</h1><p>Comprueba la conexión y vuelve a intentarlo.</p><button className="button" onClick={reset}>Reintentar</button></main>;}
