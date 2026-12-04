(function(){var h=document.documentElement,p=h.getAttribute("data-pref")||"system",s=null;try{s=localStorage.getItem("erz_theme")}catch(e){}
var m=s||p;function ap(){var d=m==="dark"||(m==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);h.setAttribute("data-theme",d?"dark":"light")}
ap();matchMedia("(prefers-color-scheme: dark)").addEventListener&&matchMedia("(prefers-color-scheme: dark)").addEventListener("change",ap);
window.erzTheme=function(){var cur=h.getAttribute("data-theme")==="dark"?"light":"dark";try{localStorage.setItem("erz_theme",cur)}catch(e){}m=cur;ap()}})();
