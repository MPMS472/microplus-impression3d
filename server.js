
require("dotenv").config();
const express=require("express"), fs=require("fs"), path=require("path"), crypto=require("crypto"), multer=require("multer"), Stripe=require("stripe");
const app=express(), PORT=process.env.PORT||3000, ROOT=__dirname;
const DATA=path.join(ROOT,"data"), UP=path.join(ROOT,"uploads");
fs.mkdirSync(DATA,{recursive:true}); fs.mkdirSync(UP,{recursive:true});
const dbFile=path.join(DATA,"store.json");
if(!fs.existsSync(dbFile)) fs.writeFileSync(dbFile,JSON.stringify({products:[],orders:[],customers:[]},null,2));
const read=()=>JSON.parse(fs.readFileSync(dbFile,"utf8"));
const write=d=>{const t=dbFile+".tmp";fs.writeFileSync(t,JSON.stringify(d,null,2));fs.renameSync(t,dbFile);};
const money=n=>Math.max(0,Math.round(Number(n)*100));
const currency=(process.env.CURRENCY||"CAD").toUpperCase();
const base=()=>process.env.BASE_URL||"http://localhost:"+PORT;
function admin(req,res,next){
 const token=req.cookies?.mp_admin, secret=process.env.ADMIN_SESSION_SECRET||"";
 if(!token||!secret||!process.env.ADMIN_PASSWORD){return res.status(401).json({error:"Connexion administrateur requise."});}
 const [ts,sig]=token.split("."), expected=crypto.createHmac("sha256",secret).update(ts||"").digest("hex");
 if(!ts||!sig||Date.now()-Number(ts)>8*60*60*1000||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected))) return res.status(401).json({error:"Session expirée."});
 next();
}
const storage=multer.diskStorage({destination:UP,filename:(req,file,cb)=>cb(null,Date.now()+"-"+crypto.randomBytes(5).toString("hex")+path.extname(file.originalname).toLowerCase())});
const upload=multer({storage,limits:{fileSize:5*1024*1024},fileFilter:(req,file,cb)=>cb(null,/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))});
app.use("/webhooks/stripe",express.raw({type:"application/json"}));
app.use(express.json({limit:"1mb"})); app.use(require("cookie-parser")()); app.use("/uploads",express.static(UP)); app.use(express.static(path.join(ROOT,"public")));
app.get("/api/config",(req,res)=>res.json({currency,paypalEnabled:!!(process.env.PAYPAL_CLIENT_ID&&process.env.PAYPAL_CLIENT_SECRET),stripeEnabled:!!process.env.STRIPE_SECRET_KEY,interacEmail:process.env.INTERAC_EMAIL||"",storeName:"Micro+ Impression 3D"}));
app.get("/api/products",(req,res)=>res.json(read().products.filter(p=>p.active!==false)));
app.post("/api/admin/login",(req,res)=>{
 const pass=String(req.body.password||""); if(!process.env.ADMIN_PASSWORD) return res.status(503).json({error:"Configure ADMIN_PASSWORD dans Render."});
 const a=Buffer.from(pass),b=Buffer.from(process.env.ADMIN_PASSWORD);
 if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"Mot de passe incorrect."});
 const ts=String(Date.now()),sig=crypto.createHmac("sha256",process.env.ADMIN_SESSION_SECRET||"").update(ts).digest("hex");
 res.cookie("mp_admin",ts+"."+sig,{httpOnly:true,sameSite:"strict",secure:process.env.NODE_ENV==="production",maxAge:8*60*60*1000});res.json({ok:true});
});
app.post("/api/admin/logout",admin,(req,res)=>{res.clearCookie("mp_admin");res.json({ok:true});});
app.get("/api/admin/me",admin,(req,res)=>res.json({ok:true}));
app.get("/api/admin/data",admin,(req,res)=>{const d=read();res.json({products:d.products,orders:d.orders,customers:d.customers});});
app.post("/api/admin/products",admin,(req,res)=>{const d=read(),p={id:crypto.randomUUID(),name:String(req.body.name||"").trim(),description:String(req.body.description||""),price:money(req.body.price)/100,stock:Math.max(0,Number(req.body.stock)||0),category:String(req.body.category||"Impression 3D"),image:String(req.body.image||""),active:true,createdAt:new Date().toISOString()};if(!p.name||!p.price)return res.status(400).json({error:"Nom et prix obligatoires."});d.products.push(p);write(d);res.json(p);});
app.put("/api/admin/products/:id",admin,(req,res)=>{const d=read(),p=d.products.find(x=>x.id===req.params.id);if(!p)return res.status(404).json({error:"Produit introuvable."});Object.assign(p,{name:String(req.body.name||p.name),description:String(req.body.description??p.description),price:money(req.body.price??p.price)/100,stock:Math.max(0,Number(req.body.stock??p.stock)||0),category:String(req.body.category||p.category),image:String(req.body.image??p.image),active:req.body.active!==false});write(d);res.json(p);});
app.delete("/api/admin/products/:id",admin,(req,res)=>{const d=read();d.products=d.products.filter(x=>x.id!==req.params.id);write(d);res.json({ok:true});});
app.post("/api/admin/upload",admin,upload.single("image"),(req,res)=>{if(!req.file)return res.status(400).json({error:"Image invalide (JPG, PNG, WEBP ou GIF, max. 5 Mo)."});res.json({url:"/uploads/"+req.file.filename});});
app.patch("/api/admin/orders/:id",admin,(req,res)=>{const d=read(),o=d.orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:"Commande introuvable."});o.status=String(req.body.status||o.status);write(d);res.json(o);});
function buildOrder(body,method,status="En attente"){
 const d=read(),items=Array.isArray(body.items)?body.items:[];if(!items.length)throw Error("Le panier est vide.");
 const lines=items.map(i=>{const p=d.products.find(x=>x.id===i.id&&x.active!==false);if(!p)throw Error("Produit introuvable.");const q=Math.max(1,Math.min(50,Math.floor(Number(i.quantity)||1)));if(p.stock<q)throw Error("Stock insuffisant pour "+p.name);return {id:p.id,name:p.name,price:p.price,quantity:q};});
 const total=lines.reduce((s,x)=>s+x.price*x.quantity,0);
 const customer={name:String(body.name||"").trim(),email:String(body.email||"").trim(),phone:String(body.phone||""),address:String(body.address||""),city:String(body.city||""),postal:String(body.postal||"")};
 if(!customer.name||!customer.email||!customer.email.includes("@"))throw Error("Nom et courriel valides obligatoires.");
 const order={id:"MP-"+Date.now().toString(36).toUpperCase()+"-"+crypto.randomBytes(2).toString("hex").toUpperCase(),items:lines,total:Number(total.toFixed(2)),currency,method,status,customer,createdAt:new Date().toISOString()};
 d.orders.unshift(order);let c=d.customers.find(x=>x.email.toLowerCase()===customer.email.toLowerCase());if(!c){c={...customer,orders:0,totalSpent:0,createdAt:order.createdAt};d.customers.push(c);}c.name=customer.name;c.phone=customer.phone;c.address=customer.address;c.city=customer.city;c.postal=customer.postal;c.orders++;c.totalSpent=Number((c.totalSpent+(status==="Payée"?total:0)).toFixed(2));write(d);return order;
}
app.post("/api/checkout/interac",(req,res)=>{try{const o=buildOrder(req.body,"Virement Interac");res.json({order:o,interacEmail:process.env.INTERAC_EMAIL||"",message:"Commande enregistrée. Effectuez le virement Interac en indiquant le numéro de commande."});}catch(e){res.status(400).json({error:e.message});}});
app.post("/api/checkout/stripe",async(req,res)=>{try{if(!process.env.STRIPE_SECRET_KEY)return res.status(503).json({error:"Paiement par carte non configuré."});const order=buildOrder(req.body,"Carte bancaire");const stripe=Stripe(process.env.STRIPE_SECRET_KEY);const session=await stripe.checkout.sessions.create({mode:"payment",currency:currency.toLowerCase(),line_items:order.items.map(x=>({quantity:x.quantity,price_data:{currency:currency.toLowerCase(),unit_amount:money(x.price),product_data:{name:x.name}}})),customer_email:order.customer.email,metadata:{orderId:order.id},success_url:base()+"/merci.html?order="+order.id,cancel_url:base()+"/?cancel=1"});res.json({url:session.url});}catch(e){res.status(400).json({error:e.message});}});
app.post("/webhooks/stripe",async(req,res)=>{try{const stripe=Stripe(process.env.STRIPE_SECRET_KEY);const event=stripe.webhooks.constructEvent(req.body,req.headers["stripe-signature"],process.env.STRIPE_WEBHOOK_SECRET);if(event.type==="checkout.session.completed"){const id=event.data.object.metadata.orderId,d=read(),o=d.orders.find(x=>x.id===id);if(o&&o.status!=="Payée"){o.status="Payée";o.paymentReference=event.data.object.id;const c=d.customers.find(x=>x.email.toLowerCase()===o.customer.email.toLowerCase());if(c)c.totalSpent=Number((c.totalSpent+o.total).toFixed(2));write(d);}}res.json({received:true});}catch(e){res.status(400).send("Webhook invalide: "+e.message);}});
async function paypalAuth(){const host=process.env.PAYPAL_MODE==="live"?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";const auth=Buffer.from(process.env.PAYPAL_CLIENT_ID+":"+process.env.PAYPAL_CLIENT_SECRET).toString("base64");const r=await fetch(host+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials"});const j=await r.json();if(!r.ok)throw Error(j.error_description||"Connexion PayPal impossible.");return {host,token:j.access_token};}
app.post("/api/checkout/paypal",async(req,res)=>{try{if(!process.env.PAYPAL_CLIENT_ID||!process.env.PAYPAL_CLIENT_SECRET)return res.status(503).json({error:"PayPal non configuré."});const order=buildOrder(req.body,"PayPal");const {host,token}=await paypalAuth();const r=await fetch(host+"/v2/checkout/orders",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({intent:"CAPTURE",purchase_units:[{reference_id:order.id,amount:{currency_code:currency,value:order.total.toFixed(2)}}],application_context:{return_url:base()+"/paypal-retour.html?order="+order.id,cancel_url:base()+"/?cancel=1"}})});const j=await r.json();if(!r.ok)throw Error(j.message||"Création PayPal impossible.");res.json({url:j.links.find(x=>x.rel==="approve")?.href,orderId:order.id});}catch(e){res.status(400).json({error:e.message});}});
app.post("/api/paypal/capture",async(req,res)=>{try{const orderId=String(req.body.orderId||""),paypalId=String(req.body.token||"");if(!orderId||!paypalId)throw Error("Référence de paiement manquante.");const {host,token}=await paypalAuth();const r=await fetch(host+"/v2/checkout/orders/"+encodeURIComponent(paypalId)+"/capture",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}});const j=await r.json();if(!r.ok)throw Error(j.message||"Capture PayPal impossible.");const d=read(),o=d.orders.find(x=>x.id===orderId);if(!o)throw Error("Commande introuvable.");if(j.status==="COMPLETED"&&o.status!=="Payée"){o.status="Payée";o.paymentReference=paypalId;const c=d.customers.find(x=>x.email.toLowerCase()===o.customer.email.toLowerCase());if(c)c.totalSpent=Number((c.totalSpent+o.total).toFixed(2));write(d);}res.json({status:j.status,orderId});}catch(e){res.status(400).json({error:e.message});}});
app.get("/api/order/:id",(req,res)=>{const o=read().orders.find(x=>x.id===req.params.id);if(!o)return res.status(404).json({error:"Commande introuvable."});res.json({id:o.id,status:o.status,total:o.total,currency:o.currency,method:o.method});});
app.listen(PORT,()=>console.log("Micro+ Impression 3D démarré sur "+PORT));
