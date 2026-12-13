"""Manual Chrome DevTools smoke check for the local SuaraBumi map.

Requires websocket-client and Chrome started with --remote-debugging-port=9224.
Runs only against localhost; does not call MAGMA directly.
"""

import base64
import json
import tempfile
import time
import urllib.request
from pathlib import Path

import websocket


pages = json.load(urllib.request.urlopen("http://127.0.0.1:9224/json", timeout=5))
page = next(item for item in pages if item.get("type") == "page" and "localhost:3000" in item.get("url", ""))
ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=15, suppress_origin=True)
next_id = 0


def call(method, params=None):
    global next_id
    next_id += 1
    ws.send(json.dumps({"id": next_id, "method": method, "params": params or {}}))
    while True:
        response = json.loads(ws.recv())
        if response.get("id") == next_id:
            return response


def js(expression):
    for _ in range(4):
        response = call("Runtime.evaluate", {"expression": expression, "returnByValue": True, "awaitPromise": True})
        if "result" not in response:
            time.sleep(0.5)
            continue
        if response["result"].get("exceptionDetails"):
            raise RuntimeError(response["result"]["exceptionDetails"])
        return response["result"]["result"].get("value")
    raise RuntimeError(response)


def wait_for(expression, timeout=30):
    deadline = time.time() + timeout
    while time.time() < deadline:
        value = js(expression)
        if value:
            return value
        time.sleep(0.5)
    raise TimeoutError(expression)


def screenshot(name):
    response = call("Page.captureScreenshot", {"format": "png", "captureBeyondViewport": False})
    path = Path(tempfile.gettempdir()) / name
    path.write_bytes(base64.b64decode(response["result"]["data"]))
    print("screenshot", path)


