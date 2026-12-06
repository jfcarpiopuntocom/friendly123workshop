const words = {
  en: {
    title: 'Work samples', home: 'Home', contact: 'Request a sample', language: 'Language',
    eyebrow: 'JFCarpio.com · Work samples', heading: 'See how the work comes together',
    intro: 'Explore examples of research, accessibility reviews and practical tools for business decisions.',
    view: 'Explore the samples', catalog: 'Samples and examples',
    catalogIntro: 'A closer look at the work, the questions behind it and the decisions it supports.',
    featured: 'Website accessibility', featuredText: 'A historical example from a review of JFCarpio.com, with a finding and a possible correction.',
    open: 'Open the sample', research: 'Market intelligence', researchText: 'Explore research on opportunities and risks in Latin America.', researchLink: 'Explore the research',
    tools: 'Business tools', toolsText: 'Explore dashboards designed to help businesses make informed decisions.', toolsLink: 'Explore the dashboards',
    ctaTitle: 'A sample for your company', ctaText: 'Tell us about your website or business and the kind of work you would like to see.',
    archive: 'Accessibility sample', date: 'Historical review · October 25, 2026',
    sampleIntro: 'This example illustrates a finding from a historical review of JFCarpio.com. It does not describe the current state of the website.',
    finding: 'Finding · text contrast', findingText: 'On the publications page, the review recorded text with a contrast ratio of 3.24:1 against a dark background. The referenced criterion for this text was 4.5:1.',
    impact: 'Why it matters', impactText: 'Low contrast can make text harder to read, especially for people with low vision.',
    correction: 'Possible correction', correctionText: 'Adjust the text or background color, then measure the rendered result. Review keyboard navigation and assistive technology as part of a broader assessment.',
    recent: 'Recent samples', historical: 'JFCarpio.com · Historical accessibility review', back: 'All samples', sampleRequest: 'Request an accessibility sample'
  },
  es: {
    title: 'Muestras de trabajo', home: 'Inicio', contact: 'Solicitar una muestra', language: 'Idioma',
    eyebrow: 'JFCarpio.com · Muestras de trabajo', heading: 'Conoce cómo se realiza el trabajo',
    intro: 'Explora ejemplos de investigación, revisiones de accesibilidad y herramientas prácticas para decisiones de negocio.',
    view: 'Explorar las muestras', catalog: 'Muestras y ejemplos',
    catalogIntro: 'Un vistazo al trabajo, las preguntas que lo originan y las decisiones que puede acompañar.',
    featured: 'Accesibilidad web', featuredText: 'Un ejemplo histórico de una revisión de JFCarpio.com, con un hallazgo y una posible corrección.',
    open: 'Abrir la muestra', research: 'Investigación de mercados', researchText: 'Explora investigaciones sobre oportunidades y riesgos en América Latina.', researchLink: 'Explorar la investigación',
    tools: 'Herramientas de negocio', toolsText: 'Conoce tableros diseñados para ayudar a las empresas a tomar decisiones.', toolsLink: 'Explorar los tableros',
    ctaTitle: 'Una muestra para tu empresa', ctaText: 'Cuéntanos sobre tu sitio o tu negocio y el tipo de trabajo que te gustaría conocer.',
    archive: 'Muestra de accesibilidad', date: 'Revisión histórica · 25 de octubre de 2026',
    sampleIntro: 'Este ejemplo presenta un hallazgo de una revisión histórica de JFCarpio.com. No describe el estado actual del sitio.',
    finding: 'Hallazgo · contraste del texto', findingText: 'En la página de publicaciones, la revisión registró una relación de contraste de 3,24:1 entre un texto y su fondo oscuro. El criterio de referencia para ese texto era 4,5:1.',
    impact: 'Por qué importa', impactText: 'Un contraste bajo puede dificultar la lectura, especialmente a personas con baja visión.',
    correction: 'Posible corrección', correctionText: 'Ajustar el color del texto o del fondo y medir el resultado en pantalla. Una evaluación más amplia también revisa la navegación por teclado y las tecnologías de asistencia.',
    recent: 'Muestras recientes', historical: 'JFCarpio.com · Revisión histórica de accesibilidad', back: 'Todas las muestras', sampleRequest: 'Solicitar una muestra de accesibilidad'
  }
};

