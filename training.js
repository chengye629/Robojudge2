import { t, languagePicker, bindLanguagePicker, localeURL } from "./i18n.js?v=4";

const page=document.querySelector("#training-placeholder");
page.innerHTML=`<header class="topbar"><div class="header-inner"><div class="brand">Robojudge2</div><div class="account">${languagePicker()}</div></div></header>
<main class="shell"><div class="page-heading"><h1>${t("培训材料")}</h1></div>
<section class="panel pad stack material-placeholder"><p>${t("培训材料待补。")}</p>
<div><a class="btn" href="${localeURL("./")}">${t("返回工作台")}</a></div></section></main>`;
bindLanguagePicker(page);
