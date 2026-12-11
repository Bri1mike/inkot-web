/**
 * The "Send to KOTARE" browser button. It runs on the supplier's product page (in the
 * team member's own browser, so captchas and logins aren't a problem), collects the
 * page's product data and posts it to /api/import/capture in a new tab. The data is
 * also copied to the clipboard as a fallback for sites that block form posts.
 */
export function bookmarkletSource(siteUrl: string, token: string): string {
  const code = `(function(){
var S=${JSON.stringify(siteUrl)},T=${JSON.stringify(token)};
function safe(o){var seen=new WeakSet();try{return JSON.parse(JSON.stringify(o,function(k,v){if(typeof v==="function")return undefined;if(v&&typeof v==="object"){if(seen.has(v))return undefined;seen.add(v)}if(typeof v==="string"&&v.length>6000)return v.slice(0,6000);return v}))}catch(e){return null}}
var g={};["runParams","_d_c_","__INIT_DATA","__INITIAL_STATE__","__GLOBAL_DATA","iDetailData","iDetailConfig","__PRELOADED_STATE__","__NEXT_DATA__","detailData","__STORE_DATA__","context"].forEach(function(k){try{if(window[k])g[k]=safe(window[k])}catch(e){}});
try{if(window.ShopifyAnalytics&&window.ShopifyAnalytics.meta)g.shopifyMeta=safe(window.ShopifyAnalytics.meta)}catch(e){}
var ld=[];document.querySelectorAll('script[type="application/ld+json"]').forEach(function(s){try{ld.push(JSON.parse(s.textContent))}catch(e){}});
var meta={};document.querySelectorAll("meta[property],meta[name],meta[itemprop]").forEach(function(m){var k=(m.getAttribute("property")||m.getAttribute("name")||m.getAttribute("itemprop")||"").toLowerCase();if(k&&!(k in meta))meta[k]=m.getAttribute("content")||""});
var imgs=[];document.querySelectorAll("img").forEach(function(i){var s=i.currentSrc||i.src||i.getAttribute("data-src")||"";var w=i.naturalWidth||i.width||0;if(s&&w>=250&&imgs.indexOf(s)<0)imgs.push(s)});
var price=[];document.querySelectorAll('[class*="price" i]').forEach(function(e){if(price.length<8){var t=(e.innerText||"").trim();if(t&&t.length<60)price.push(t)}});
var d=document.querySelector('#description,[class*="description" i],[class*="detail-desc" i]');
var h=document.querySelector("h1");
var data={url:location.href,title:document.title,h1:h?h.innerText:"",jsonld:ld,meta:meta,globals:g,images:imgs.slice(0,40),priceText:price,descriptionText:d?(d.innerText||"").slice(0,4000):""};
var json=JSON.stringify(data);if(json.length>3500000){data.globals={};json=JSON.stringify(data)}
try{navigator.clipboard&&navigator.clipboard.writeText(json)}catch(e){}
var blocked=false;document.addEventListener("securitypolicyviolation",function(){blocked=true},{once:true});
var f=document.createElement("form");f.method="POST";f.action=S+"/api/import/capture";f.target="_blank";f.acceptCharset="UTF-8";f.style.display="none";
var a=document.createElement("textarea");a.name="payload";a.value=json;f.appendChild(a);
var b=document.createElement("input");b.type="hidden";b.name="token";b.value=T;f.appendChild(b);
document.body.appendChild(f);try{f.submit()}catch(e){blocked=true}
var n=document.createElement("div");n.style.cssText="position:fixed;z-index:2147483647;top:16px;right:16px;max-width:340px;background:#0B1F2A;color:#fff;padding:14px 18px;border-radius:12px;font:600 14px/1.4 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)";
n.textContent="Sending to KOTARE\\u2026 a new tab will open.";document.body.appendChild(n);
setTimeout(function(){if(blocked){n.innerHTML="";n.appendChild(document.createTextNode("This site blocked the button, so the product data was copied instead. "));var l=document.createElement("a");l.href=S+"/admin/imports?paste=1";l.target="_blank";l.textContent="Open KOTARE Imports and paste it";l.style.cssText="color:#FF6A00;text-decoration:underline";n.appendChild(l)}else{n.textContent="Sent to KOTARE \\u2713 Check the new tab."}},1200);
setTimeout(function(){n.remove()},blocked?20000:6000);
})();`;
  return "javascript:" + encodeURIComponent(code.replace(/\n/g, ""));
}
