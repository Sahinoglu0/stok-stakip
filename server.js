const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Glitch gibi platformlarda sunucunun her dosya yazımında yeniden başlamasını önlemek 
// ve verilerin kalıcı olmasını sağlamak için veritabanını .data klasöründe tutuyoruz.
const DB_DIR = process.env.PROJECT_DOMAIN ? path.join(__dirname, '.data') : __dirname;
if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
}
const DB_FILE = path.join(DB_DIR, 'database.json');

app.use(cors());
app.use(express.json());

// Serve static frontend files (index.html, css, js)
app.use(express.static(__dirname));

// Initialize Database defaults
function initDB() {
    if (!fs.existsSync(DB_FILE)) {
        const defaultData = {
            inventory: [
                { id: "e1a2b3", category: 'cell', name: 'EVE 3.2V 105Ah (Prizmatik)', code: 'EVE-105-01', qty: 320, minQty: 50, cost: 850, capacityAh: 105, voltageV: 3.2 },
                { id: "c4d5e6", category: 'cell', name: 'CATL 3.2V 280Ah (Prizmatik)', code: 'CTL-280-01', qty: 120, minQty: 32, cost: 2100, capacityAh: 280, voltageV: 3.2 },
                { id: "f7g8h9", category: 'bms', name: 'Daly 16S 48V 100A Smart BMS', code: 'DLY-16S-100', qty: 15, minQty: 5, cost: 1850, bmsSeries: 16, bmsAmpere: 100 },
                { id: "i0j1k2", category: 'case', name: 'Rack Kabin 48V Metal Kasa', code: 'CAS-48-RCK', qty: 8, minQty: 3, cost: 3500 },
                { id: "l3m4n5", category: 'consumable', name: 'Nikel Şerit 0.2x20mm (Metre)', code: 'NKL-02-20', qty: 120, minQty: 10, cost: 45 },
                { id: "o6p7q8", category: 'consumable', name: 'Silikon Kablo 2 AWG (Metre)', code: 'CBL-2AWG', qty: 50, minQty: 10, cost: 250 },
                { id: "r9s0t1", category: 'consumable', name: 'İşçilik (Saat)', code: 'LBR-HR', qty: 99999, minQty: 0, cost: 500 } // Virtual infinite stock for labour
            ],
            history: []
        };
        fs.writeFileSync(DB_FILE, JSON.stringify(defaultData, null, 2));
    }
}

initDB();

// Read Database safe helper
function readDB() {
    try {
        const data = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error("Veritabanı okuma hatası:", err);
        return { inventory: [], history: [] };
    }
}

// Write Database safe helper
function writeDB(data) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
        return true;
    } catch (err) {
        console.error("Veritabanı yazma hatası:", err);
        return false;
    }
}

// --- API ROUTES ---

// Get State (Polling endpoint)
app.get('/api/state', (req, res) => {
    const db = readDB();
    res.json(db);
});

// Create Item
app.post('/api/inventory', (req, res) => {
    const db = readDB();
    const newItem = req.body;
    db.inventory.push({ ...newItem });
    
    // Add History
    db.history.push({
        id: Math.random().toString(36).substr(2, 9),
        date: new Date().toISOString(),
        message: `Yeni ürün eklendi: ${newItem.name}`
    });
    if(db.history.length > 100) db.history.shift();

    if(writeDB(db)) res.status(201).json({ success: true, item: newItem });
    else res.status(500).json({ error: "Veritabanına yazılamadı" });
});

// Update Item
app.put('/api/inventory/:id', (req, res) => {
    const db = readDB();
    const id = req.params.id;
    const index = db.inventory.findIndex(i => i.id === id);
    
    if (index !== -1) {
        db.inventory[index] = { ...db.inventory[index], ...req.body };
        if(writeDB(db)) res.json({ success: true, item: db.inventory[index] });
        else res.status(500).json({ error: "Yazma hatası" });
    } else {
        res.status(404).json({ error: "Ürün bulunamadı" });
    }
});

// Delete Item
app.delete('/api/inventory/:id', (req, res) => {
    const db = readDB();
    const id = req.params.id;
    const item = db.inventory.find(i => i.id === id);
    
    if (item) {
        db.inventory = db.inventory.filter(i => i.id !== id);
        db.history.push({
            id: Math.random().toString(36).substr(2, 9),
            date: new Date().toISOString(),
            message: `Ürün silindi: ${item.name}`
        });
        if(writeDB(db)) res.json({ success: true });
        else res.status(500).json({ error: "Yazma hatası" });
    } else {
        res.status(404).json({ error: "Ürün bulunamadı" });
    }
});

// Produce Battery (Batch Deduction)
app.post('/api/produce', (req, res) => {
    // req.body.materials = [{ id, qty }, { id, qty }]
    const db = readDB();
    const { materials, configStr } = req.body;

    // Validation (check all stocks first)
    for (let mat of materials) {
        let item = db.inventory.find(i => i.id === mat.id);
        if (!item) return res.status(400).json({ error: `Geçersiz malzeme ID: ${mat.id}` });
        if (item.category !== 'consumable' && item.qty < mat.qty && item.id !== 'LBR-HR') { 
            // Labour is infinite
            return res.status(400).json({ error: `Yetersiz stok: ${item.name} (Kalan: ${item.qty})` });
        }
    }

    // Deduction
    let deductedNames = [];
    for (let mat of materials) {
         let itemIndex = db.inventory.findIndex(i => i.id === mat.id);
         let currentQty = db.inventory[itemIndex].qty;
         db.inventory[itemIndex].qty = currentQty - mat.qty;
         // Sadece isimleri listeye koy
         if(mat.qty > 0 && db.inventory[itemIndex].name !== 'İşçilik (Saat)') {
             deductedNames.push(`${mat.qty}x ${db.inventory[itemIndex].name}`);
         }
    }

    // Add History
    db.history.push({
        id: Math.random().toString(36).substr(2, 9),
        date: new Date().toISOString(),
        message: `${configStr} Batarya Üretildi. Kapatılan Stoklar: ${deductedNames.join(', ')}`
    });
    if(db.history.length > 100) db.history.shift();

    if(writeDB(db)) res.json({ success: true });
    else res.status(500).json({ error: "Yazma hatası" });
});

// Listen on all network interfaces to allow other PCs on the same WiFi/Ethernet to connect
app.listen(PORT, '0.0.0.0', () => {
    console.log(`=========================================`);
    console.log(`Sunucu Başlatıldı!`);
    console.log(`Kendi bilgisayarınızdan erişim: http://localhost:${PORT}`);
    console.log(`Ofis ağındaki diğer bilgisayarlar için: http://[BU BİLGİSAYARIN-IP'Sİ]:${PORT}`);
    console.log(`=========================================`);
});
