
/**
 * store.js (Korhem V4 Ultimate)
 * Handles Firebase Realtime Database for Inventory, Recipes, Invoices, and Company Settings.
 */

class Store {
    constructor() {
        this.data = [];
        this.history = [];
        this.recipes = [];
        this.invoices = [];
        this.config = this.loadConfig();
        this.company = this.loadCompany();
        this.db = null;
        this.connected = false;
        
        if (this.config) {
            this.initFirebase();
        }
    }

    loadConfig() {
        const defaultConfig = {
            apiKey: "AIzaSyB1fTEachXbpbhFrOyQZwsCzghpoSCbCTs",
            authDomain: "korhem-enerji-stok-takip.firebaseapp.com",
            databaseURL: "https://korhem-enerji-stok-takip-default-rtdb.firebaseio.com",
            projectId: "korhem-enerji-stok-takip",
            storageBucket: "korhem-enerji-stok-takip.firebasestorage.app",
            messagingSenderId: "557219000812",
            appId: "1:557219000812:web:00374a3d77cb54273690c9"
        };
        try {
            const stored = localStorage.getItem('korhem_fb_config');
            if (stored) {
                const parsed = JSON.parse(stored); 
                if (parsed && parsed.apiKey) return parsed;
            }
            localStorage.setItem('korhem_fb_config', JSON.stringify(defaultConfig));
        } catch(e) { console.warn("Local storage error", e); }
        return defaultConfig;
    }

    loadCompany() {
        const def = { name: "Korhem Enerji Teknolojileri", taxId: "1234567890 / Vergi Dairesi", address: "Organize Sanayi Bölgesi", phone: "0(XXX) XXX XX XX" };
        try {
            const stored = localStorage.getItem('korhem_company_info');
            return stored ? JSON.parse(stored) : def;
        } catch(e) { return def; }
    }

    saveCompany(obj) {
        this.company = obj;
        localStorage.setItem('korhem_company_info', JSON.stringify(obj));
    }

    isConfigured() { return !!this.config; }

    initFirebase() {
        if (typeof firebase === 'undefined') {
            console.error("Firebase SDK yüklenemedi. İnternet bağlantınızı kontrol edin.");
            this.connected = false;
            window.dispatchEvent(new CustomEvent('networkStatus', { detail: { connected: false, error: true } }));
            return;
        }
        
        if (!firebase.apps.length) firebase.initializeApp(this.config);
        this.db = firebase.database();

        this.db.ref('.info/connected').on('value', (snap) => {
            this.connected = snap.val() === true;
            window.dispatchEvent(new CustomEvent('networkStatus', { detail: { connected: this.connected } }));
        });

        // Inventory Watcher
        this.db.ref('inventory').on('value', (snapshot) => {
            const val = snapshot.val();
            if (val) {
                this.data = Object.keys(val).map(key => ({ id: key, ...val[key] }));
            } else {
                this.data = [];
                // If completely empty, seed professional database
                this.seedDatabase();
            }
            window.dispatchEvent(new Event('storeUpdated'));
        });

        // Recipes Watcher
        this.db.ref('recipes').on('value', (snapshot) => {
            const val = snapshot.val();
            this.recipes = val ? Object.keys(val).map(key => ({ id: key, ...val[key] })).sort((a,b)=>new Date(b.date)-new Date(a.date)) : [];
            window.dispatchEvent(new Event('storeUpdated'));
        });

        // Invoices Watcher
        this.db.ref('invoices').on('value', (snapshot) => {
            const val = snapshot.val();
            this.invoices = val ? Object.keys(val).map(key => ({ id: key, ...val[key] })).sort((a,b)=>new Date(b.date)-new Date(a.date)) : [];
            window.dispatchEvent(new Event('storeUpdated'));
        });

        // History Watcher
        this.db.ref('history').limitToLast(50).on('value', (snapshot) => {
             const val = snapshot.val();
             if (val) {
                this.history = Object.keys(val).map(key => ({ id: key, ...val[key] }));
                this.history.sort((a,b) => new Date(a.date) - new Date(b.date));
             } else this.history = [];
             window.dispatchEvent(new Event('storeUpdated'));
        });
    }

