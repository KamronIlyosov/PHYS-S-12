const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events'),{pathToFileURL}=require('node:url');
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true,args:['--disable-background-networking','--disable-extensions','--enable-unsafe-swiftshader']});
let enc;
try{
 const width=Number(process.env.W||1200);
 const p=await b.newPage({viewport:{width,height:width/2}});
 p.on('pageerror',e=>console.log(e));p.on('console',m=>console.log(m.text().slice(-700)));
 await p.goto(pathToFileURL(path.resolve('screen.html')).href+'?w='+width);
 if(!await p.evaluate(()=>!!window.draw))throw Error('Failed to load');
 const fps=48, sec=13,make=!!process.env.MOVIE;
 if(make){
  enc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',''+fps,'-vcodec','mjpeg','-i','-','-vf','scale=1600:800:flags=lanczos:out_range=tv:out_color_matrix=bt709,format=yuv420p','-color_primaries','bt709','-colorspace','bt709','-color_trc','bt709','-c:v','libx264','-preset','fast','-threads','4','-crf','18','-movflags','+faststart','-an','master.mp4'],{stdio:['pipe','inherit','inherit']});
 }
 const times=make?Array.from({length:sec*fps},(_,i)=>i/fps):process.argv.slice(2).map(Number);
 let n=0;
 for(const t of times){
  const stats=await p.evaluate(t=>window.draw(t),t);
  const buf=await p.screenshot({type:'jpeg',quality:97,timeout:10000});
  if(!make||n%30===0){console.log(t,stats);fs.writeFileSync((process.env.OUT||'frame')+t+'.jpg',buf)}
  if(make&&!enc.stdin.write(buf))await once(enc.stdin,'drain');n++;
 }
 if(make){enc.stdin.end();if((await once(enc,'exit'))[0])throw Error('encoder failed')}
}finally{await b.close();if(enc&&!enc.killed)enc.kill()}
})().catch(e=>{console.error(e);process.exitCode=1})
