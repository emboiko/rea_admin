const https=require('https'),http=require('http');const o=https.request;
https.request=function(a,...r){if(a&&(a.host==='api.stripe.com'||a.hostname==='api.stripe.com')){const {agent,...x}=a;const q=http.request({...x,protocol:'http:',host:'127.0.0.1',hostname:'127.0.0.1',port:9999},...r);q.once('socket',s=>s.once('connect',()=>s.emit('secureConnect')));return q}return o.call(this,a,...r)};
require('module').syncBuiltinESMExports();
