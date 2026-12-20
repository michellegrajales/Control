
  const AREAS = ["Dominical", "Salitral", "Santa Cruz", "Baitún", "Baitún Arriba", "Bonita", "San Andrés", "Otra"];
  const RUBROS = [
    "Arroz", "Maíz", "Frijol", "Café", "Cacao",
    "Plátano", "Banano", "Yuca", "Ñame", "Otoe",
    "Tomate", "Pimentón", "Cebolla", "Papa", "Poroto"
  ];
  const ESTADOS = [
    "En preparación",
    "Sembrado",
    "En crecimiento",
    "Floración / Fructificación",
    "Próximo a cosecha",
    "Cosechado"
  ];

  const DEFAULT_LAT = 8.80;
  const DEFAULT_LON = -82.74;

  let producers = [];
  let pickerMap = null, pickerMarker = null;
  let generalMap = null, generalLayer = null;
  let detailMap = null;
  let activeProducerId = null;

  function loadStorage() {
    try {
      const raw = localStorage.getItem("agro_productores_v3");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) producers = parsed;
      }
    } catch (e) {
      console.error("Error leyendo almacenamiento:", e);
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem("agro_productores_v3", JSON.stringify(producers));
    } catch (e) {
      alert("No se pudo guardar en la memoria del dispositivo.");
    }
    updateKPIs();
    renderProducers();
    renderReports();
  }

  function initSelects() {
    const fArea = document.getElementById("f-area");
    const filterArea = document.getElementById("filterArea");
    fArea.innerHTML = AREAS.map(a => `<option value="${a}">${a}</option>`).join("");
    filterArea.innerHTML = `<option value="">Todas las áreas</option>` + AREAS.map(a => `<option value="${a}">${a}</option>`).join("");

    const filterRubro = document.getElementById("filterRubro");
    filterRubro.innerHTML = `<option value="">Todos los rubros</option>` + RUBROS.map(r => `<option value="${r}">${r}</option>`).join("");
  }

  function switchTab(tabName, btnEl) {
    document.querySelectorAll(".tab-view").forEach(s => s.classList.remove("active"));
    const target = document.getElementById("tab-" + tabName);
    if (target) target.classList.add("active");

    document.querySelectorAll("nav.bottom-nav button").forEach(b => b.classList.remove("active"));
    if (btnEl) btnEl.classList.add("active");

    if (tabName === "registro") {
      setTimeout(initOrRefreshPickerMap, 120);
    } else if (tabName === "mapa") {
      setTimeout(initOrRefreshGeneralMap, 120);
    } else if (tabName === "informes") {
      renderReports();
    } else if (tabName === "productores") {
      renderProducers();
    }
    window.scrollTo(0, 0);
  }

  function openNewProducer() {
    resetForm();
    const btns = document.querySelectorAll("nav.bottom-nav button");
    switchTab("registro", btns[1]);
  }

  /* ====== FORMULARIO Y RUBROS DINÁMICOS ====== */
  function createRubroRowHTML(data) {
    const d = data || {};
    const id = d.id || ("r_" + Date.now() + "_" + Math.floor(Math.random() * 1000));
    const optionsRubro = RUBROS.map(r => `<option value="${r}" ${d.rubro === r ? "selected" : ""}>${r}</option>`).join("");
    const optionsEstado = ESTADOS.map(e => `<option value="${e}" ${d.estado === e ? "selected" : ""}>${e}</option>`).join("");
    return `
      <div class="rubro-row" data-rubro-id="${id}">
        <div class="rubro-row-header">
          <span>Rubro de cultivo</span>
          <button type="button" class="btn btn-danger btn-sm" onclick="removeRubroRow(this)">Quitar</button>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label>Rubro *</label>
            <select class="r-rubro" required>${optionsRubro}</select>
          </div>
          <div class="form-group">
            <label>Hectáreas (ha) *</label>
            <input type="number" step="0.01" min="0.01" class="r-ha" required placeholder="Ej. 1.5" value="${d.ha != null ? d.ha : ""}" oninput="updateTotalHaPreview()" />
          </div>
        </div>
        <div class="grid-2">
          <div class="form-group">
            <label>Fecha de siembra</label>
            <input type="date" class="r-siembra" value="${d.fechaSiembra || ""}" />
          </div>
          <div class="form-group">
            <label>Futura cosecha (estimada)</label>
            <input type="date" class="r-cosecha" value="${d.fechaCosecha || ""}" />
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label>Estado inicial</label>
          <select class="r-estado">${optionsEstado}</select>
        </div>
      </div>
    `;
  }

  function addRubroRow(data) {
    const container = document.getElementById("rubros-container");
    const wrapper = document.createElement("div");
    wrapper.innerHTML = createRubroRowHTML(data);
    container.appendChild(wrapper.firstElementChild);
    updateTotalHaPreview();
  }

  function removeRubroRow(btn) {
    const container = document.getElementById("rubros-container");
    if (container.querySelectorAll(".rubro-row").length <= 1) {
      alert("El productor debe tener al menos un rubro.");
      return;
    }
    btn.closest(".rubro-row").remove();
    updateTotalHaPreview();
  }

  function updateTotalHaPreview() {
    let total = 0;
    document.querySelectorAll("#rubros-container .r-ha").forEach(inp => {
      total += parseFloat(inp.value) || 0;
    });
    document.getElementById("total-ha-display").textContent = `Tamaño total de finca por rubros: ${total.toFixed(2)} ha`;
  }

  function resetForm() {
    document.getElementById("producerForm").reset();
    document.getElementById("edit-id").value = "";
    document.getElementById("form-title").textContent = "➕ Registrar Productor y Rubros";
    document.getElementById("btn-save-producer").textContent = "💾 Guardar Productor";
    document.getElementById("rubros-container").innerHTML = "";
    addRubroRow();
    updateTotalHaPreview();
    if (pickerMarker && pickerMap) {
      pickerMap.removeLayer(pickerMarker);
      pickerMarker = null;
    }
  }

  function saveProducer(e) {
    e.preventDefault();
    const editId = document.getElementById("edit-id").value;
    const nombre = document.getElementById("f-nombre").value.trim();
    const cedula = document.getElementById("f-cedula").value.trim();
    const telefono = document.getElementById("f-telefono").value.trim();
    const area = document.getElementById("f-area").value;
    const comunidad = document.getElementById("f-comunidad").value.trim();
    const lat = document.getElementById("f-lat").value.trim();
    const lon = document.getElementById("f-lon").value.trim();

    if (!nombre || !cedula) {
      alert("Por favor ingresa nombre y cédula del productor.");
      return;
    }

    const existing = editId ? producers.find(p => p.id === editId) : null;
    const rows = document.querySelectorAll("#rubros-container .rubro-row");
    const rubrosArr = [];

    rows.forEach(row => {
      const rid = row.getAttribute("data-rubro-id");
      const oldR = existing ? (existing.rubros || []).find(x => x.id === rid) : null;
      rubrosArr.push({
        id: rid,
        rubro: row.querySelector(".r-rubro").value,
        ha: parseFloat(row.querySelector(".r-ha").value) || 0,
        fechaSiembra: row.querySelector(".r-siembra").value || "",
        fechaCosecha: row.querySelector(".r-cosecha").value || "",
        estado: row.querySelector(".r-estado").value || "Sembrado",
        avances: oldR ? (oldR.avances || "") : "",
        rendimientoFinal: oldR ? (oldR.rendimientoFinal || "") : "",
        unidadRendimiento: oldR ? (oldR.unidadRendimiento || "qq") : "qq",
        seguimientos: oldR ? (oldR.seguimientos || []) : []
      });
    });

    const record = {
      id: editId || ("prod_" + Date.now()),
      nombre,
      cedula,
      telefono,
      area,
      comunidad,
      lat,
      lon,
      rubros: rubrosArr
    };

    if (existing) {
      const idx = producers.findIndex(p => p.id === editId);
      producers[idx] = record;
    } else {
      producers.unshift(record);
    }

    saveStorage();
    alert(existing ? "✅ Productor actualizado correctamente." : "✅ Productor registrado correctamente.");
    resetForm();
    const btns = document.querySelectorAll("nav.bottom-nav button");
    switchTab("productores", btns[0]);
  }

  /* ====== MAPAS (LEAFLET CON SOPORTE OFFLINE SEGURO) ====== */
  function initOrRefreshPickerMap() {
    if (typeof L === "undefined") {
      document.getElementById("picker-map").innerHTML =
        `<div class="empty-state" style="padding:40px 12px;">Mapa no disponible sin internet. Puedes escribir Latitud/Longitud arriba o usar el botón de GPS.</div>`;
      return;
    }
    const latVal = parseFloat(document.getElementById("f-lat").value) || DEFAULT_LAT;
    const lonVal = parseFloat(document.getElementById("f-lon").value) || DEFAULT_LON;

    if (!pickerMap) {
      pickerMap = L.map("picker-map").setView([latVal, lonVal], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'
      }).addTo(pickerMap);

      pickerMap.on("click", function(ev) {
        const lat = ev.latlng.lat.toFixed(6);
        const lon = ev.latlng.lng.toFixed(6);
        document.getElementById("f-lat").value = lat;
        document.getElementById("f-lon").value = lon;
        setPickerMarker(lat, lon);
      });
    } else {
      pickerMap.invalidateSize();
      pickerMap.setView([latVal, lonVal], 12);
    }

    if (document.getElementById("f-lat").value && document.getElementById("f-lon").value) {
      setPickerMarker(latVal, lonVal);
    }
  }

  function setPickerMarker(lat, lon) {
    if (!pickerMap || typeof L === "undefined") return;
    if (pickerMarker) {
      pickerMarker.setLatLng([lat, lon]);
    } else {
      pickerMarker = L.marker([lat, lon]).addTo(pickerMap);
    }
  }

  function syncMarkerFromInputs() {
    const lat = parseFloat(document.getElementById("f-lat").value);
    const lon = parseFloat(document.getElementById("f-lon").value);
    if (!isNaN(lat) && !isNaN(lon) && pickerMap) {
      setPickerMarker(lat, lon);
      pickerMap.setView([lat, lon], 14);
    }
  }

  function captureGPS() {
    if (!navigator.geolocation) {
      alert("Tu dispositivo no permite usar GPS desde el navegador.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const lat = pos.coords.latitude.toFixed(6);
        const lon = pos.coords.longitude.toFixed(6);
        document.getElementById("f-lat").value = lat;
        document.getElementById("f-lon").value = lon;
        if (pickerMap) {
          setPickerMarker(lat, lon);
          pickerMap.setView([lat, lon], 15);
        }
        alert(`Ubicación capturada:\nLat: ${lat}\nLon: ${lon}`);
      },
      err => {
        alert("No se pudo obtener el GPS: " + err.message);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  function initOrRefreshGeneralMap() {
    const coordsList = document.getElementById("map-coords-list");
    const withCoords = producers.filter(p => !isNaN(parseFloat(p.lat)) && !isNaN(parseFloat(p.lon)));

    if (withCoords.length === 0) {
      coordsList.innerHTML = `<div class="empty-state">Aún no hay productores con coordenadas registradas.</div>`;
    } else {
      coordsList.innerHTML = withCoords.map(p => `
        <div style="padding:10px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div>
            <b>${p.nombre}</b> (${p.area})<br/>
            <small style="color:var(--muted);">Lat: ${p.lat} · Lon: ${p.lon}</small>
          </div>
          <button class="btn btn-secondary btn-sm" onclick="openDetailModal('${p.id}')">Ver ficha</button>
        </div>
      `).join("");
    }

    if (typeof L === "undefined") {
      document.getElementById("general-map").innerHTML =
        `<div class="empty-state" style="padding:60px 12px;">Mapa visual requiere internet. Abajo puedes ver la lista de coordenadas guardadas.</div>`;
      return;
    }

    if (!generalMap) {
      generalMap = L.map("general-map").setView([DEFAULT_LAT, DEFAULT_LON], 11);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>'
      }).addTo(generalMap);
      generalLayer = L.layerGroup().addTo(generalMap);
    } else {
      generalMap.invalidateSize();
      generalLayer.clearLayers();
    }

    const bounds = [];
    withCoords.forEach(p => {
      const lat = parseFloat(p.lat), lon = parseFloat(p.lon);
      bounds.push([lat, lon]);
      const rubrosTxt = (p.rubros || []).map(r => `${r.rubro} (${r.ha} ha)`).join(", ");
      const marker = L.marker([lat, lon]).addTo(generalLayer);
      marker.bindPopup(`<b>${p.nombre}</b><br/>Céd: ${p.cedula}<br/>Área: ${p.area}<br/>Rubros: ${rubrosTxt}`);
    });

    if (bounds.length > 0) {
      generalMap.fitBounds(bounds, { padding: [30, 30], maxZoom: 14 });
    }
  }

  /* ====== LISTA, KPI Y BÚSQUEDA ====== */
  function producerTotalHa(p) {
    return (p.rubros || []).reduce((acc, r) => acc + (parseFloat(r.ha) || 0), 0);
  }

  function updateKPIs() {
    document.getElementById("kpi-productores").textContent = producers.length;
    const totalHa = producers.reduce((acc, p) => acc + producerTotalHa(p), 0);
    document.getElementById("kpi-ha").textContent = totalHa.toFixed(1);
    const setR = new Set();
    producers.forEach(p => (p.rubros || []).forEach(r => setR.add(r.rubro)));
    document.getElementById("kpi-rubros-activos").textContent = setR.size;
  }

  function renderProducers() {
    const q = (document.getElementById("searchInput").value || "").trim().toLowerCase();
    const selRubro = document.getElementById("filterRubro").value;
    const selArea = document.getElementById("filterArea").value;
    const container = document.getElementById("producers-list");

    const filtered = producers.filter(p => {
      if (selArea && p.area !== selArea) return false;
      if (selRubro) {
        const hasR = (p.rubros || []).some(r => r.rubro === selRubro);
        if (!hasR) return false;
      }
      if (q) {
        const hay = `${p.nombre} ${p.cedula} ${p.comunidad || ""} ${p.area}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.innerHTML = `<div class="card empty-state">No hay productores que coincidan con la búsqueda. Presiona <b>+ Registrar Nuevo Productor</b> para agregar el primero.</div>`;
      return;
    }

    container.innerHTML = filtered.map(p => {
      const totalHa = producerTotalHa(p);
      const badges = (p.rubros || []).map(r => `<span class="badge">${r.rubro}: ${r.ha} ha</span>`).join("");
      return `
        <div class="card producer-card" onclick="openDetailModal('${p.id}')">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <div>
              <h3 class="producer-title">${p.nombre}</h3>
              <div class="producer-sub">Céd: ${p.cedula} · ${p.area}${p.comunidad ? " (" + p.comunidad + ")" : ""}</div>
            </div>
            <div style="font-weight:800; color:var(--primary); font-size:0.95rem; white-space:nowrap;">${totalHa.toFixed(2)} ha</div>
          </div>
          <div style="margin-top:6px;">${badges}</div>
          <div style="margin-top:8px; font-size:0.78rem; color:var(--info); font-weight:700;">
            Tocar para abrir expediente y seguimiento →
          </div>
        </div>
      `;
    }).join("");
  }

  /* ====== EXPEDIENTE Y SEGUIMIENTO POR RUBRO ====== */
  function openDetailModal(id) {
    const p = producers.find(x => x.id === id);
    if (!p) return;
    activeProducerId = id;
    document.getElementById("detail-title").textContent = p.nombre;

    const telClean = (p.telefono || "").replace(/\D/g, "");
    const totalHa = producerTotalHa(p).toFixed(2);
    const hasCoords = !isNaN(parseFloat(p.lat)) && !isNaN(parseFloat(p.lon));

    const rubrosHTML = (p.rubros || []).map((r, idx) => {
      const estadosOpts = ESTADOS.map(e => `<option value="${e}" ${r.estado === e ? "selected" : ""}>${e}</option>`).join("");
      const rendHa = (r.rendimientoFinal && r.ha > 0) ? (parseFloat(r.rendimientoFinal) / parseFloat(r.ha)).toFixed(1) : null;
      const segsHTML = (r.seguimientos || []).map(s => `
        <div class="followup-item">
          <b>${s.fecha}</b> — ${s.nota}
        </div>
      `).join("");

      return `
        <div class="tracking-box">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <b style="font-size:0.96rem; color:var(--primary-dark);">🌾 ${r.rubro} (${r.ha} ha)</b>
            <span class="badge badge-info">${r.estado || "En seguimiento"}</span>
          </div>

          <div class="grid-2" style="margin-top:10px;">
            <div class="form-group">
              <label>Fecha de siembra</label>
              <input type="date" id="det-siembra-${idx}" value="${r.fechaSiembra || ""}" />
            </div>
            <div class="form-group">
              <label>Futura cosecha (est.)</label>
              <input type="date" id="det-cosecha-${idx}" value="${r.fechaCosecha || ""}" />
            </div>
          </div>

          <div class="grid-2">
            <div class="form-group">
              <label>Estado / Avance</label>
              <select id="det-estado-${idx}">${estadosOpts}</select>
            </div>
            <div class="form-group">
              <label>Rendimiento final (${r.unidadRendimiento || "qq"})</label>
              <div style="display:flex; gap:6px;">
                <input type="number" step="0.1" id="det-rend-${idx}" placeholder="Ej. 120" value="${r.rendimientoFinal || ""}" />
                <select id="det-unidad-${idx}" style="width:78px;">
                  <option value="qq" ${(r.unidadRendimiento || "qq") === "qq" ? "selected" : ""}>qq</option>
                  <option value="kg" ${r.unidadRendimiento === "kg" ? "selected" : ""}>kg</option>
                  <option value="lb" ${r.unidadRendimiento === "lb" ? "selected" : ""}>lb</option>
                </select>
              </div>
              ${rendHa ? `<small style="color:var(--primary); font-weight:700;">Promedio: ${rendHa} ${r.unidadRendimiento || "qq"}/ha</small>` : ""}
            </div>
          </div>

          <div class="form-group">
            <label>Avances / Notas generales de producción</label>
            <textarea id="det-avances-${idx}" rows="2" placeholder="Describe cómo va el cultivo, plagas, fertilización...">${r.avances || ""}</textarea>
          </div>

          <button type="button" class="btn btn-primary btn-sm btn-block" onclick="saveRubroTracking('${p.id}', ${idx})">
            💾 Guardar cambios de ${r.rubro}
          </button>

          <hr style="border:none; border-top:1px solid var(--border); margin:12px 0;" />

          <label style="font-size:0.8rem; font-weight:700; color:#334155;">📋 Historial de seguimiento (${r.rubro})</label>
          <div style="display:flex; gap:6px; margin-top:6px;">
            <input type="date" id="seg-fecha-${idx}" style="width:140px;" value="${new Date().toISOString().split("T")[0]}" />
            <input type="text" id="seg-nota-${idx}" placeholder="Nueva nota de seguimiento..." />
            <button type="button" class="btn btn-info btn-sm" onclick="addFollowUp('${p.id}', ${idx})">+</button>
          </div>
          <div style="margin-top:6px;">
            ${segsHTML || `<small style="color:var(--muted);">Sin notas de seguimiento aún.</small>`}
          </div>
        </div>
      `;
    }).join("");

    document.getElementById("detail-body").innerHTML = `
      <div style="font-size:0.88rem; line-height:1.55; margin-bottom:10px;">
        <b>Cédula:</b> ${p.cedula}<br/>
        <b>Área:</b> ${p.area}${p.comunidad ? " · " + p.comunidad : ""}<br/>
        <b>Tamaño total:</b> ${totalHa} ha (${(p.rubros || []).length} rubro/s)<br/>
        <b>Coordenadas:</b> ${hasCoords ? `${p.lat}, ${p.lon}` : "No registradas"}
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">
        ${telClean ? `<a class="btn btn-whatsapp btn-sm" href="https://wa.me/507${telClean}" target="_blank">💬 WhatsApp</a>` : ""}
        ${hasCoords ? `<a class="btn btn-info btn-sm" href="https://maps.google.com/?q=${p.lat},${p.lon}" target="_blank">📍 Abrir en Maps</a>` : ""}
        <button class="btn btn-secondary btn-sm" onclick="editProducer('${p.id}')">✏️ Editar registro</button>
        <button class="btn btn-danger btn-sm" onclick="deleteProducer('${p.id}')">🗑️ Eliminar</button>
      </div>

      ${hasCoords ? `<div id="detail-map"></div>` : ""}

      <h3 class="section-title" style="margin-top:14px;">Seguimiento de Producción por Rubro</h3>
      ${rubrosHTML}
    `;

    document.getElementById("detailModal").classList.add("open");

    if (hasCoords && typeof L !== "undefined") {
      setTimeout(() => {
        const el = document.getElementById("detail-map");
        if (!el) return;
        detailMap = L.map("detail-map").setView([parseFloat(p.lat), parseFloat(p.lon)], 14);
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>' }).addTo(detailMap);
        L.marker([parseFloat(p.lat), parseFloat(p.lon)]).addTo(detailMap).bindPopup(p.nombre).openPopup();
      }, 150);
    }
  }

  function closeDetailModal() {
    document.getElementById("detailModal").classList.remove("open");
    if (detailMap) {
      detailMap.remove();
      detailMap = null;
    }
  }

  function saveRubroTracking(prodId, idx) {
    const p = producers.find(x => x.id === prodId);
    if (!p || !p.rubros[idx]) return;
    const r = p.rubros[idx];
    r.fechaSiembra = document.getElementById(`det-siembra-${idx}`).value;
    r.fechaCosecha = document.getElementById(`det-cosecha-${idx}`).value;
    r.estado = document.getElementById(`det-estado-${idx}`).value;
    r.rendimientoFinal = document.getElementById(`det-rend-${idx}`).value;
    r.unidadRendimiento = document.getElementById(`det-unidad-${idx}`).value;
    r.avances = document.getElementById(`det-avances-${idx}`).value.trim();
    saveStorage();
    alert(`✅ Seguimiento de ${r.rubro} guardado.`);
    openDetailModal(prodId);
  }

  function addFollowUp(prodId, idx) {
    const p = producers.find(x => x.id === prodId);
    if (!p || !p.rubros[idx]) return;
    const fecha = document.getElementById(`seg-fecha-${idx}`).value || new Date().toISOString().split("T")[0];
    const nota = document.getElementById(`seg-nota-${idx}`).value.trim();
    if (!nota) {
      alert("Escribe una nota de seguimiento.");
      return;
    }
    if (!p.rubros[idx].seguimientos) p.rubros[idx].seguimientos = [];
    p.rubros[idx].seguimientos.unshift({ fecha, nota });
    saveStorage();
    openDetailModal(prodId);
  }

  function editProducer(id) {
    const p = producers.find(x => x.id === id);
    if (!p) return;
    closeDetailModal();

    document.getElementById("edit-id").value = p.id;
    document.getElementById("f-nombre").value = p.nombre || "";
    document.getElementById("f-cedula").value = p.cedula || "";
    document.getElementById("f-telefono").value = p.telefono || "";
    document.getElementById("f-area").value = p.area || AREAS[0];
    document.getElementById("f-comunidad").value = p.comunidad || "";
    document.getElementById("f-lat").value = p.lat || "";
    document.getElementById("f-lon").value = p.lon || "";

    document.getElementById("rubros-container").innerHTML = "";
    (p.rubros || []).forEach(r => addRubroRow(r));
    if (!p.rubros || p.rubros.length === 0) addRubroRow();
    updateTotalHaPreview();

    document.getElementById("form-title").textContent = "✏️ Editar Productor";
    document.getElementById("btn-save-producer").textContent = "💾 Guardar Cambios";

    const btns = document.querySelectorAll("nav.bottom-nav button");
    switchTab("registro", btns[1]);
  }

  function deleteProducer(id) {
    if (!confirm("¿Seguro que deseas eliminar este productor y todo su seguimiento?")) return;
    producers = producers.filter(x => x.id !== id);
    saveStorage();
    closeDetailModal();
  }

  /* ====== INFORMES, EXPORTACIÓN Y RESPALDO ====== */
  function renderReports() {
    const byRubro = {};
    producers.forEach(p => {
      (p.rubros || []).forEach(r => {
        if (!byRubro[r.rubro]) byRubro[r.rubro] = { count: 0, ha: 0 };
        byRubro[r.rubro].count += 1;
        byRubro[r.rubro].ha += parseFloat(r.ha) || 0;
      });
    });

    const entries = Object.entries(byRubro).sort((a, b) => b[1].ha - a[1].ha);
    const box = document.getElementById("summary-by-rubro");
    if (entries.length === 0) {
      box.innerHTML = `<div class="empty-state">Aún no hay datos registrados.</div>`;
      return;
    }
    box.innerHTML = entries.map(([rub, info]) =>
      `<div style="display:flex; justify-content:space-between; border-bottom:1px solid var(--border); padding:6px 0;">
        <b>${rub}</b>
        <span>${info.count} prod. · <b>${info.ha.toFixed(2)} ha</b></span>
      </div>`
    ).join("");
  }

  function exportCSV() {
    let csv = "Nombre,Cedula,Telefono,Area,Comunidad,Latitud,Longitud,Rubro,Hectareas,Fecha_Siembra,Futura_Cosecha,Estado,Rendimiento_Final,Unidad,Avances\n";
    producers.forEach(p => {
      (p.rubros || []).forEach(r => {
        const clean = v => `"${String(v || "").replace(/"/g, '""')}"`;
        csv += [
          clean(p.nombre), clean(p.cedula), clean(p.telefono), clean(p.area),
          clean(p.comunidad), clean(p.lat), clean(p.lon), clean(r.rubro),
          r.ha || 0, clean(r.fechaSiembra), clean(r.fechaCosecha),
          clean(r.estado), clean(r.rendimientoFinal), clean(r.unidadRendimiento), clean(r.avances)
        ].join(",") + "\n";
      });
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `productores_agro_${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
  }

  function exportBackupJSON() {
    const blob = new Blob([JSON.stringify(producers, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `respaldo_agro_${new Date().toISOString().split("T")[0]}.json`;
    a.click();
  }

  function importBackupJSON(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (Array.isArray(parsed)) {
          producers = parsed;
          saveStorage();
          alert("✅ Respaldo restaurado correctamente.");
        } else {
          alert("El archivo no tiene un formato válido.");
        }
      } catch (err) {
        alert("No se pudo leer el archivo JSON.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function copyReport() {
    const totalHa = producers.reduce((acc, p) => acc + producerTotalHa(p), 0).toFixed(2);
    const lines = producers.slice(0, 10).map(p =>
      `• ${p.nombre} (${p.area}): ${(p.rubros || []).map(r => `${r.rubro} ${r.ha}ha`).join(", ")}`
    ).join("\n");
    const txt = `🌱 *RESUMEN AGROSEGUIMIENTO*\nProductores: ${producers.length}\nHectáreas totales: ${totalHa} ha\n\n${lines || "Sin registros aún."}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => alert("Resumen copiado para WhatsApp."));
    } else {
      prompt("Copia este resumen:", txt);
    }
  }

  function clearAllData() {
    if (!confirm("¿Seguro que deseas borrar TODOS los productores registrados?")) return;
    producers = [];
    saveStorage();
  }

  // Inicialización
  loadStorage();
  initSelects();
  resetForm();
  updateKPIs();
  renderProducers();
  renderReports();

document.getElementById("aviso").remove();
