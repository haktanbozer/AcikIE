import { IE_MODES, getSites, removeSite, saveSite } from "./sites.js";

async function render() {
  const sites = Object.entries(await getSites()).sort(([a], [b]) => a.localeCompare(b));
  document.getElementById("empty").hidden = sites.length > 0;
  document.getElementById("sites").replaceChildren(...sites.map(([host, settings]) => {
    const row = document.createElement("tr");
    const select = document.createElement("select");
    select.setAttribute("aria-label", `${host} için IE sürümü`);
    for (const mode of IE_MODES) select.add(new Option(`IE ${mode}`, String(mode)));
    select.value = String(settings.ieMode);
    select.onchange = () => saveSite(host, { ieMode: Number(select.value) });
    const remove = document.createElement("button");
    remove.textContent = "Kaldır";
    remove.onclick = () => removeSite(host);
    for (const content of [host, select, remove]) {
      const cell = document.createElement("td");
      cell.append(content);
      row.append(cell);
    }
    return row;
  }));
}

chrome.storage.onChanged.addListener(render);
render();
