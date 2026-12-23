// Only fixed, public company information is used here. No account or request data.
const origin='https://multiprofile.silentbot.online';
const publisher={
  '@type':'Organization','@id':origin+'/#publisher',name:'Silent Bot Online',alternateName:'SilentBot',
  url:'https://silentbot.online/',logo:origin+'/icon-512.png',email:'support@silentbot.online',
  telephone:'+15304816886',address:{'@type':'PostalAddress',streetAddress:'Silicon Tower, Tech Avenue',
    addressLocality:'San Francisco',addressRegion:'CA',postalCode:'94105',addressCountry:'US'},
  contactPoint:{'@type':'ContactPoint',contactType:'customer support',email:'support@silentbot.online',telephone:'+15304816886'}
};
const inbox='<a href="mailto:support@silentbot.online">support@silentbot.online</a>';
const phone='<a href="tel:+15304816886">+1 (530) 481-6886</a>';
const pages={
  '/about':{
    type:'AboutPage',title:'About Silent MultiProfile',heading:'About Silent MultiProfile',
    kicker:'A SilentBot workspace for browser profiles',
    description:'Learn how Silent MultiProfile organizes browser profiles across devices, stores account preferences and keeps browsing data on your computer.',
    lead:'Keep projects, clients and test environments separate. Save the browser, start page and notes for each profile, then choose the profile you need on each signed-in device.',
    section:'Core architectural principles',
    cards:[
      ['Profile storage','The Windows app gives each embedded profile its own WebView2 storage. Saved preferences follow your account. Local browser cookies and history stay on the device.'],
      ['Workspace architecture','The MySQL workspace groups records into six areas. Explore <a href="/#authentication">authentication</a>, <a href="/#verification">verification</a>, <a href="/#profiles-devices">profiles and devices</a>, <a href="/#communication">communication</a>, <a href="/#administration">administration</a> and <a href="/#maintenance">maintenance</a>.'],
      ['Device testing','Preview a page at phone, tablet or desktop sizes in the Windows app. To test Android apps, use a configured Android Virtual Device or sign in on a real phone.'],
      ['Connection checks','The <a href="/start">browser start page</a> shows the IP address seen by this site. Compare it with an expected address in Devices. The check uses your current network and does not reroute traffic.'],
      ['Account protection','Confirm your email, set up an authenticator and keep your recovery codes private. Review recent activity and sign out other devices from your dashboard.'],
      ['Machine-readable information','Use the <a href="/sitemap.xml">sitemap</a>, <a href="/llms.txt">public page index</a> or <a href="/about.md">Markdown overview</a> to reference product information. These resources contain public information only.']
    ],
    end:'Publisher and engineering',detail:'Silent Bot Online publishes Silent MultiProfile. We build tools that help teams organize browser work, review account access and test layouts across devices.',
    next:'/contact',action:'Contact Support &amp; Engineering'
  },
  '/contact':{
    type:'ContactPage',title:'Contact Silent MultiProfile Support',heading:'Contact &amp; Support',
    kicker:'Direct communication channels · Silent MultiProfile',
    description:'Contact Silent MultiProfile support by email or phone for help with sign-in, browser profiles, installation, bug reports and technical questions.',
    lead:'Get help with account access, Windows and Android setup, or a browser profile that won’t open. You can also report a bug or ask an engineering question.',
    section:'Reach the Silent MultiProfile team',
    cards:[
      ['Email support',inbox+'<br>Our response target is under four hours.'],
      ['Telephone &amp; hotline',phone+'<br>Monday–Friday, 09:00–18:00 UTC'],
      ['Registered office','Silicon Tower, Tech Avenue<br>San Francisco, CA 94105<br>United States'],
      ['Official websites','<a href="/">multiprofile.silentbot.online</a><br><a href="https://silentbot.online/">silentbot.online</a>']
    ],
    end:'What to include in a bug report',detail:'Tell us which device, operating system and browser you used, what you tried and what happened. Include the error text if possible. Remove personal details from screenshots. Never send passwords, session cookies, verification codes, recovery codes or reset links.',
    next:'/about',action:'Read About Us'
  }
};
const plain=s=>s.replaceAll('&amp;','&').replace(/<br>/g,'\n').replace(/<a href="([^"]+)">([^<]+)<\/a>/g,(_,link,label)=>'['+label+']('+new URL(link,origin).href+')');
export function publicText(path){
  if(path==='/llms.txt')return '# Silent MultiProfile\n\n> A SilentBot workspace for organizing browser profiles and device preferences.\n\n## Public information\n\n'+[
    ['About Silent MultiProfile','/about.md'],['Contact and support','/contact.md'],['Dashboard previews','/#showcase'],
    ['Features','/#features'],['Network management','/#network-management'],['Platforms','/#platforms'],
    ['Apps and updates','/downloads'],['Roadmap','/#roadmap'],['Privacy','/privacy'],['Terms','/terms']
  ].map(([label,route])=>'- ['+label+']('+origin+route+')').join('\n')+'\n';
  if(!['/about.md','/contact.md'].includes(path))return null;
  const p=pages[path.slice(0,-3)];
  return ['# '+plain(p.heading),p.kicker,p.lead,'## '+p.section,...p.cards.map(([title,body])=>'### '+plain(title)+'\n\n'+plain(body)),
    '## '+p.end,p.detail,'['+plain(p.action)+']('+origin+p.next+')'].join('\n\n')+'\n';
}
export function companyDocument(route,html){
  const p=pages[route],href=origin+route;
  const structured={'@context':'https://schema.org','@graph':[publisher,{'@type':p.type,url:href,name:p.title,description:p.description,about:{'@id':publisher['@id']},publisher:{'@id':publisher['@id']}}]};
  const head='<title>'+p.title+'</title><meta name="description" content="'+p.description+'">'+
    '<link rel="canonical" href="'+href+'"><link rel="alternate" type="text/markdown" href="'+href+'.md">'+
    '<meta property="og:type" content="website"><meta property="og:title" content="'+p.title+'"><meta property="og:description" content="'+p.description+'">'+
    '<meta property="og:url" content="'+href+'"><meta property="og:image" content="'+origin+'/icon-512.png">'+
    '<script type="application/ld+json">'+JSON.stringify(structured)+'</script>';
  const body=`<main class="company-page" aria-labelledby="company-title"><div class="wrap">
    <div class="company-heading"><div class="subtitle">${p.kicker}</div><h1 id="company-title">${p.heading}</h1><p>${p.lead}</p></div>
    <h2>${p.section}</h2><div class="company-grid">${p.cards.map(([heading,description],i)=>`<section><span aria-hidden="true">0${i+1}</span><h3>${heading}</h3><p>${description}</p></section>`).join('')}</div>
    <section class="company-end"><h2>${p.end}</h2><p>${p.detail}</p></section>
    <div class="company-actions"><a href="${p.next}">${p.action} →</a><a href="/">Return to Homepage</a></div>
    </div></main>`;
  return html.toString('utf8')
    .replace(/<meta (?:name="description"|property="og:[^"]+") [^>]*>|<link rel="canonical"[^>]*>|<script type="application\/ld\+json">[\s\S]*?<\/script>/gi,'')
    .replace(/<title>[^<]*<\/title>/i,()=>head).replace(/<main\b[^>]*>[\s\S]*?<\/main>/i,()=>body);
}
