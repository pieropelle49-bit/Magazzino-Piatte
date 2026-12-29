/**
 * LocalStorage Persistence Module
 * Gestisce salvataggio automatico e storico giornaliero
 * ⚠️ MODIFICATO: Azzeramento automatico NON tocca più le commesse
 */

const CHIAVE_LOCALSTORAGE = 'silvestris_statistiche_pvc_v1';
const ORA_EXPORT_AUTOMATICO = 17;
const MINUTO_EXPORT_AUTOMATICO = 0;
const ORA_AZZERAMENTO_AUTOMATICO = 17;
const MINUTO_AZZERAMENTO_AUTOMATICO = 5;

let exportTimerInterval = null;

// ═══════════════════════════════════════════════════════════════════════════════
// SALVATAGGIO
// ═══════════════════════════════════════════════════════════════════════════════

function salvaDatiLocalStorage() {
    const dati = {
        storicoGiorni: window.storicoGiorni || [],
        contatoriOdierni: { ...window.contatori },
        ultimoReset: window.ultimoReset || new Date().toISOString(),
        ultimoExport: window.ultimoExport || null,
        ultimoAzzeramento: window.ultimoAzzeramento || null,
        dataSalvataggio: new Date().toISOString()
    };
    
    try {
        localStorage.setItem(CHIAVE_LOCALSTORAGE, JSON.stringify(dati));
        console.log('💾 Dati salvati:', new Date().toLocaleTimeString('it-IT'));
    } catch (e) {
        console.error('❌ Errore salvataggio:', e);
        if (e.name === 'QuotaExceededError') {
            alert('⚠️ Memoria locale piena! Esporta i dati storici.');
        }
    }
}

function caricaDatiLocalStorage() {
    try {
        const datiSalvati = localStorage.getItem(CHIAVE_LOCALSTORAGE);
        if (!datiSalvati) {
            inizializzaStruttureDati();
            return false;
        }
        
        const dati = JSON.parse(datiSalvati);
        window.storicoGiorni = dati.storicoGiorni || [];
        
        const oggi = new Date().toISOString().split('T')[0];
        const dataUltimoReset = dati.ultimoReset ? dati.ultimoReset.split('T')[0] : null;
        
        if (dataUltimoReset === oggi) {
            window.contatori = dati.contatoriOdierni || getContatoriVuoti();
        } else {
            window.contatori = getContatoriVuoti();
        }
        
        window.ultimoReset = dati.ultimoReset || new Date().toISOString();
        window.ultimoExport = dati.ultimoExport || null;
        window.ultimoAzzeramento = dati.ultimoAzzeramento || null;
        
        return true;
    } catch (e) {
        console.error('❌ Errore caricamento:', e);
        inizializzaStruttureDati();
        return false;
    }
}

function getContatoriVuoti() {
    return { taglio:0, sald_t:0, sald_a:0, ferr_t:0, ferr_a:0, vetreria:0 };
}

