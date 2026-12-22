import { BITS, IE_MODES, byName, getSites, homeUrl, parseUserUrl, removeSite, saveSite } from "./sites.js";

const $ = (id) => document.getElementById(id);

function choice(values, current, label, text, save) {
  const select = document.createElement("select");
  select.setAttribute("aria-label", label);
  for (const value of values) select.add(new Option(text(value), String(value)));
  select.value = String(current);
  select.onchange = () => save(Number(select.value));
  return select;
}

async function render() {
  // Kullanıcı isim yazarken başka bir sekmedeki değişiklik kutuyu sıfırlamasın.
  if (document.activeElement?.dataset.editing) return;
  const sites = Object.entries(await getSites()).sort(byName);
  $("empty").hidden = sites.length > 0;
  $("sites").replaceChildren(...sites.map(([host, site]) => {
    const row = document.createElement("tr");
    const title = site.name || host;

    const name = document.createElement("input");
    name.value = site.name;
    name.placeholder = "İsim verin";
    name.maxLength = 60;
    name.dataset.editing = "1";
    name.setAttribute("aria-label", `${host} için isim`);
    name.onchange = () => saveSite(host, { name: name.value.trim() });
    name.onblur = () => setTimeout(render);

    const address = document.createElement("span");
    address.textContent = site.home.replace(/^http:\/\//, "").replace(/\/$/, "") + (site.content ? " (yalnızca sayfa içeriği)" : "");

    const auto = document.createElement("input");
    auto.type = "checkbox";
    auto.checked = site.auto;
    auto.setAttribute("aria-label", `${title} otomatik açılsın`);
    auto.onchange = () => saveSite(host, { auto: auto.checked });

    const remove = document.createElement("button");
    remove.textContent = "Kaldır";
    remove.onclick = () => removeSite(host);

    for (const content of [name, address, auto,
      choice(IE_MODES, site.ieMode, `${title} için IE sürümü`, (v) => `IE ${v}`, (ieMode) => saveSite(host, { ieMode })),
      choice(BITS, site.bits, `${title} için bit`, (v) => `${v} bit`, (bits) => saveSite(host, { bits })), remove]) {
      const cell = document.createElement("td");
      cell.append(content);
      row.append(cell);
    }
    return row;
  }));
}

$("add").onsubmit = async (event) => {
  event.preventDefault();
  const url = parseUserUrl($("add-address").value);
  $("add-error").textContent = url ? "" : "Geçerli bir adres yazın.";
  if (!url) return;
  await saveSite(new URL(url).hostname, { name: $("add-name").value.trim(), home: homeUrl(url), content: false, auto: true });
  $("add").reset();
};

chrome.storage.onChanged.addListener(render);
render();
