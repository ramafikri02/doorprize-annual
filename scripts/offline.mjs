import { readdir, readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
await mkdir("dist/projector", { recursive: true });
await writeFile("dist/projector/index.html", await readFile("dist/index.html"));
const files = (await readdir("dist", { recursive: true })).filter(
  (x) =>
    x === "index.html" ||
    x === "projector/index.html" ||
    (x.startsWith("assets/") && !x.endsWith(".map")),
);
const digest = createHash("sha256");
for (const file of files) digest.update(await readFile(`dist/${file}`));
const name = `spin-${digest.digest("hex").slice(0, 12)}`;
const source = `const CACHE=${JSON.stringify(name)},FILES=${JSON.stringify(files.map((x) => "/" + x))};
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('spin-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{const request=event.request,url=new URL(request.url);if(request.method!=='GET'||url.origin!==self.location.origin)return;if(request.mode==='navigate'){event.respondWith(fetch(request).catch(()=>caches.open(CACHE).then(cache=>cache.match('/index.html'))));return;}if(FILES.includes(url.pathname))event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(request,{ignoreVary:true}))||fetch(request)));});`;
await writeFile("dist/sw.js", source);
console.log(`Offline cache prepared: ${files.length} assets.`);
