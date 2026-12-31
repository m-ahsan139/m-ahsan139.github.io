// Every project on the site. Add one here and it appears behind its door.
// n name, k kind, d description, s built with, u link, t link text, i image in img/
const ROOMS = [
  { id: 'ai', can: ['Chat assistants', 'Answers with sources', 'News automation', 'Image generation'], name: 'AI tools', art: 0, intro: 'Assistants, a news site that runs itself, and tools for writing and pictures.', list: [
    { n: 'LegalMind AI', k: 'Final-year team project', d: 'Answers questions about Pakistani law in English and Urdu and shows the sections behind each answer. When the sources do not support an answer, it declines. It found the right statute for 15 of 18 test questions.', s: ['React', 'FastAPI', 'SQLite', 'Pinecone', 'Gemini'], u: 'https://m-ahsan139.github.io/legalmind.html', t: 'Read the case study', i: 'legalmind' },
    { n: 'Mindly', k: 'AI chat', d: 'My own chat assistant. Friendly mode talks things through, Solve mode works problems out, and it can search the web when a question needs fresh facts.', s: ['Next.js', 'Vercel'], u: 'https://mindly-delta.vercel.app', t: 'Chat with Mindly', i: 'mindly' },
    { n: 'AI Daily', k: 'News website', d: 'A technology news site that updates itself. It reads publishers\u2019 feeds through the day, groups reports of the same event and links every story to the original.', s: ['Next.js', 'TypeScript', 'Tailwind CSS'], u: 'https://ai-daily-mu-seven.vercel.app', t: 'Read AI Daily', i: 'aidaily' },
    { n: 'Darkroom', k: 'Image generator', d: 'Describe a scene and get realistic pictures back. Choose the style, shape and number of images, in a chat that keeps your earlier work.', s: ['JavaScript', 'Pollinations API'], u: 'https://darkroom-ai-orcin.vercel.app', t: 'Open Darkroom', i: 'darkroom' },
    { n: 'MIND FORGE', k: 'Prompt builder', d: 'Turns a plain idea into a structured prompt with a role, steps, limits and an output format, for ChatGPT, Claude or Gemini. It runs fully in the browser.', s: ['React', 'Vite'], u: 'https://mind-forge-one-amber.vercel.app', t: 'Open MIND FORGE', i: 'mindforge' },
    { n: 'Mini Chat', k: 'On-device AI', d: 'A chat where the AI model downloads once and then runs on your own device, so messages are not sent to a server.', s: ['React', 'WebGPU'], u: 'https://ahsan-mini-chat.vercel.app', t: 'Open Mini Chat' },
  ] },
  { id: 'games', can: ['3D open worlds', 'Online multiplayer', 'Sports and racing', 'Phone and keyboard controls'], name: 'Games', art: 1, intro: 'Games that run in the browser, on a computer or a phone.', list: [
    { n: 'Scarlet Man', k: '3D open world', d: 'A superhero flies over a city with traffic and pedestrians, throws cars with crimson energy, storms a snowy fortress and faces a boss on a ruined planet.', s: ['Three.js', 'JavaScript'], i: 'scarletman' },
    { n: 'Thornfell', k: '3D sword fighting', d: 'Ride through an open vale, win six fights and take the castle from the Warden. Cut, block, dodge, parry and call your horse.', s: ['3D', 'Vite'], u: 'https://thornfell.vercel.app', t: 'Play Thornfell', i: 'thornfell' },
    { n: 'Mangla Open', k: '3D tennis', d: 'Clay court tennis by the lake, against three opponents. Drive, slice and lob, and hold a shot longer for more power.', s: ['3D', 'Vite'], u: 'https://mangla-open-tennis.vercel.app', t: 'Play tennis', i: 'mangla' },
    { n: 'Play Arcade', k: 'Seven games in one', d: '3D cricket, sword fights, car and bike racing, a small adventure, and two games with big buttons for little children.', s: ['React', 'Vite'], u: 'https://play-arcade-eta.vercel.app', t: 'Open the arcade', i: 'arcade' },
    { n: 'Ludo OG', k: 'Online multiplayer', d: 'Ludo for two to four players. Share a room code with friends, chat while you play, or take on the computer.', s: ['JavaScript', 'Real-time rooms'], u: 'https://ludo-og.vercel.app', t: 'Play Ludo', i: 'ludo' },
    { n: 'CQB Killhouse', k: '3D prototype', d: 'A close-quarters action game prototype, planned for computers and phones.', s: ['3D'] },
    { n: 'Seoul 2087: The Rift', k: 'RPG prototype', d: 'A role-playing game set in a near-future city of monster hunters.', s: ['Game design'] },
  ] },
  { id: 'apps', can: ['Private networking', 'Document scanning', 'Student tools', 'Urdu and English'], name: 'Web apps', art: 2, intro: 'Tools for everyday jobs, from scanning a page to linking a squad of PCs.', list: [
    { n: 'WARLINK', k: 'Private gaming network', d: 'Links friends\u2019 PCs into one private network so LAN games work across cities. Traffic goes directly between players through encrypted tunnels, with a relay when a router blocks it.', s: ['Next.js', 'Supabase', 'Tauri', 'Rust', 'WireGuard'], u: 'https://warlink-one.vercel.app', t: 'See WARLINK', i: 'warlink' },
    { n: 'SCAN_IT', k: 'Document scanner', d: 'Point the camera at a page. It finds the edges, straightens the page, removes shadows and saves a clean PDF. Scans stay on your device.', s: ['JavaScript', 'PDF'], u: 'https://scan-it-lake.vercel.app', t: 'Scan a page', i: 'scanit' },
    { n: 'Quran in Urdu', k: 'Reading and stories', d: 'The whole Quran with Urdu and English translation and recitation, plus fifty illustrated stories. No prophet, angel or person is ever pictured.', s: ['JavaScript', 'Urdu and English'], u: 'https://quran-in-urdu.vercel.app', t: 'Open the site', i: 'quran' },
    { n: 'Kaghzaat', k: 'Student tools', d: 'Checks that your name matches on every document before an office finds the mistake, works out your CGPA and converts it to a German grade.', s: ['JavaScript'], u: 'https://kaghzaat.vercel.app', t: 'Check your papers', i: 'kaghzaat' },
    { n: 'Gongbuon', k: 'Worksheets for Korean schools', d: 'Teachers and students choose a grade, subject and unit, then print a worksheet with its answer key.', s: ['Next.js', 'Accounts'], u: 'https://gongbuon.vercel.app', t: 'Open Gongbuon', i: 'gongbuon' },
    { n: 'Did You Know?', k: 'Fact explorer', d: '175 sourced facts across 12 subjects, with a daily discovery, search and bookmarks.', s: ['HTML, CSS and JavaScript'], u: 'https://m-ahsan139.github.io/did-you-know/', t: 'Discover something', i: 'didyouknow' },
    { n: 'Troubleshooting reports', k: 'WAPDA Power Station Mangla', d: 'The fault-reporting app from my internship: create, assign, review, revise and close, with five staff roles. For internal use, so there is no public link.', s: ['React', 'Node.js', 'MongoDB'] },
    { n: 'TaskFlow', k: 'Task board', d: 'A small task manager in the browser.', s: ['JavaScript'], u: 'https://m-ahsan139.github.io/taskflow.html', t: 'Open TaskFlow' },
    { n: 'Ledger', k: 'Money tracker', d: 'A small ledger for income and spending.', s: ['JavaScript'], u: 'https://m-ahsan139.github.io/ledger.html', t: 'Open Ledger' },
    { n: 'TextCraft', k: 'Text tools', d: 'A small set of tools for working with text.', s: ['JavaScript'], u: 'https://m-ahsan139.github.io/textcraft.html', t: 'Open TextCraft' },
  ] },
  { id: 'business', can: ['Online shops', 'WhatsApp ordering', 'Owner dashboards', 'Own domain and hosting'], name: 'Business websites', art: 3, intro: 'Shops, a travel agency, a school and people who needed to be found online.', list: [
    { n: 'AK Travels', k: 'Travel agency, Mirpur', d: 'Umrah packages, group tickets and tours, with customer accounts. I put it live on a Linux server with its own database and the agency\u2019s own domain.', s: ['MongoDB', 'Express', 'React', 'Node.js', 'Ubuntu VPS'], u: 'https://aktravelsmirpur.com', t: 'Visit AK Travels', i: 'aktravels' },
    { n: 'H & A Collection', k: 'Women\u2019s suits', d: 'An online shop with WhatsApp ordering. The owner adds suits, prices and photos from a private shop manager.', s: ['JavaScript', 'Vercel'], u: 'https://h-and-a-collection.vercel.app', t: 'Visit the shop', i: 'hacollection' },
    { n: 'H & A Collections, second design', k: 'Shop redesign', d: 'A richer version of the shop with a moving showcase and a studio where you mix your own suit colours.', s: ['Next.js'], u: 'https://ha-collections-psi.vercel.app', t: 'See the design', i: 'hacollections' },
    { n: 'Bismillah Garments', k: 'Menswear, Mirpur', d: 'A clothing shop in English and Urdu. Pick an item, size and colour, and the WhatsApp order writes itself.', s: ['Next.js'], u: 'https://bismillah-garments.vercel.app', t: 'Visit the shop', i: 'bismillah' },
    { n: 'Standard Public School, Astore', k: 'School website', d: 'A website design for a school in Astore.', s: ['HTML and CSS'] },
    { n: 'Daniyal Ahmed Awan', k: 'Portfolio website', d: 'A portfolio for a civil engineer, laid out like a drawing sheet.', s: ['HTML and CSS'], u: 'https://daniyal-ahmed-awan.vercel.app', t: 'View portfolio' },
    { n: 'Momin Masood', k: 'Portfolio website', d: 'A portfolio for my final-year teammate, an AI and software engineer.', s: ['HTML and CSS'], u: 'https://momin-masood-portfolio.vercel.app', t: 'View portfolio' },
    { n: 'PHP online store', k: 'Learning project', d: 'A shop with sign-up, a cart and an admin dashboard for products.', s: ['PHP', 'MySQL'], u: 'https://github.com/m-ahsan139/WEB-PROJECTS', t: 'See the code' },
  ] },
];
// y drives the big number; leave w for the text shown above the title
const STORY = [
  { y: 2026, w: 'Now', h: 'Open to roles and MS scholarships', d: 'Looking for engineering roles and a master\u2019s in software engineering or applied AI.' },
  { y: 2026, w: '2026', h: 'Software Engineering graduate', d: 'BSc from Mirpur University of Science and Technology with a CGPA of 3.25 out of 4.00.' },
  { y: 2026, w: 'Final year', h: 'LegalMind AI', d: 'A Pakistani law assistant in English and Urdu, built with Momin Masood and Shaheer Ayyaz and supervised by Dr. Anum Tariq.' },
  { y: 2026, w: '2026', h: 'Building and publishing', d: 'AI tools, 3D browser games and websites for businesses in Mirpur.' },
  { y: 2025, w: 'August to October 2025', h: 'Software Development Intern, WAPDA', d: 'At the Mangla power station I built the app staff use to report faults and follow them to a fix.' },
  { y: 2022, w: '2022', h: 'Started at MUST, Mirpur', d: 'Alongside the degree I led videography for the SES Society.' },
  { y: 2022, w: 'Alongside my studies', h: 'Media Manager, Brother\u2019s Shops', d: 'A year of social media, graphics and product photography.' },
  { y: 2022, w: 'Alongside my studies', h: 'Online tutor and intern', d: 'I taught maths, English, physics and chemistry to five students in Dubai, Bahrain, Muscat, Toronto and Qatar, and interned at Moborid.' },
];