function inizializzaStruttureDati() {
    window.storicoGiorni = [];
    window.contatori = getContatoriVuoti();
    window.ultimoReset = new Date().toISOString();
    window.ultimoExport = null;
    window.ultimoAzzeramento = null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// STORICO GIORNALIERO
// ═══════════════════════════════════════════════════════════════════════════════

function aggiornaStoricoGiornaliero() {
    const oggi = new Date();
    const dataKey = oggi.toISOString().split('T')[0];
    
    const indexEsistente = window.storicoGiorni.findIndex(g => g.data === dataKey);
    
    const recordGiorno = {
        data: dataKey,
        dataFormattata: oggi.toLocaleDateString('it-IT', { 
            weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' 
        }),
        ...window.contatori,
        timestampSalvataggio: new Date().toISOString(),
        totaleGiorno: Object.values(window.contatori).reduce((a,b) => a+b, 0)
    };
    
    if (indexEsistente >= 0) {
        window.storicoGiorni[indexEsistente] = recordGiorno;
    } else {
        window.storicoGiorni.push(recordGiorno);
    }
    
    window.storicoGiorni.sort((a, b) => b.data.localeCompare(a.data));
    salvaDatiLocalStorage();
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORT AUTOMATICO TIMER
// ═══════════════════════════════════════════════════════════════════════════════

function avviaTimerExportAutomatico() {
    controllaOrarioExport();
    exportTimerInterval = setInterval(controllaOrarioExport, 60000);
    console.log(`⏰ Timer avviato - Export: ${ORA_EXPORT_AUTOMATICO}:${String(MINUTO_EXPORT_AUTOMATICO).padStart(2,'0')}`);
}

function controllaOrarioExport() {
    const ora = new Date();
    const ore = ora.getHours();
    const minuti = ora.getMinutes();
    const dataOggi = ora.toISOString().split('T')[0];
    
    // Export CSV (17:00)
    if (ore === ORA_EXPORT_AUTOMATICO && minuti === MINUTO_EXPORT_AUTOMATICO) {
        const dataUltimoExport = window.ultimoExport ? window.ultimoExport.split('T')[0] : null;
        if (dataUltimoExport !== dataOggi) {
            eseguiExportAutomatico();
        }
    }
            //// Azzeramento (17:15) - RIATTIVATO  (PER ATTIVARLO SCRIVERE // Azzeramento (17:15)
    if (ore === ORA_AZZERAMENTO_AUTOMATICO && minuti === MINUTO_AZZERAMENTO_AUTOMATICO) {
        const dataUltimoAzzeramento = window.ultimoAzzeramento ? window.ultimoAzzeramento.split('T')[0] : null;
        if (dataUltimoAzzeramento !== dataOggi) {
            eseguiAzzeramentoAutomatico();
        }
    }
}

function eseguiExportAutomatico() {
    aggiornaStoricoGiornaliero();
    salvaDatiLocalStorage();
    
    const nomeFile = generaNomeFileCSV();
    const csvContent = generaCSVContenuto();
    downloadCSV(csvContent, nomeFile);
    
    window.ultimoExport = new Date().toISOString();
    salvaDatiLocalStorage();
    
    // 🔴 RIMOSSO: window.save() che rischiava di sovrascrivere commesse
    
    mostraNotifica('📊 Export Giornaliero Automatico', `File: ${nomeFile}`, 'green');
}

// ═══════════════════════════════════════════════════════════════════════════════
// AZERAMENTO AUTOMATICO - VERSIONE CORRETTA
// 🔴 NON TOCCA MAI LE COMMESSA - SOLO I CONTATORI
// ═══════════════════════════════════════════════════════════════════════════════

function eseguiAzzeramentoAutomatico() {
    console.log('🔄 Avvio azzeramento automatico...');
    
    // 🔴 CRITICO: Verifica che le commesse esistano e siano valide
    if (!window.db || !Array.isArray(window.db)) {
        console.error('❌ ERRORE CRITICO: window.db non è valido!');
        mostraNotifica('❌ ERRORE', 'Azzeramento bloccato - database non valido', 'red');
        return;
    }
    
    const numeroCommesse = window.db.length;
    console.log(`✓ Trovate ${numeroCommesse} commesse - PRESERVATE`);
    
    // 1. Salva statistiche giornaliere nello storico locale
    aggiornaStoricoGiornaliero();
    
    // 2. Salva statistiche su Firebase (nodo separato, NON tocca commesse)
    const oggi = new Date();
    const dataKey = oggi.toISOString().split('T')[0];
    const snap = { data: dataKey, ...window.contatori };
    const storKey = dataKey.replace(/-/g, '_');
    
    if (window.statsRef) {
        window.statsRef.child(storKey).set(snap)
            .then(() => console.log('✓ Statistiche salvate su Firebase'))
            .catch(e => console.error('❌ Errore salvataggio statistiche:', e));
    }
    
    // 3. 🔴 SOLO QUESTO VIENE AZZERATO: i contatori
    console.log('🔄 Azzeramento contatori...');
    window.contatori = getContatoriVuoti();
    window.ultimoAzzeramento = oggi.toISOString();
    window.ultimoReset = oggi.toISOString();
    
    // 4. Salva in LocalStorage (solo storico + contatori)
    salvaDatiLocalStorage();
    
    // 5. 🔴 CRITICO: Salva SOLO i contatori su Firebase, MAI le commesse
    // Usa update() invece di set() per non toccare altri nodi
    if (window.dbRef) {
        const aggiornamenti = {
            contatori: window.contatori,
            contatoriGiornalieri: {
                data: dataKey,
                ...window.contatori
            }
        };
        
        window.dbRef.update(aggiornamenti)
            .then(() => console.log('✓ Contatori azzerati su Firebase'))
            .catch(e => console.error('❌ Errore aggiornamento contatori:', e));
    }
    
    // 6. Ricarica la vista
    if (window.render) {
        window.render();
    }
    
    mostraNotifica(
        '🔄 Azzeramento Completato', 
        `Contatori resettati. ${numeroCommesse} commesse preservate.`, 
        'green'
    );
    
    console.log('✅ Azzeramento automatico completato con successo');
}

// ═══════════════════════════════════════════════════════════════════════════════
// CSV GENERATION
// ═══════════════════════════════════════════════════════════════════════════════

function generaNomeFileCSV() {
    const oggi = new Date();
    return `statistiche_${String(oggi.getDate()).padStart(2,'0')}_${String(oggi.getMonth()+1).padStart(2,'0')}_${oggi.getFullYear()}.csv`;
}

function generaCSVContenuto() {
    const oggi = new Date();
    let csv = '\uFEFF';
    csv += `Statistiche Produzione PVC - Silvestris Infissi\n`;
    csv += `Data Export,${oggi.toLocaleDateString('it-IT')}\n`;
    csv += `Ora Export,${oggi.toLocaleTimeString('it-IT')}\n\n`;
    csv += `REPARTO,QUANTITA\n`;
    
    Object.entries(window.contatori).forEach(([k,v]) => {
        const label = {taglio:'Taglio',sald_t:'Saldatura Telaio',sald_a:'Saldatura Anta',
                      ferr_t:'Ferramenta Telaio',ferr_a:'Ferramenta Anta',vetreria:'Vetreria'}[k];
        csv += `${label},${v}\n`;
    });
    
    const totale = Object.values(window.contatori).reduce((a,b) => a+b, 0);
    csv += `TOTALE GIORNO,${totale}\n\n`;
    csv += `STORICO ULTIMI 30 GIORNI\n`;
    csv += `Data,Taglio,Sald.T,Sald.A,Ferr.T,Ferr.A,Vetreria,Totale\n`;
    
    window.storicoGiorni.slice(0, 30).forEach(g => {
        csv += `"${g.dataFormattata}",${g.taglio},${g.sald_t},${g.sald_a},${g.ferr_t},${g.ferr_a},${g.vetreria},${g.totaleGiorno}\n`;
    });
    
    return csv;
}

function downloadCSV(contenuto, nomeFile) {
    const blob = new Blob([contenuto], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = nomeFile;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════════════════════════════════════
// NOTIFICHE
// ═══════════════════════════════════════════════════════════════════════════════

function mostraNotifica(titolo, messaggio, colore) {
    const colors = { 
        green: ['#10b981', '#059669'], 
        orange: ['#f59e0b', '#d97706'],
        red: ['#ef4444', '#dc2626']
    };
    const [c1, c2] = colors[colore] || colors.green;
    
    const notifica = document.createElement('div');
    notifica.style.cssText = `
        position: fixed; top: 20px; right: 20px;
        background: linear-gradient(135deg, ${c1}, ${c2});
        color: white; padding: 20px; border-radius: 12px;
        box-shadow: 0 10px 25px rgba(0,0,0,0.5);
        z-index: 9999; font-family: 'Inter', sans-serif;
        max-width: 400px; animation: slideIn 0.5s ease-out;
    `;
    notifica.innerHTML = `
        <div style="font-weight: 800; font-size: 16px; margin-bottom: 4px;">${titolo}</div>
        <div style="font-size: 13px; opacity: 0.9;">${messaggio}</div>
    `;
    
    document.body.appendChild(notifica);
    setTimeout(() => {
        notifica.style.animation = 'slideOut 0.5s ease-in forwards';
        setTimeout(() => notifica.remove(), 500);
    }, 8000);
}

// ═══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════════════════

window.salvaDatiLocalStorage = salvaDatiLocalStorage;
window.caricaDatiLocalStorage = caricaDatiLocalStorage;
window.aggiornaStoricoGiornaliero = aggiornaStoricoGiornaliero;
window.avviaTimerExportAutomatico = avviaTimerExportAutomatico;
window.generaNomeFileCSV = generaNomeFileCSV;
window.generaCSVContenuto = generaCSVContenuto;
window.downloadCSV = downloadCSV;
window.exportCSVManuale = () => {
    aggiornaStoricoGiornaliero();
    downloadCSV(generaCSVContenuto(), generaNomeFileCSV());
    alert('✅ File CSV scaricato!');
};

// Init
document.addEventListener('DOMContentLoaded', () => {
    caricaDatiLocalStorage();
    avviaTimerExportAutomatico();
});