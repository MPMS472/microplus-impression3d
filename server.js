require("dotenv").config();
const express = require("express");
const fs = require("fs");
const path = require("path");
const Stripe = require("stripe");
const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const readProducts = () => JSON.parse(fs.readFileSync(path.join(ROOT,"products.json"),"utf8"));
app.use(express.json());
app.use(express.static(path.join(ROOT,"public")));
app.get("/api/products",(req,res)=>res.json(readProducts()));

function validateItems(items){
  if(!Array.isArray(items) || !items.length) throw new Error("Panier vide.");
  const products=readProducts(), lines=[];
  for(const item of items){
    const p=products.find(x=>x.id===item.id), qty=Math.max(1,Math.min(20,Number(item.quantity)||1));
    if(!p) throw new Error("Produit introuvable.");
    lines.push({product:p,quantity:qty});
  }
  return lines;
}
app.post("/api/checkout/stripe",async(req,res)=>{
  try{
    if(!process.env.STRIPE_SECRET_KEY) return res.status(503).json({error:"Le paiement par carte n'est pas encore configuré."});
    const stripe=Stripe(process.env.STRIPE_SECRET_KEY), lines=validateItems(req.body.items);
    const session=await stripe.checkout.sessions.create({
      mode:"payment", currency:(process.env.CURRENCY||"cad").toLowerCase(),
      line_items:lines.map(({product,quantity})=>({quantity,price_data:{currency:(process.env.CURRENCY||"cad").toLowerCase(),unit_amount:product.price,product_data:{name:product.name,description:product.description}}})),
      success_url:(process.env.BASE_URL||"http://localhost:3000")+"/?payment=success",
      cancel_url:(process.env.BASE_URL||"http://localhost:3000")+"/?payment=cancelled"
    });
    res.json({url:session.url});
  }catch(e){res.status(400).json({error:e.message||"Erreur de paiement."});}
});
async function paypalToken(){
  const host=process.env.PAYPAL_MODE==="live"?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";
  const auth=Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString("base64");
  const r=await fetch(host+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+auth,"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials"});
  const d=await r.json(); if(!r.ok) throw new Error(d.error_description||"Authentification PayPal impossible."); return {token:d.access_token,host};
}
app.post("/api/checkout/paypal",async(req,res)=>{
  try{
    if(!process.env.PAYPAL_CLIENT_ID||!process.env.PAYPAL_CLIENT_SECRET) return res.status(503).json({error:"PayPal n'est pas encore configuré."});
    const lines=validateItems(req.body.items), total=lines.reduce((s,x)=>s+x.product.price*x.quantity,0);
    const {token,host}=await paypalToken();
    const r=await fetch(host+"/v2/checkout/orders",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({intent:"CAPTURE",purchase_units:[{amount:{currency_code:"CAD",value:(total/100).toFixed(2)}}],application_context:{return_url:(process.env.BASE_URL||"http://localhost:3000")+"/?paypal=return",cancel_url:(process.env.BASE_URL||"http://localhost:3000")+"/?paypal=cancel"}})});
    const d=await r.json(); if(!r.ok) throw new Error(d.message||"Création de commande PayPal impossible.");
    res.json({url:d.links.find(x=>x.rel==="approve")?.href});
  }catch(e){res.status(400).json({error:e.message||"Erreur PayPal."});}
});
app.get("/api/paypal/capture",async(req,res)=>{
  try{
    const {token,host}=await paypalToken();
    const r=await fetch(host+`/v2/checkout/orders/${encodeURIComponent(req.query.token)}/capture`,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"}});
    const d=await r.json(); if(!r.ok) throw new Error(d.message||"Capture PayPal impossible.");
    res.json({status:d.status});
  }catch(e){res.status(400).json({error:e.message});}
});
app.listen(PORT,()=>console.log(`Micro+ Impression 3D : http://localhost:${PORT}`));