try:
    call("Page.reload", {"ignoreCache": True})
    time.sleep(3)
    count = wait_for('document.querySelectorAll("[data-marker-kind=official-volcano]").length', 30)
    js('window.__impactErrors=[];window.addEventListener("error",e=>window.__impactErrors.push(e.message));window.addEventListener("unhandledrejection",e=>window.__impactErrors.push(String(e.reason)))')
    print("volcano_markers", count)
    labels = js('Array.from(document.querySelectorAll("[data-marker-kind=official-volcano]")).slice(0,8).map(x=>x.getAttribute("aria-label")||x.textContent)')
    print("marker_samples", labels)
    selected = js('(()=>{const x=Array.from(document.querySelectorAll("[data-marker-kind=official-volcano]")).find(x=>(x.getAttribute("aria-label")||x.textContent||"").includes("Semeru")); if(x){x.click();return true} return false})()')
    print("clicked_semeru", selected)
    wait_for('document.body.innerText.includes("Riwayat gunung terpilih")', 15)
    print("volcano_sidebar", True)
    set_date = '''(selector,value)=>{const el=document.querySelector(selector);const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set;setter.call(el,value);el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return el.value}'''
    print("end_date", js(f'({set_date})("[aria-label=\\"Tanggal akhir riwayat gunung\\"]","2026-07-14")'))
    print("start_date", js(f'({set_date})("[aria-label=\\"Tanggal mulai riwayat gunung\\"]","2026-07-14")'))
    try:
        eruption_button = wait_for('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Lihat pergerakan abu di peta"))?.textContent || null', 20)
    except TimeoutError:
        print("history_status", js('document.body.innerText.slice(-1600)'))
        print("ven_direct", js('fetch("http://127.0.0.1:8000/api/magma/eruptions/filter?code=SMR&start_date=2026-07-14&end_date=2026-07-14&page=1").then(r=>({status:r.status,ok:r.ok})).catch(e=>({error:String(e)}))'))
        print("origin", js('location.origin'))
        print("volcano_direct", js('fetch("http://127.0.0.1:8000/api/magma/volcanoes").then(r=>({status:r.status,ok:r.ok})).catch(e=>({error:String(e)}))'))
        raise
    print("eruption_button", eruption_button)
    js('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Lihat pergerakan abu di peta")).click()')
    print("eruption_impact_banner", wait_for('Array.from(document.querySelectorAll("[role=status]")).some(x=>x.innerText.includes("Pergerakan abu") && x.innerText.includes("Kejadian historis"))', 15))
    time.sleep(5)
    print("eruption_trajectory_visible", js('document.body.innerText.includes("Estimasi lintasan parcel angin 4 jam")'))
    print("eruption_fallback_visible", js('document.body.innerText.includes("Panah menunjukkan arah abu teramati")'))
    screenshot("suarabumi_eruption_browser.png")
    quake = js('(()=>{const x=document.querySelector("[data-marker-kind=bmkg-quake]") || document.querySelector("[data-marker-kind=official-quake]"); if(x){x.click();return true} return false})()')
    print("clicked_quake", quake)
    if quake:
        wait_for('document.body.innerText.includes("Riwayat gempa sekitar titik")', 15)
        print("quake_sidebar", True)
        js('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Lihat guncangan di peta")).click()')
        print("quake_impact_banner", wait_for('document.body.innerText.includes("Titik episentrum kejadian") || document.body.innerText.includes("Kontur MMI") || document.body.innerText.includes("Legenda MMI")', 15))
        screenshot("suarabumi_quake_browser.png")
    js('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.trim()==="Info Terkini")?.click()')
    wait_for('document.body.innerText.includes("Gempa dirasakan")', 15)
    felt_clicked = js('(()=>{const x=Array.from(document.querySelectorAll("article")).find(x=>x.innerText.includes("Bener Meriah") && x.querySelector("button"));if(x){x.querySelector("button").click();return true}return false})()')
    print("clicked_bmkg_felt", felt_clicked)
    if felt_clicked:
        wait_for('document.body.innerText.includes("Riwayat gempa sekitar titik")', 15)
        js('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Lihat guncangan di peta")).click()')
        print("bmkg_mmi_visible", wait_for('document.body.innerText.includes("Legenda MMI")', 15))
        screenshot("suarabumi_bmkg_mmi_browser.png")
    print("clicked_tangkuban", js('(()=>{const x=Array.from(document.querySelectorAll("[data-marker-kind=official-volcano]")).find(x=>(x.getAttribute("aria-label")||"").includes("Tangkuban Parahu"));if(x){x.click();return true}return false})()'))
    wait_for('Boolean(document.querySelector("[aria-label=\\"Tanggal mulai riwayat gunung\\"]"))', 15)
    for target_year in (2025, 2024, 2023, 2022):
        wait_for('(()=>{const b=Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Tahun sebelumnya"));return b&&!b.disabled})()', 15)
        js('Array.from(document.querySelectorAll("button")).find(x=>x.textContent.includes("Tahun sebelumnya")).click()')
        wait_for(f'document.querySelector("[aria-label=\\"Tanggal mulai riwayat gunung\\"]")?.value==="{target_year}-01-01"', 15)
    js('Array.from(document.querySelectorAll("label")).find(x=>x.textContent.includes("Hanya kejadian dengan produk ShakeMap")).querySelector("input").click()')
    cianjur = wait_for('Array.from(document.querySelectorAll("article")).find(x=>x.innerText.includes("11 km NE of Sukabumi") && x.querySelector("button"))?.innerText || null', 25)
    print("cianjur_row", cianjur[:100])
    js('Array.from(document.querySelectorAll("article")).find(x=>x.innerText.includes("11 km NE of Sukabumi")).querySelector("button").click()')
    print("usgs_contours_visible", wait_for('document.body.innerText.includes("Kontur MMI USGS ShakeMap")', 15))
    print("presenter_selected_event", wait_for('document.body.innerText.includes("Gempa M5.6")', 15))
    time.sleep(4)
    print("browser_errors", js('window.__impactErrors'))
    screenshot("suarabumi_usgs_contours_browser.png")
finally:
    ws.close()