const style = `
  .top .wrap { height: 68px; }
  .top .navlinks { margin-left: auto; display: flex; align-items: center; gap: 24px; }
  .top .navlinks a, .lang a { font: 700 15px Jost, sans-serif; text-decoration: none; }
  .lang { display: flex; gap: 12px; align-items: center; }
  .lang [aria-current] { color: #fff; font-weight: 700; }
  .samples-hero { position: relative; overflow: hidden; background: #060e1d; color: #fff; padding: 125px 0 68px; }
  .samples-hero::before { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #060e1d 0%, #060e1d 25%, rgba(6,14,29,.88) 56%, rgba(6,14,29,.40) 100%), url('https://jfcarpio.com/assets/v2/oficina-andes.webp') center / cover; }
  .samples-hero .wrap { position: relative; }
  .samples-hero .eyebrow { color: #f2f2f2; font-weight: 700; }
  .samples-hero h1 { overflow-wrap: anywhere; color: #fff; font-size: clamp(42px, 5.6vw, 72px); max-width: 730px; margin: 12px 0 18px; }
  .samples-hero p { overflow-wrap: anywhere; max-width: 580px; color: #fff; font-size: 19px; }
  .samples-hero .button { margin-top: 26px; }
  .button { display: inline-flex; align-items: center; min-height: 48px; padding: 11px 22px; background: #e86040; color: #060e1d; font-weight: 700; text-decoration: none; border-radius: 6px; }
  .samples-section { padding: 60px 0; }
  .samples-section h2 { margin-bottom: 14px; }
  .section-intro { max-width: 690px; }
  .sample-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 30px; }
  .sample-card { display: flex; flex-direction: column; background: #fff; border-top: 6px solid #1f55a6; box-shadow: 0 18px 40px -30px #060e1d; overflow: hidden; }
  .sample-card:nth-child(1) { border-color: #962d14; }
  .sample-card:nth-child(3) { border-color: #055c43; }
  .sample-card img { width: 100%; height: 178px; object-fit: cover; background: #eef2f8; }
  .sample-card .illustration { object-fit: contain; padding: 20px; }
  .recent { margin-top: 44px; }
  .recent a { display: block; margin-top: 14px; padding: 18px 20px; background: #fff; border-left: 5px solid #1f55a6; color: #0b1f3f; font-weight: 700; }
  .sample-card .content { padding: 24px; display: flex; flex-direction: column; gap: 14px; flex: 1; }
  .sample-card .content p { flex: 1; }
  .sample-card a, .detail a { color: #1a4c9c; font-weight: 700; }
  .invitation { background: #eef2f8; }
  .invitation p { max-width: 670px; margin: 0 0 22px; }
  .detail { padding: 120px 0 70px; }
  .detail h1 { font-size: clamp(40px, 5vw, 62px); margin: 20px 0; }
  .detail h2 { font-size: 30px; margin: 28px 0 12px; }
  .detail-body { max-width: 760px; }
  .detail .date { color: #1e2a44; font-weight: 700; }
  footer { background: #060e1d; color: #fff; padding: 32px 0; }
  footer a { color: #fff; }
  :focus-visible { outline: 3px solid #1f55a6; outline-offset: 4px; }
  @media (max-width: 500px) { .top .navlinks > a { display: none; } .top .wrap { gap: 8px; } .brand { font-size: 24px; } }
  @media (max-width: 750px) { .top .navlinks { gap: 14px; } .top .home-link { display: none; } .sample-grid { grid-template-columns: 1fr; } .samples-hero { padding: 112px 0 52px; } .samples-hero::before { background: linear-gradient(90deg, rgba(6,14,29,.97), rgba(6,14,29,.76)), url('https://jfcarpio.com/assets/v2/oficina-andes.webp') center / cover; } }
`;

