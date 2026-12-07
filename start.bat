@echo off
cd /d "%~dp0"
echo.
echo  CHASSE LE BRODIRO ! — 5LE / Serveur 2204
echo  Ouvre http://localhost:5188
echo  Ctrl+C pour arreter le serveur.
echo.
start "" "http://localhost:5188/"
node -e "const http=require('http');const fs=require('fs');const path=require('path');const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.md':'text/markdown','.svg':'image/svg+xml','.webp':'image/webp'};const root=process.cwd();http.createServer((req,res)=>{let u=decodeURIComponent((req.url||'/').split('?')[0]);if(u==='/')u='/index.html';const f=path.normalize(path.join(root,u));if(!f.startsWith(root)){res.writeHead(403);return res.end();}fs.readFile(f,(e,data)=>{if(e){res.writeHead(404);return res.end('404');}res.writeHead(200,{'Content-Type':mime[path.extname(f)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(data);});}).listen(5188,()=>console.log('Pret sur http://localhost:5188'));"