    // Auto-fill Professional LFP/Li-Ion Database if Empty
    seedDatabase() {
        if (!this.db || this.data.length > 0) return;
        const defaultItems = [
            { id: "c_18650", category: "cell", name: "18650 3.7V 3500mAh Li-ion", code: "NCR18650GA", qty: 500, minQty: 100, cost: 75, capacityAh: 3.5, voltageV: 3.7 },
            { id: "c_21700", category: "cell", name: "21700 3.7V 5000mAh Li-ion", code: "M50LT", qty: 300, minQty: 50, cost: 125, capacityAh: 5.0, voltageV: 3.7 },
            { id: "c_32700", category: "cell", name: "32700 3.2V 6000mAh LiFePO4", code: "32700-LFP", qty: 400, minQty: 50, cost: 140, capacityAh: 6.0, voltageV: 3.2 },
            { id: "c_priz", category: "cell", name: "EVE 3.2V 105Ah Prizmatik LFP", code: "LF105", qty: 80, minQty: 16, cost: 850, capacityAh: 105, voltageV: 3.2 },
            { id: "n_015", category: "consumable", name: "Saf Nikel Şerit 0.15x8mm (Metre)", code: "NI-0158", qty: 150, minQty: 10, cost: 35 },
            { id: "n_020", category: "consumable", name: "Saf Nikel Şerit 0.20x10mm (Metre)", code: "NI-0210", qty: 100, minQty: 10, cost: 55 },
            { id: "bms_16s", category: "bms", name: "Daly Smart BMS 16S 48V 100A", code: "DLY-16-100", qty: 15, minQty: 5, cost: 1350, bmsSeries: 16, bmsAmpere: 100 },
            { id: "bms_4s", category: "bms", name: "JBD Smart BMS 4S 12V 120A", code: "JBD-4-120", qty: 25, minQty: 5, cost: 850, bmsSeries: 4, bmsAmpere: 120 },
            { id: "k_10awg", category: "consumable", name: "10 AWG Silikon Kablo (Metre)", code: "AWG-10", qty: 60, minQty: 10, cost: 110 },
            { id: "i_fish", category: "insulation", name: "Arpa Kağıdı / Fishpaper (Metre)", code: "FP-02", qty: 30, minQty: 5, cost: 30 },
            { id: "i_shrink", category: "insulation", name: "Mavi Isıyla Daralan Makaron (Metre)", code: "SHR-BL", qty: 50, minQty: 5, cost: 40 },
            { id: "i_epoxy", category: "insulation", name: "Epoksi Plaka 1.5mm (Adet)", code: "EPX-15", qty: 20, minQty: 2, cost: 120 },
            { id: "i_spc18", category: "insulation", name: "18650 Plastik Spacer (Adet)", code: "SPC-18", qty: 2000, minQty: 100, cost: 1.5 },
            { id: "i_xt90", category: "insulation", name: "XT90 Konnektör (Takım)", code: "CON-XT90", qty: 50, minQty: 10, cost: 35 },
            { id: "cas_48", category: "case", name: "Rack Tip Metal Kasa 48V", code: "CAS-48-R", qty: 5, minQty: 2, cost: 2500 }
        ];
        
        const updates = {};
        defaultItems.forEach(item => {
            updates[`inventory/${item.id}`] = item;
        });
        
        this.db.ref().update(updates).then(() => {
            this.addHistory("Sistem Altyapısı İlk Kez Kuruldu: Profesyonel Malzeme Kataloğu Yüklendi.");
        });
    }

    // Read Helpers
    getAll() { return this.data; }
    getByCategory(category) { return (!category || category === 'all') ? this.data : this.data.filter(i => i.category === category); }
    getItem(id) { return this.data.find(i => i.id === id); }
    getRecipes() { return this.recipes; }
    getInvoices() { return this.invoices; }

    // Write Helpers (Cloud Push)
    async addItem(itemData) {
        if (!this.db) throw new Error("Firebase kapalı");
        const newRef = this.db.ref('inventory').push();
        await newRef.set(itemData);
        await this.addHistory(`Yeni stok eklendi: ${itemData.name}`);
    }

    async updateItem(id, updates) {
        if (!this.db) throw new Error("Firebase kapalı");
        await this.db.ref(`inventory/${id}`).update(updates);
    }

    async deleteItem(id) {
        if (!this.db) throw new Error("Firebase kapalı");
        const item = this.getItem(id);
        if (item) {
             await this.db.ref(`inventory/${id}`).remove();
             await this.addHistory(`Stok silindi: ${item.name}`);
        }
    }

    async addHistory(message) {
        if(!this.db) return;
        await this.db.ref('history').push().set({ date: new Date().toISOString(), message: message });
    }

    getDashboardStats() {
        let totalCells = 0, totalBms = 0, totalValue = 0, alerts = [];
        this.data.forEach(item => {
            if (item.category === 'cell') totalCells += Number(item.qty);
            if (item.category === 'bms')  totalBms += Number(item.qty);
            totalValue += (Number(item.qty) * Number(item.cost));
            if (Number(item.qty) <= Number(item.minQty)) alerts.push(item);
        });
        return { totalCells, totalBms, totalValue, alerts, activities: [...this.history].reverse().slice(0, 5) };
    }

    // Recipes (Vault)
    async saveRecipe(recipeObj) {
        if (!this.db) throw new Error("Firebase kapalı");
        recipeObj.date = new Date().toISOString();
        const ref = this.db.ref('recipes').push();
        await ref.set(recipeObj);
        await this.addHistory(`Yeni Reçete Tasarımı Kaydedildi: ${recipeObj.title}`);
        return ref.key;
    }

    async deleteRecipe(id) {
        if (!this.db) return;
        await this.db.ref(`recipes/${id}`).remove();
    }

    // Invoices
    async saveInvoice(invoiceObj) {
        if (!this.db) throw new Error("Firebase kapalı");
        invoiceObj.date = new Date().toISOString();
        invoiceObj.invoiceNo = 'KRH-' + Math.floor(100000 + Math.random() * 900000); // Random invoice serial
        const ref = this.db.ref('invoices').push();
        await ref.set(invoiceObj);
        await this.addHistory(`Fatura Kesildi: ${invoiceObj.invoiceNo} (${invoiceObj.customer})`);
        return invoiceObj.invoiceNo;
    }

    async deleteInvoice(id) {
        if (!this.db) return;
        await this.db.ref(`invoices/${id}`).remove();
    }

    // Production (Batch Sync)
    async produceBattery(materials, configStr) {
        if (!this.db) throw new Error("Firebase kapalı");
        const updates = {};
        const logs = [];

        for(let mat of materials) {
            let item = this.getItem(mat.id);
            if (!item) throw new Error(`Geçersiz malzeme ID: ${mat.id}`);
            updates[`inventory/${mat.id}/qty`] = item.qty - mat.qty;
            if(mat.qty > 0) logs.push(`${mat.qty}x ${mat.name}`);
        }
        await this.db.ref().update(updates);
        await this.addHistory(`Üretim Tamamlandı [${configStr}]. Düşülenler: ${logs.join(', ')}`);
        return true;
    }
}

const store = new Store();