function documentPage(lang, detail) {
  const t = words[lang];
  const prefix = lang === 'es' ? '/es' : '';
  const other = detail ? (lang === 'es' ? '/accessibility/' : '/es/accessibility/') : (lang === 'es' ? '/' : '/es/');
  const home = prefix ? '/es/' : '/';
  const sample = `${prefix}/accessibility/`;
  const mail = 'mailto:staff@jfcarpio.com?subject=' + encodeURIComponent(detail ? t.sampleRequest : t.contact);
  const main = detail ? `
    <main class="wrap detail"><div class="detail-body">
      <a href="${home}">← ${t.back}</a><h1>${t.archive}</h1><p class="date">${t.date}</p>
      <p>${t.sampleIntro}</p><h2>${t.finding}</h2><p>${t.findingText}</p>
      <h2>${t.impact}</h2><p>${t.impactText}</p><h2>${t.correction}</h2><p>${t.correctionText}</p>
      <p><a class="button" href="${mail}">${t.sampleRequest} →</a></p>
    </div></main>` : `
    <main><header class="samples-hero"><div class="wrap"><p class="eyebrow">${t.eyebrow}</p>
      <h1>${t.heading}</h1><p>${t.intro}</p><a class="button" href="#samples">${t.view} →</a></div></header>
      <section class="samples-section"><div class="wrap"><h2 id="samples">${t.catalog}</h2><p class="section-intro">${t.catalogIntro}</p>
      <div class="sample-grid">
        <article class="sample-card"><img class="illustration" src="https://jfcarpio.com/assets/v2/fluent-magnifying_glass_tilted_left.webp" alt="" width="600" height="400"><div class="content"><h3>${t.featured}</h3><p>${t.featuredText}</p><a href="${sample}">${t.open} →</a></div></article>
        <article class="sample-card"><img src="https://jfcarpio.com/assets/pbiu/network-pacific.jpg" alt="" width="600" height="400" loading="lazy"><div class="content"><h3>${t.research}</h3><p>${t.researchText}</p><a href="https://pacific-basin.jfcarpio.com/">${t.researchLink} →</a></div></article>
        <article class="sample-card"><img src="https://jfcarpio.com/assets/v2/fluent-bar_chart.webp" alt="" width="600" height="400" loading="lazy"><div class="content"><h3>${t.tools}</h3><p>${t.toolsText}</p><a href="https://jfcarpio.com/visores/">${t.toolsLink} →</a></div></article>
      </div><div class="recent"><h2>${t.recent}</h2><a href="${sample}">${t.historical} →</a></div></div></section>
      <section class="samples-section invitation"><div class="wrap"><h2>${t.ctaTitle}</h2><p>${t.ctaText}</p><a class="button" href="${mail}">${t.contact} →</a></div></section></main>`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${detail ? t.archive : t.title} · JFCarpio.com</title><meta name="description" content="${t.intro}">
    <link rel="alternate" hreflang="en" href="https://samples.jfcarpio.com${detail ? '/accessibility/' : '/'}">
    <link rel="alternate" hreflang="es" href="https://samples.jfcarpio.com${detail ? '/es/accessibility/' : '/es/'}">
    <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&family=Jost:wght@400;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="https://jfcarpio.com/assets/v2/tema.css"><style>${style}</style></head><body>
    <nav class="top" aria-label="${t.language}"><div class="strip"></div><div class="wrap">
      <a class="brand" href="https://jfcarpio.com/">JFCarpio<span>.com</span></a>
      <div class="navlinks"><a class="home-link" href="https://jfcarpio.com/">${t.home}</a><a href="${mail}">${t.contact}</a>
      <div class="lang" aria-label="${t.language}">${lang === 'en' ? '<span aria-current="page">EN</span>' : `<a href="${other}" lang="en" hreflang="en">EN</a>`}${lang === 'es' ? '<span aria-current="page">ES</span>' : `<a href="${other}" lang="es" hreflang="es">ES</a>`}</div></div>
    </div></nav>${main}<footer><div class="wrap"><a href="https://jfcarpio.com/">JFCarpio.com</a> · <a href="mailto:staff@jfcarpio.com">staff@jfcarpio.com</a></div></footer></body></html>`;
}

export default {
  fetch(request) {
    const path = new URL(request.url).pathname;
    const routes = { '/': ['en', false], '/es/': ['es', false], '/accessibility/': ['en', true], '/es/accessibility/': ['es', true] };
    const route = routes[path];
    if (!route) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return new Response(documentPage(...route), { headers: { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' } });
  }
};
