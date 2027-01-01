// Build a self-contained, file-openable preview. Set ESBUILD_PATH if esbuild is not installed locally.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require(process.env.ESBUILD_PATH || 'esbuild');
const root = path.resolve(__dirname,'..');
const publicDir = path.join(root,'public');
const assets = {};
const mime = {'.svg':'image/svg+xml','.ttf':'font/ttf','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
for (const name of fs.readdirSync(path.join(publicDir,'assets'))) {
  const ext = path.extname(name);
  if (!mime[ext]) continue;
  assets['/assets/' + name] = 'data:' + mime[ext] + ';base64,' +
    fs.readFileSync(path.join(publicDir,'assets',name)).toString('base64');
}
const inlineAssets = text => text.replace(/\/assets\/[A-Za-z0-9_.-]+/g, name => assets[name] || name);
const bundle = esbuild.buildSync({entryPoints:[path.join(__dirname,'offline-entry.js')],
  bundle:true,write:false,format:'iife',platform:'browser',logLevel:'silent'}).outputFiles[0].text;
let html = fs.readFileSync(path.join(publicDir,'index.html'),'utf8');
const css = inlineAssets(['assets/fonts.css','styles.css'].map(p => fs.readFileSync(path.join(publicDir,p),'utf8')).join('\n'));
html = html.replace(/<link[^>]+(?:stylesheet|icon)[^>]*>/g,'').replace(/<script[^>]+src="\/app\.js[^"]*"[^>]*><\/script>/,'');
html = inlineAssets(html).replace('</head>', '<style>' + css + '</style></head>');
const script = 'window.__VIVAH_PREVIEW_ASSETS__=' + JSON.stringify(assets).replace(/</g,'\\u003c') + ';\n' + bundle;
html = html.replace('</body>', '<script>' + script.replace(/<\/script/gi,'<\\/script') + '</script></body>');
const out = path.join(root,'output','vivahlipi-offline-demo.html');
fs.mkdirSync(path.dirname(out),{recursive:true}); fs.writeFileSync(out,html);
console.log('Created ' + out);
