function draw(a,z,k){
 const n=z-a+1
 if(![a,z,k,n].every(Number.isSafeInteger)||n>2**32)throw RangeError('Daha küçük bir tam sayı aralığı girin.')
 if(n<1)throw RangeError('Son sayı ilk sayıdan küçük olamaz.')
 if(k<1||k>n)throw RangeError('Kişi sayısı 1 ile '+n+' arasında olmalı.')
 if(k>100000)throw RangeError('En fazla 100.000 kişi seçilebilir.')
 const pool=new Map(),result=[],buf=new Uint32Array(1)
 for(let m=n;m>n-k;m--){
  const limit=2**32-2**32%m
  do{crypto.getRandomValues(buf)}while(buf[0]>=limit)
  const j=buf[0]%m
  result.push(a+(pool.get(j)??j))
  pool.set(j,pool.get(m-1)??m-1)
 }
 return result
}
const historyKey='sergi-kura.history.v1'
async function localRequest(path,options={}){
 const rows=JSON.parse(localStorage.getItem(historyKey)||'[]')
 const url=new URL(path,location.href)
 if(url.pathname==='/results.pdf')return new Response(await report(rows))
 const before=Number(url.searchParams.get('before'))
 if(!options.method)return Response.json(rows.filter(row=>!before||row._id<before).slice(0,10))
 const data=JSON.parse(options.body)
 let result
 if(options.method==='POST'){
  const winners=draw(...data.range)
  const [min,max,count]=data.range
  result={_id:(rows[0]?._id||0)+1,createdAt:new Date().toISOString(),name:data.name,min,max,count,winners}
  rows.unshift(result)
 }else{
  const index=rows.findIndex(row=>row._id===data.id)
  if(index<0)throw Error('Kura bulunamadı.')
  if(options.method==='DELETE'&&rows[index].createdAt===data.createdAt){
   rows.splice(index,1);result={deleted:true}
  }else if(options.method==='PATCH'&&data.name.trim()&&data.name.length<=80){
   rows[index].name=data.name.trim();result=rows[index]
  }else throw Error('Kayıt değişti. Geçmişi yenileyin.')
 }
 try{localStorage.setItem(historyKey,JSON.stringify(rows))}
 catch{throw Error('Tarayıcıda yer kalmadı. Geçmişi PDF olarak indirin.')}
 return Response.json(result)
}
async function report(rows){
 const font=await fetch('./NotoSans.ttf')
 if(!font.ok)throw Error('Yazı tipi yüklenemedi.')
 const bytes=new Uint8Array(await font.arrayBuffer())
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 const pdf=new window.jspdf.jsPDF({unit:'pt',format:'a4',compress:true})
 pdf.addFileToVFS('NotoSans.ttf',btoa(raw))
 pdf.addFont('NotoSans.ttf','Noto','normal')
 pdf.setFont('Noto')
 let y=0
 function page(){
  if(y)pdf.addPage()
  pdf.setFillColor('#152448').rect(0,0,596,84,'F')
  pdf.setTextColor('#ffda90').setFontSize(12).text('KURA SAHNESİ',40,28)
  pdf.setTextColor('#ffffff').setFontSize(22).text('Kura sonuçları',40,61)
  pdf.setFontSize(11).text(rows.length+' kura',550,57,{align:'right'})
  pdf.setTextColor('#51627b').text('Sayfa '+pdf.getNumberOfPages(),550,816,{align:'right'})
  y=116
 }
 page()
 if(!rows.length)pdf.text('Henüz kura çekilmedi.',40,y)
 for(const row of rows){
  function heading(extra){
   pdf.setTextColor('#152448').setFontSize(15)
   for(const line of pdf.splitTextToSize((row.name||'Adsız kura')+extra,510)){pdf.text(line,40,y);y+=20}
   pdf.setTextColor('#51627b').setFontSize(10).text(new Date(row.createdAt).toLocaleString('tr-TR')+'   |   Aralık '+row.min+' – '+row.max+'   |   '+row.count+' kişi',40,y)
   y+=21
   pdf.setTextColor('#86500a').text('Kazananlar',40,y)
   y+=18
   pdf.setTextColor('#152448').setFontSize(12)
  }
  if(y>666)page()
  heading('')
  for(const line of pdf.splitTextToSize(row.winners.join(', '),510)){
   if(y>780){page();heading(' (devam)')}
   pdf.text(line,40,y);y+=18
  }
  pdf.setDrawColor('#d6deeb').line(40,y,550,y);y+=28
 }
 return pdf.output('blob')
}
