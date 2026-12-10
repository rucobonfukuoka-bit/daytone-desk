// 天気の地域設定と表示。地域は「外観」画面でいつでも変更でき、この端末に保存されます。
import {day} from "./model.mjs";

// 最初に表示する地域（office＝府県予報区、area＝その中の地域）
const DEFAULT = {office:"400000", area:"400040", name:"筑後地方"};
const KEY = "desk-weather";
const BASE = "https://www.jma.go.jp/bosai/";
// 十勝と奄美は、予報データが隣の府県予報区のファイルに含まれます。
const FILE = {"014030":"014100", "460040":"460100"};
// 地域一覧を取得できないときの予備
const FALLBACK = {
  offices:{"400000":{name:"福岡県", children:["400010","400020","400030","400040"]}},
  class10s:{"400010":{name:"福岡地方"},"400020":{name:"北九州地方"},"400030":{name:"筑豊地方"},"400040":{name:"筑後地方"}}
};
const $ = id => document.getElementById(id);

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (/^\d{6}$/.test(v.office) && /^\d{6}$/.test(v.area) && typeof v.name === "string") return v;
  } catch {}
  return {...DEFAULT};
}
let place = load(), seq = 0, fetchedAt = 0, areas = null;

const short = text => text.startsWith("晴") ? "晴れ" : text.startsWith("くも") ? "くもり" : text.startsWith("雨") ? "雨" : text.startsWith("雪") ? "雪" : text.slice(0,5);

async function update() {
  const mine = ++seq, now = place, link = $("weather"), detail = $("weatherDetail");
  const page = BASE + "forecast/#area_type=offices&area_code=" + now.office;
  link.href = page; $("weatherSource").href = page;
  if (link.dataset.area !== now.area) {
    link.dataset.area = now.area;
    link.textContent = now.name + "の天気";
    link.title = "気象庁で予報を確認";
    detail.textContent = "予報を取得中…";
  }
  try {
    const res = await fetch(BASE + "forecast/data/forecast/" + (FILE[now.office] || now.office) + ".json", {signal:AbortSignal.timeout(10000), cache:"no-store"});
    if (!res.ok) throw Error();
    const series = (await res.json())[0].timeSeries[0];
    if (mine !== seq) return;
    const area = series.areas.find(a => a.area.code === now.area);
    const index = series.timeDefines.findIndex(v => day(Date.parse(v)) === day());
    const text = area?.weathers?.[index]?.replace(/\s+/g, " ");
    if (!text) throw Error();
    link.textContent = now.name + "　" + short(text);
    link.title = "気象庁予報 · " + text;
    const next = area.weathers[index + 1]?.replace(/\s+/g, " ");
    detail.textContent = "今日：" + text + (next ? "／明日：" + next : "");
    fetchedAt = Date.now();
  } catch {
    if (mine !== seq) return;
    link.textContent = now.name + "の天気 ↗";
    link.title = "気象庁で予報を確認";
    detail.textContent = "予報を取得できませんでした。下のリンクから気象庁で確認してください。";
  }
}

function options(select, codes, source, selected) {
  select.replaceChildren(...codes.map(code => new Option(source[code]?.name || code, code, false, code === selected)));
}
function fillSelects() {
  if (!areas) return;
  const codes = Object.keys(areas.offices).sort();
  options($("weatherOffice"), codes, areas.offices, place.office);
  const office = areas.offices[place.office] || areas.offices[codes[0]];
  options($("weatherArea"), office.children, areas.class10s, place.area);
}
async function loadAreas() {
  if (areas && areas !== FALLBACK) return fillSelects();
  try {
    const res = await fetch(BASE + "common/const/area.json", {signal:AbortSignal.timeout(10000)});
    if (!res.ok) throw Error();
    areas = await res.json();
  } catch { areas = FALLBACK; }
  fillSelects();
}
function choose(office, area) {
  place = {office, area, name:areas.class10s[area]?.name || areas.offices[office].name};
  try { localStorage.setItem(KEY, JSON.stringify(place)); } catch {}
  fillSelects(); update();
}
$("weatherOffice").onchange = e => choose(e.target.value, areas.offices[e.target.value].children[0]);
$("weatherArea").onchange = e => choose($("weatherOffice").value, e.target.value);
$("appearance").addEventListener("click", loadAreas);

update();
setInterval(() => { if (!document.hidden && Date.now() - fetchedAt > 3600000) update(); }, 300000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && Date.now() - fetchedAt > 3600000) update(); });
