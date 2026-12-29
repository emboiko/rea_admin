// fake Stripe API (9999) + fake SMTP (2525)
const http=require('http'),net=require('net');let refunds={},disputes={},sessions=[],mails=[];
http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',()=>{const u=new URL(q.url,'http://x');const J=o=>{r.setHeader('content-type','application/json');r.end(JSON.stringify(o))};
if(u.pathname==='/_set'){const j=JSON.parse(b);refunds=j.refunds||{};disputes=j.disputes||{};return J({})}
if(u.pathname==='/_sessions')return J(sessions); if(u.pathname==='/_mails')return J(mails);
const pi=u.searchParams.get('payment_intent');const list=d=>J({object:'list',data:d,has_more:false,url:u.pathname});
if(u.pathname==='/v1/refunds')return list(refunds[pi]||[]); if(u.pathname==='/v1/disputes')return list(disputes[pi]||[]);
if(u.pathname==='/v1/checkout/sessions'){const p=Object.fromEntries(new URLSearchParams(b));sessions.push(p);return J({id:'cs_f'+sessions.length,object:'checkout.session',client_secret:'cs_secret_'+sessions.length})}
r.statusCode=404;J({error:{message:'nope '+u.pathname}})})}).listen(9999);
net.createServer(s=>{let data=false,buf='';s.write('220 x\r\n');s.on('error',()=>{});s.on('data',d=>{buf+=d;let i;while(true){if(data){i=buf.indexOf('\r\n.\r\n');if(i<0)return;mails.push(buf.slice(0,i));buf=buf.slice(i+5);data=false;s.write('250 ok\r\n');continue}i=buf.indexOf('\r\n');if(i<0)return;const l=buf.slice(0,i);buf=buf.slice(i+2);if(/^DATA/i.test(l)){data=true;s.write('354 go\r\n')}else if(/^QUIT/i.test(l)){s.write('221 bye\r\n');s.end()}else s.write('250 ok\r\n')}})}).listen(2525);
