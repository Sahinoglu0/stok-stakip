
/**
 * app.js (Korhem V4 Ultimate)
 * Math Engine, UI Router, Print System
 */

document.addEventListener('DOMContentLoaded', () => {
    // Global Error Handler for debugging User's issue
    window.onerror = function(msg, url, lineNo, columnNo, error) {
         alert("Sistem Hatası (" + lineNo + "): " + msg + "\nLütfen internet bağlantınızı veya Firebase yapılandırmanızı kontrol edin.");
         return false;
    };
    
    const viewContainer = document.getElementById('view-container');
    const modalContainer = document.getElementById('modal-container');
    const navItems = document.querySelectorAll('.nav-item');
    let currentView = store.isConfigured() ? 'dashboard' : 'settings';

    // Formatters
    const currencyFmt = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' });
    const numberFmt = new Intl.NumberFormat('tr-TR');

    // Init
    initClock();
    switchView(currentView);

    if (!store.isConfigured()) {
        navItems.forEach(n => n.classList.remove('active'));
        document.getElementById('nav-settings').classList.add('active');
    }

    // Handlers
    window.addEventListener('networkStatus', (e) => {
        const icon = document.getElementById('network-status');
        const text = document.getElementById('network-text');
        if (e.detail.connected) {
            icon.className = 'fa-solid fa-wifi'; icon.style.color = 'var(--success)';
            text.textContent = 'Buluta Bağlı (V4)';
        } else {
            icon.className = 'fa-solid fa-plane-slash'; icon.style.color = 'var(--danger)';
            text.textContent = 'Offline';
        }
    });

    window.addEventListener('storeUpdated', () => {
        initClock(); 
        if (currentView === 'dashboard') initDashboard();
        if (currentView === 'inventory') initInventory();
        if (currentView === 'recipes') initRecipes();
        if (currentView === 'invoices') initInvoices();
    });

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const view = e.currentTarget.dataset.view;
            if (view) {
                if (!store.isConfigured() && view !== 'settings') return alert("Önce ayarlar!");
                navItems.forEach(n => n.classList.remove('active'));
                e.currentTarget.classList.add('active');
                switchView(view);
            }
        });
    });

    function switchView(viewName) {
        currentView = viewName;
        const template = document.getElementById(`tmpl-${viewName}`);
        if (!template) { viewContainer.innerHTML = `<p>MODÜL YOK.</p>`; return; }
        
        viewContainer.innerHTML = '';
        viewContainer.appendChild(template.content.cloneNode(true));

        if (viewName === 'dashboard') initDashboard();
        if (viewName === 'inventory') initInventory();
        if (viewName === 'calculator') initCalculator();
        if (viewName === 'recipes') initRecipes();
        if (viewName === 'invoices') initInvoices();
        if (viewName === 'settings') initSettings();
    }

    function initClock() {
        // Simple update
        const dateStr = new Date().toLocaleString('tr-TR', {hour: '2-digit', minute:'2-digit', dateStyle: 'short'});
        document.getElementById('current-datetime').textContent = dateStr;
    }

    // --- Settings ---
    function initSettings() {
        const cfg = document.getElementById('setting-firebase-config');
        const btnSave = document.getElementById('btn-save-settings');
        const curConf = localStorage.getItem('korhem_fb_config');
        if (curConf) cfg.value = JSON.stringify(JSON.parse(curConf), null, 2);

        btnSave.addEventListener('click', () => {
            try {
                localStorage.setItem('korhem_fb_config', JSON.stringify(JSON.parse(cfg.value)));
                window.location.reload();
            } catch(e) { alert("Geçersiz JSON formatı!"); }
        });

        // Company Setting
        const comp = store.loadCompany();
        const cName = document.getElementById('set-company');
        const cTax = document.getElementById('set-tax');
        const cAddr = document.getElementById('set-addr');
        if(comp) { cName.value = comp.name||""; cTax.value = comp.taxId||""; cAddr.value = comp.address||""; }
        
        document.getElementById('btn-save-company').addEventListener('click', () => {
            store.saveCompany({ name: cName.value, taxId: cTax.value, address: cAddr.value });
            alert('Şirket / Fatura Şablonu Kaydedildi!');
        });
    }

    // --- Dashboard ---
    function initDashboard() {
        if(!store.isConfigured()) return;
        const stats = store.getDashboardStats();
        // Just filling standard values... skipped for brevity on non-critical parts
        document.getElementById('dash-total-cells').textContent = numberFmt.format(stats.totalCells);
        document.getElementById('dash-total-value').textContent = currencyFmt.format(stats.totalValue);
    }

    // --- Inventory ---
    function initInventory() {
        const tbody = document.getElementById('inventory-table-body');
        const data = store.getAll();
        tbody.innerHTML = '';
        data.forEach(item => {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td>${item.code||'-'}</td><td><b>${item.name}</b></td><td>${item.category}</td>
                            <td>${item.qty}</td><td>${currencyFmt.format(item.cost)}</td><td>${currencyFmt.format(item.qty*item.cost)}</td>
                            <td><button class="icon-btn danger delete" data-id="${item.id}"><i class="fa fa-trash"></i></button></td>`;
            tbody.appendChild(tr);
        });
        tbody.querySelectorAll('.delete').forEach(b => b.addEventListener('click', e => {
            if(confirm('Sil?')) store.deleteItem(e.currentTarget.dataset.id);
        }));
    }

    // --- PHYSICS EXPERT CALCULATOR (V4) ---
    function initCalculator() {
        const cellSel = document.getElementById('calc-cell');
        const sysVSel = document.getElementById('calc-v');
        const sysAhInp = document.getElementById('calc-ah');
        const wattInp = document.getElementById('calc-watt');
        const layoutSel = document.getElementById('calc-layout');
        const spacerInp = document.getElementById('calc-spacer');
        const epoxyInp = document.getElementById('calc-epoxy');
        
        const bomList = document.getElementById('bom-list');
        const addBomBtn = document.getElementById('btn-add-bom');
        const btnCalc = document.getElementById('btn-calculate');
        const resultsArea = document.getElementById('calc-results-area');
        const btnSave = document.getElementById('btn-save-recipe');
        const btnProduce = document.getElementById('btn-produce-build');
        const actionArea = document.getElementById('calc-actions');

        let lastModel = null; // Memory

        // Populate cells
        cellSel.innerHTML = '<option value="">Hücre Şablonu Seçin...</option>';
        store.getByCategory('cell').forEach(c => cellSel.innerHTML += `<option value="${c.id}">${c.name}</option>`);

        // BOM Dropdown helper
        const boms = store.getAll().filter(i => i.category !== 'cell');
        function addBomRow() {
            const row = document.createElement('div');
            row.style.cssText = "display:flex; gap:10px;";
            let opts = `<option value="">Sarf Malzeme Seç..</option>`;
            boms.forEach(b => opts+=`<option value="${b.id}">${b.name} (${b.cost} TL)</option>`);
            row.innerHTML = `<select style="flex:2" class="form-control bom-sel">${opts}</select> <input type="number" style="flex:1" value="1" step="0.1" class="form-control bom-qty" placeholder="Miktar"> <button class="btn danger"><i class="fa fa-times"></i></button>`;
            row.querySelector('button').onclick = () => row.remove();
            bomList.appendChild(row);
        }
        addBomBtn.addEventListener('click', (e) => { e.preventDefault(); addBomRow(); }); addBomRow();

        btnCalc.addEventListener('click', () => {
            const cellId = cellSel.value;
            const targetV = Number(sysVSel.value);
            const targetAh = Number(sysAhInp.value);
            const watt = Number(wattInp.value) || 0;
            const layout = layoutSel.value;
            const spacerThickness = Number(spacerInp.value) || 0;
            const epoxyThickness = Number(epoxyInp.value) || 0;
            const labor = Number(document.getElementById('calc-labor').value) || 0;
            const margin = Number(document.getElementById('calc-margin').value) || 0;
            const title = document.getElementById('calc-title').value || "İsimsiz Özel Proje";

            if(!cellId || !targetV || !targetAh) return alert("Voltaj, Amper ve Hücre zorunludur!");
            
            const cell = store.getItem(cellId);
            const vPerCell = Number(cell.voltageV) || 3.2; 
            const ahPerCell = Number(cell.capacityAh) || 3.0;

            // S/P Math
            const sCount = targetV===12 && vPerCell===3.2 ? 4 : targetV===24 && vPerCell===3.2 ? 8 : Math.round(targetV / vPerCell);
            const pCount = Math.ceil(targetAh / ahPerCell);
            const totalCells = sCount * pCount;
            
            // Physics Prediction Engine (Based on Cell Name format)
            let cellD = 18.2, cellH = 65.2; // Default 18650
            if(cell.name.toUpperCase().includes('21700')) { cellD = 21.2; cellH = 70.3; }
            if(cell.name.toUpperCase().includes('32700')) { cellD = 32.2; cellH = 70.5; }
            
            let pLength = 0, pWidth = 0;
            const effD = cellD + (spacerThickness * 2);
            
            if (layout === 'matrix') {
                pLength = sCount * effD;
                pWidth = pCount * effD;
            } else { // Honeycomb
                pLength = sCount * effD;
                pWidth = effD + ((pCount - 1) * effD * 0.866);
            }
            const pHeight = cellH + (epoxyThickness * 2);

            // Cost Accumulator
            let totalCost = totalCells * cell.cost;
            let deductionQueue = [{ id: cell.id, qty: totalCells, name: cell.name }];
            let htmlBOM = `<li>[Batarya] ${totalCells} adet ${cell.name} (<b>${currencyFmt.format(totalCells*cell.cost)}</b>)</li>`;

            document.querySelectorAll('#bom-list > div').forEach(row => {
                const s = row.querySelector('.bom-sel'); const q = row.querySelector('.bom-qty');
                if (s && s.value && q && Number(q.value) > 0) {
                     const item = store.getItem(s.value);
                     const qu = Number(q.value);
                     const rowCost = item.cost * qu;
                     totalCost += rowCost;
                     deductionQueue.push({ id: item.id, qty: qu, name: item.name });
                     htmlBOM += `<li>[Sarf] ${qu} birim ${item.name} (<b>${currencyFmt.format(rowCost)}</b>)</li>`;
                }
            });

            // Economics
            const abstractCost = labor;
            const rawCost = totalCost;
            const finalCost = rawCost + abstractCost;
            const suggestedPrice = finalCost * (1 + (margin / 100));

            // Range Estimate (Base 35W or Motor Watt/100)
            const usableWh = (sCount * vPerCell) * (pCount * ahPerCell) * 0.95; // 95% efficiency
            const baseCons = watt > 0 ? (20 + (watt/100)) : 35; 
            const estKm = Math.round(usableWh / baseCons);

            // Save Snapshot
            lastModel = {
                title: title,
                config: `${sCount}S${pCount}P`,
                capacity: `${targetV}V ${pCount*ahPerCell}Ah`,
                dimensions: `${pLength.toFixed(1)} x ${pWidth.toFixed(1)} x ${pHeight.toFixed(1)} mm`,
                range: `${estKm} Km (Ort.)`,
                totalCells: totalCells,
                materials: deductionQueue,
                rawCost: finalCost,
                suggestedPrice: suggestedPrice
            };

            // Render
            resultsArea.innerHTML = `
               <div style="padding:20px;">
                  <h3 style="color:var(--primary); margin-bottom:10px;">${title} (${sCount}S${pCount}P)</h3>
                  
                  <div style="display:flex; gap:20px; margin-bottom:20px;">
                      <div style="flex:1; background:var(--bg-panel); padding:15px; border-radius:8px;">
                          <h4 style="color:#aaa;"><i class="fa fa-ruler-combined"></i> Kasa Ölçüleri (L x W x H)</h4>
                          <span style="font-size:1.4rem; color:#fff;">${pLength.toFixed(1)} x ${pWidth.toFixed(1)} x ${pHeight.toFixed(1)} mm</span>
                      </div>
                      <div style="flex:1; background:rgba(0,255,100,0.1); padding:15px; border-radius:8px;">
                          <h4 style="color:#aaa;"><i class="fa fa-road"></i> Tahmini Menzil</h4>
                          <span style="font-size:1.4rem; color:var(--success);">${estKm} KM</span> <small>(${watt||350}W Motor)</small>
                      </div>
                  </div>

                  <hr style="border-color:#333; margin:20px 0;">
                  <h4>Maliyet Kalemleri</h4>
                  <ul style="list-style:cicle; margin-left:20px; font-size:0.9rem; margin-bottom:10px; color:#ddd;">${htmlBOM}</ul>
                  <div style="color:var(--warning);">[+] İşçilik: ${currencyFmt.format(labor)}</div>
                  <div style="margin-top:20px; font-size:1.2rem;">Ham Maliyet: <b>${currencyFmt.format(finalCost)}</b></div>
                  <div style="margin-top:10px; font-size:1.5rem; color:var(--secondary);">Satış Fiyatı (%${margin} Kâr): <b>${currencyFmt.format(suggestedPrice)}</b></div>
               </div>
            `;
            
            actionArea.style.display = 'flex';
        });

        btnSave.addEventListener('click', async () => {
             if(lastModel) {
                 await store.saveRecipe(lastModel);
                 alert('Reçete "Kayıtlı Reçeteler" arşivine taşındı!');
             }
        });

        btnProduce.addEventListener('click', async () => {
             if(lastModel && confirm('Tüm malzemeler stoktan kalıcı düşülecektir! Emin misiniz?')) {
                 await store.produceBattery(lastModel.materials, lastModel.config);
                 alert('Üretim Tamamlandı!');
                 lastModel = null;
                 resultsArea.innerHTML = '<div class="empty-state">İşlem Tamam.</div>';
                 actionArea.style.display = 'none';
             }
        });
    }

    // --- Vault (Recipes) ---
    function initRecipes() {
         const grid = document.getElementById('recipes-grid');
         const recipes = store.getRecipes();
         grid.innerHTML = '';
         
         if(recipes.length === 0) return grid.innerHTML = '<p>Kayıtlı reçete yok.</p>';

         recipes.forEach(r => {
             const card = document.createElement('div');
             card.className = "panel glass-panel";
             card.style.padding = "20px";
             card.innerHTML = `
                 <h3 style="color:var(--primary); margin-bottom:10px;">${r.title}</h3>
                 <p style="color:#aaa; font-size:0.9rem; margin-bottom:5px;">Konfigürasyon: <b style="color:#fff;">${r.config} (${r.capacity})</b></p>
                 <p style="color:#aaa; font-size:0.9rem; margin-bottom:15px;">Boyut: ${r.dimensions}</p>
                 <div style="font-size:1.2rem; font-weight:bold; color:var(--secondary); margin-bottom:20px;">Fiyat: ${currencyFmt.format(r.suggestedPrice)}</div>
                 <div style="display:flex; gap:10px;">
                     <button class="btn btn-primary btn-sm btn-fatura" style="flex:1"><i class="fa fa-file-invoice"></i> Faturalandır</button>
                     <button class="btn btn-danger btn-sm btn-del" style="width:40px;"><i class="fa fa-trash"></i></button>
                 </div>
             `;
             
             card.querySelector('.btn-del').onclick = () => { if(confirm('Sil?')) store.deleteRecipe(r.id); };
             card.querySelector('.btn-fatura').onclick = () => { generateInvoice(r); };
             
             grid.appendChild(card);
         });
    }

    // --- Invoices & Printing ---
    function initInvoices() {
        const tbody = document.getElementById('invoice-table-body');
        const invoices = store.getInvoices();
        tbody.innerHTML = '';
        invoices.forEach(inv => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${new Date(inv.date).toLocaleDateString()}</td>
                <td><b>${inv.invoiceNo}</b></td>
                <td>${inv.customer}</td>
                <td style="color:var(--secondary); font-weight:bold;">${currencyFmt.format(inv.total)}</td>
                <td><span class="status-badge" style="background:#28a745; color:#fff;">Ödendi</span></td>
                <td><button class="btn btn-sm btn-primary print-inv"><i class="fa fa-print"></i></button></td>
            `;
            tr.querySelector('.print-inv').onclick = () => printExistingInvoice(inv);
            tbody.appendChild(tr);
        });

        document.getElementById('btn-new-invoice').onclick = () => {
            // Manual invoice trigger
            const cName = prompt("Müşteri Adı - Unvanı:");
            const item = prompt("Satılan Ürün / Paket Bilgisi:");
            const price = Number(prompt("Toplam KDV Dahil Tutar (TL):"));
            if(cName && item && price) {
                 store.saveInvoice({ customer: cName, items: [{name: item, qty: 1, price: price}], total: price }).then((no) => {
                     alert('Fatura ' + no + ' numarasıyla kesildi!');
                 });
            }
        };
    }

    // PDF Printer Logic
    function generateInvoice(recipeObj) {
         const customer = prompt("Bu faturayı kime kesiyorsunuz? (Müşteri Unvanı / İsmi):", "Peşin Müşteri");
         if(!customer) return;

         // Convert recipe to invoice object
         const invoiceObj = {
             customer: customer,
             items: [
                 { name: `${recipeObj.title} [Özel Batarya Tasarımı]`, qty: 1, price: recipeObj.suggestedPrice }
             ],
             total: recipeObj.suggestedPrice
         };

         store.saveInvoice(invoiceObj).then((invNo) => {
             invoiceObj.invoiceNo = invNo;
             invoiceObj.date = new Date().toISOString();
             printExistingInvoice(invoiceObj);
         });
    }

    function printExistingInvoice(inv) {
         const zone = document.getElementById('print-zone');
         const comp = store.company;

         let tblRows = '';
         inv.items.forEach(i => {
              tblRows += `<tr><td>1</td><td>${i.name}</td><td>${currencyFmt.format(i.price)}</td><td>${currencyFmt.format(i.price)}</td></tr>`;
         });

         zone.innerHTML = `
            <div class="invoice-paper">
                <div class="inv-header">
                    <div>
                        <h2 style="margin:0; color:#0e4e92;">${comp.name}</h2>
                        <div style="font-size:0.9rem; color:#555;">${comp.address}<br>${comp.phone}<br>V.D. / V.No: ${comp.taxId}</div>
                    </div>
                    <div style="text-align:right;">
                        <h1 style="margin:0; font-weight:300;">FATURA</h1>
                        <p style="margin:5px 0;"><b>Tarih:</b> ${new Date(inv.date).toLocaleDateString()}</p>
                        <p style="margin:5px 0;"><b>Fiş/Seri:</b> ${inv.invoiceNo}</p>
                    </div>
                </div>
                
                <div style="margin-bottom:30px;">
                    <h3 style="margin-bottom:5px;">Sayın / To:</h3>
                    <div><b>${inv.customer}</b></div>
                </div>

                <table class="inv-table">
                    <thead><tr><th>Miktar</th><th>Açıklama / Ürün</th><th>Birim Fiyat</th><th>Toplam</th></tr></thead>
                    <tbody>${tblRows}</tbody>
                </table>
                <div class="inv-total">GENEL TOPLAM: ${currencyFmt.format(inv.total)}</div>
                <div style="margin-top:50px; font-size:0.8rem; text-align:center; color:#888;">Bu belge sistem tarafından otomatik düzenlenmiştir. Bizi tercih ettiğiniz için teşekkür ederiz.</div>
            </div>
         `;
         // Trigger browser print dialog (this prints the printable A4 block due to CSS media print)
         setTimeout(() => window.print(), 200);
    }
});

